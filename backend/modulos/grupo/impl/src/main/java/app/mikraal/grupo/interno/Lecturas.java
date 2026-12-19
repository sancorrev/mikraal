package app.mikraal.grupo.interno;

import app.mikraal.grupo.api.Familias;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Paquete 03. Lecturas comunes del módulo grupo. Siempre dentro de una transacción con el grupo fijado: RLS deja
 * ver solo ese grupo, así que una persona de otro grupo sencillamente no existe aquí.
 */
class Lecturas {

    record Persona(UUID id, String nombre, String apellidos, LocalDate fechaNacimiento, long version) {
    }

    record TutorVigente(UUID tutelaId, UUID tutorId, String nombre, String apellidos, String parentesco,
                        Integer ordenContacto, Set<String> derechos, String origen, Instant desde, UUID actor) {
    }

    private final ModuloBd bd;
    private final Clock reloj;

    Lecturas(ModuloBd bd, Clock reloj) {
        this.bd = bd;
        this.reloj = reloj;
    }

    Timestamp ahora() {
        return Timestamp.from(reloj.instant());
    }

    ZoneId zona() {
        return bd.jdbc().sql("select zona_horaria from grupo where id = nullif(current_setting('app.tenant_id', true), '')::uuid")
                .query(String.class).optional().map(ZoneId::of).orElse(ZoneId.of("Europe/Madrid"));
    }

    LocalDate hoy() {
        return LocalDate.ofInstant(reloj.instant(), zona());
    }

    /** Manda la fecha de nacimiento real, en la hora del grupo, no la edad de la ronda. */
    boolean mayorDeEdad(LocalDate nacimiento) {
        return nacimiento != null && Period.between(nacimiento, hoy()).getYears() >= 18;
    }

    /**
     * Serializa, hasta el final de la transacción, las operaciones sobre el mismo identificador (un reintento
     * simultáneo del mismo POST, dos invitaciones a la misma persona). Sin esto, la segunda daría un 500 por clave
     * duplicada en vez de la respuesta idempotente o el reenvío.
     */
    void bloquear(UUID id) {
        bd.jdbc().sql("select pg_advisory_xact_lock(hashtextextended(?::text, 0))").param(id.toString()).query((rs, n) -> 1).list();
    }

    Optional<Persona> persona(UUID id) {
        return bd.jdbc().sql("""
                select id, nombre, apellidos, fecha_nacimiento, version from persona where id = ? and borrado_en is null""")
                .param(id)
                .query((rs, n) -> new Persona(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getObject(4, LocalDate.class), rs.getLong(5)))
                .optional();
    }

    Persona personaOError(UUID id) {
        return persona(id).orElseThrow(Lecturas::noEncontrado);
    }

    /** Sección de la pertenencia vigente como educando, si la tiene. */
    Optional<Familias.Seccion> seccion(UUID educando) {
        Timestamp ahora = ahora();
        return bd.jdbc().sql("""
                select s.id, s.nombre, s.tipo from pertenencia pe join seccion s on s.id = pe.seccion_id
                where pe.persona_id = ? and pe.rol = 'educando' and pe.desde <= ? and (pe.hasta is null or pe.hasta > ?)
                order by pe.desde desc limit 1""")
                .params(educando, ahora, ahora)
                .query((rs, n) -> new Familias.Seccion(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)))
                .optional();
    }

    boolean esEducando(UUID persona) {
        Timestamp ahora = ahora();
        return bd.jdbc().sql("""
                select exists (select 1 from pertenencia where persona_id = ? and rol = 'educando'
                               and desde <= ? and (hasta is null or hasta > ?))""")
                .params(persona, ahora, ahora).query(Boolean.class).single();
    }

    /** Nombre de la primera ronda como educando: «En el grupo desde 2022–23». */
    String enElGrupoDesde(UUID educando) {
        return bd.jdbc().sql("""
                select r.nombre from pertenencia pe join ronda r on r.id = pe.ronda_id
                where pe.persona_id = ? and pe.rol = 'educando' order by pe.desde limit 1""")
                .param(educando).query(String.class).optional().orElse(null);
    }

    List<TutorVigente> tutores(UUID educando) {
        Timestamp ahora = ahora();
        return bd.jdbc().sql("""
                select t.id, t.tutor_id, p.nombre, p.apellidos, t.parentesco, t.orden_contacto,
                       d.derechos, d.origen, d.desde, d.actor_cuenta_id
                from tutela t join persona p on p.id = t.tutor_id
                left join derechos_tutor d on d.tutela_id = t.id and d.hasta is null
                where t.educando_id = ? and t.desde <= ? and (t.hasta is null or t.hasta > ?)
                order by t.orden_contacto nulls last, p.nombre, t.id""")
                .params(educando, ahora, ahora)
                .query(Lecturas::tutor).list();
    }

    /** Tutelas vigentes de un tutor: educando -> tutor. */
    List<UUID> educandosDe(UUID tutor) {
        Timestamp ahora = ahora();
        return bd.jdbc().sql("""
                select educando_id from tutela where tutor_id = ? and desde <= ? and (hasta is null or hasta > ?)
                order by educando_id""")
                .params(tutor, ahora, ahora).query(UUID.class).list();
    }

    Optional<UUID> titularDe(UUID educando) {
        Timestamp ahora = ahora();
        return bd.jdbc().sql("""
                select cuenta_id from titularidad where persona_id = ? and desde <= ? and (hasta is null or hasta > ?)""")
                .params(educando, ahora, ahora).query(UUID.class).optional();
    }

    Optional<UUID> fichaDeTitular(UUID cuenta) {
        Timestamp ahora = ahora();
        return bd.jdbc().sql("""
                select persona_id from titularidad where cuenta_id = ? and desde <= ? and (hasta is null or hasta > ?)
                order by desde limit 1""")
                .params(cuenta, ahora, ahora).query(UUID.class).optional();
    }

    private static TutorVigente tutor(ResultSet rs, int n) throws SQLException {
        Timestamp desde = rs.getTimestamp(9);
        return new TutorVigente(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4),
                rs.getString(5), (Integer) rs.getObject(6), derechos(rs.getArray(7)), rs.getString(8),
                desde == null ? null : desde.toInstant(), rs.getObject(10, UUID.class));
    }

    static Set<String> derechos(Array a) throws SQLException {
        if (a == null) {
            return Set.of();
        }
        return ordenar(Arrays.asList((String[]) a.getArray()));
    }

    /** En el orden de la API, para que las respuestas sean estables. */
    static Set<String> ordenar(java.util.Collection<String> derechos) {
        List<String> orden = List.of("ver", "documentar", "firmar", "pagar", "avisos", "recoger");
        return orden.stream().filter(derechos::contains).collect(Collectors.toCollection(LinkedHashSet::new));
    }

    static Set<String> validar(java.util.Collection<String> derechos) {
        if (derechos == null || !Familias.DERECHOS.containsAll(derechos)) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        return ordenar(derechos);
    }

    static ErrorDeNegocio noEncontrado() {
        return new ErrorDeNegocio("no-encontrado", 404);
    }

    static List<String> lista(Set<String> s) {
        return new ArrayList<>(s);
    }
}
