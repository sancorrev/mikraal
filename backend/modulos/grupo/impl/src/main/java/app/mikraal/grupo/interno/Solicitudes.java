package app.mikraal.grupo.interno;

import app.mikraal.grupo.api.Familias;
import app.mikraal.grupo.api.Inscripciones;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.correo.CanalCorreo;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Paquete 04. Lectura y escritura de {@code grupo.solicitud_inscripcion}, común a la familia y al kraal. Siempre
 * dentro de una transacción con el grupo fijado.
 */
class Solicitudes {

    record Fila(UUID id, UUID tenant, UUID cuenta, String correoSolicitante, String para, String estado, UUID rondaId,
                String nombre, String apellidos, LocalDate fechaNacimiento, String hermanos, UUID seccionId,
                List<Inscripciones.TutorInscrito> tutores, Inscripciones.Contacto contacto, String correoEducando,
                String mensajeFamilia, String notaInterna, UUID educandoId, Instant creada, Instant enviada,
                Instant enEspera, Instant resuelta, long version) {

        Inscripciones.DatosEducando educando() {
            return new Inscripciones.DatosEducando(nombre, apellidos, fechaNacimiento, hermanos);
        }

        Optional<Inscripciones.TutorInscrito> solicitante() {
            return tutores.stream().filter(Inscripciones.TutorInscrito::soyYo).findFirst();
        }
    }

    private final ModuloBd bd;
    private final JsonMapper json;

    Solicitudes(ModuloBd bd, JsonMapper json) {
        this.bd = bd;
        this.json = json;
    }

    Optional<Fila> buscar(UUID id) {
        return bd.jdbc().sql(SELECT + " where id = ?").param(id).query(this::fila).optional();
    }

    /** La fila bloqueada hasta el final de la transacción: dos decisiones sobre la misma solicitud van en fila. */
    Optional<Fila> bloquear(UUID id) {
        return bd.jdbc().sql(SELECT + " where id = ? for update").param(id).query(this::fila).optional();
    }

    List<Fila> todas(String where, Object... params) {
        return bd.jdbc().sql(SELECT + " " + where).params(params).query(this::fila).list();
    }

    /** Edad de la ronda: año de inicio de la ronda menos año de nacimiento (2014 en 2026–27: 12). */
    int edadDeRonda(UUID rondaId, LocalDate nacimiento) {
        LocalDate inicio = rondaId == null ? null
                : bd.jdbc().sql("select desde from ronda where id = ?").param(rondaId).query(LocalDate.class).optional().orElse(null);
        if (inicio == null) {
            inicio = bd.jdbc().sql("select desde from ronda where estado = 'abierta'").query(LocalDate.class).optional()
                    .orElse(LocalDate.now());
        }
        return nacimiento == null ? 0 : inicio.getYear() - nacimiento.getYear();
    }

    /** La sección que cubre esa edad de ronda, si alguna la cubre. La calcula mikraal; la familia no la elige. */
    Optional<Familias.Seccion> seccionParaEdad(int edad) {
        return bd.jdbc().sql("select id, nombre, tipo from seccion where ? between edad_min and edad_max order by edad_min limit 1")
                .param(edad).query((rs, n) -> new Familias.Seccion(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)))
                .optional();
    }

    Optional<Familias.Seccion> seccion(UUID id) {
        if (id == null) {
            return Optional.empty();
        }
        return bd.jdbc().sql("select id, nombre, tipo from seccion where id = ?").param(id)
                .query((rs, n) -> new Familias.Seccion(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3))).optional();
    }

    Optional<UUID> rondaAbierta() {
        return bd.jdbc().sql("select id from ronda where estado = 'abierta'").query(UUID.class).optional();
    }

    String rondaNombre(UUID rondaId) {
        return rondaId == null ? null : bd.jdbc().sql("select nombre from ronda where id = ?").param(rondaId).query(String.class)
                .optional().orElse(null);
    }

    String tutoresJson(List<Inscripciones.TutorInscrito> tutores) {
        return json.writeValueAsString(tutores == null ? List.of() : tutores);
    }

    String contactoJson(Inscripciones.Contacto c) {
        return c == null ? null : json.writeValueAsString(c);
    }

    void subirVersion(UUID id, Timestamp ahora) {
        bd.jdbc().sql("update solicitud_inscripcion set version = version + 1, actualizada_en = ? where id = ?").params(ahora, id).update();
    }

    void cerrarEnBuzon(UUID id) {
        bd.jdbc().sql("update buzon_solicitudes set abierta = false where solicitud_id = ?").param(id).update();
    }

    /**
     * Aviso a quien solicita de que su solicitud ha cambiado: el nombre del grupo y nada del menor. Se añade a la
     * lista para enviarlo al confirmar.
     */
    static void avisar(List<CanalCorreo.Correo> correos, String para, String grupo) {
        correos.add(new CanalCorreo.Correo(para, "Tu solicitud en mikraal",
                "Hay novedades en tu solicitud de inscripción en el " + grupo + ".\n\nEntra en la app de mikraal para verla.\n"));
    }

    // --- Ayudas ----------------------------------------------------------------------------------------------

    private static final String SELECT = """
            select id, tenant_id, cuenta_id, correo_solicitante, para, estado, ronda_id, nombre, apellidos, fecha_nacimiento,
                   hermanos, seccion_id, tutores::text, contacto_emergencia::text, correo_educando, mensaje_familia,
                   nota_interna, educando_id, creada_en, enviada_en, en_espera_desde, resuelta_en, version
            from solicitud_inscripcion""";

    private Fila fila(ResultSet rs, int n) throws SQLException {
        List<Inscripciones.TutorInscrito> tutores = new ArrayList<>(json.readValue(rs.getString(13),
                new TypeReference<List<Inscripciones.TutorInscrito>>() { }));
        String c = rs.getString(14);
        return new Fila(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), rs.getString(4),
                rs.getString(5), rs.getString(6), rs.getObject(7, UUID.class), rs.getString(8), rs.getString(9),
                rs.getObject(10, LocalDate.class), rs.getString(11), rs.getObject(12, UUID.class), tutores,
                c == null ? null : json.readValue(c, Inscripciones.Contacto.class), rs.getString(15), rs.getString(16),
                rs.getString(17), rs.getObject(18, UUID.class), instante(rs, 19), instante(rs, 20), instante(rs, 21),
                instante(rs, 22), rs.getLong(23));
    }

    private static Instant instante(ResultSet rs, int i) throws SQLException {
        Timestamp t = rs.getTimestamp(i);
        return t == null ? null : t.toInstant();
    }
}
