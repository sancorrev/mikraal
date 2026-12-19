package app.mikraal.grupo.interno;

import app.mikraal.acceso.api.CorreoSinVerificar;
import app.mikraal.acceso.api.Cuentas;
import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Relaciones;
import app.mikraal.acceso.api.SinPermiso;
import app.mikraal.grupo.api.Invitaciones;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.correo.CanalCorreo;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Paquete 03. Invitaciones de un solo uso. La cuenta encuentra las suyas por el hash de su correo verificado en
 * {@code grupo.buzon_invitaciones} (S33), y todo lo demás (leerla, aceptarla) se hace ya dentro del grupo de la
 * invitación, con RLS y con la cuenta como actor.
 */
class InvitacionesJdbc implements Invitaciones {

    private static final Logger LOG = LoggerFactory.getLogger(InvitacionesJdbc.class);
    static final Duration VIGENCIA = Duration.ofDays(14);

    private record Fila(UUID id, UUID tenant, UUID persona, String tipo, String correo, String estado, Instant creada,
                        Instant caduca) {
    }

    private final ModuloBd bd;
    private final Outbox outbox;
    private final Lecturas lecturas;
    private final Cuentas cuentas;
    private final Permisos permisos;
    private final CanalCorreo correo;
    private final AplicarAhora aplicar;

    InvitacionesJdbc(ModuloBd bd, Outbox outbox, Lecturas lecturas, Cuentas cuentas, Permisos permisos, CanalCorreo correo,
                     AplicarAhora aplicar) {
        this.bd = bd;
        this.outbox = outbox;
        this.lecturas = lecturas;
        this.cuentas = cuentas;
        this.permisos = permisos;
        this.correo = correo;
        this.aplicar = aplicar;
    }

    // --- Familia ---------------------------------------------------------------------------------------------

    @Override
    public List<Pendiente> mias(String correoVerificado) {
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        String mio = normalizar(correoVerificado);
        byte[] hash = sha256(mio);
        List<UUID[]> buzon = ContextoActual.con(Contexto.deCuenta(cuenta, null), () -> bd.tx().sinGrupoNueva(() ->
                bd.jdbc().sql("select invitacion_id, tenant_id from buzon_invitaciones where correo_sha256 = ? order by invitacion_id")
                        .param(hash).query((rs, n) -> new UUID[] {rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)}).list()));
        List<Pendiente> r = new ArrayList<>();
        for (UUID[] b : buzon) {
            // Ya dentro del grupo de la invitación, con RLS: solo los nombres de las personas a las que se vincula.
            enGrupo(cuenta, b[1], () -> bd.tx().enGrupoNueva(() -> buscar(b[0])
                    .filter(f -> "enviada".equals(estado(f)) && f.correo().equals(mio))
                    .map(f -> new Pendiente(f.id(), f.tenant(), nombreDeGrupo(), f.tipo(), personasDe(f), f.caduca()))))
                    .ifPresent(r::add);
        }
        r.sort(java.util.Comparator.comparing(Pendiente::caducaEn));
        return r;
    }

    @Override
    public Aceptada aceptar(UUID invitacionId, String correoVerificado) {
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        Fila f = localizar(cuenta, invitacionId, correoVerificado);
        Aceptada aceptada = enGrupo(cuenta, f.tenant(), () -> bd.tx().enGrupoNueva(() -> {
            Fila actual = bloquear(invitacionId);
            comprobarUsable(actual);
            Lecturas.Persona persona = lecturas.personaOError(actual.persona());
            if ("titular".equals(actual.tipo()) && !lecturas.mayorDeEdad(persona.fechaNacimiento())) {
                throw new ErrorDeNegocio("aun-no-es-mayor-de-edad", 409);
            }
            UUID yaVinculada = cuentas.cuentasDePersonas(List.of(actual.persona())).get(actual.persona());
            if (yaVinculada != null && !yaVinculada.equals(cuenta)) {
                throw new ErrorDeNegocio("conflicto", 409);
            }
            Timestamp ahora = lecturas.ahora();
            bd.jdbc().sql("update invitacion set estado = 'aceptada', cuenta_id = ?, resuelta_en = ? where id = ?")
                    .params(cuenta, ahora, invitacionId).update();
            if ("titular".equals(actual.tipo())) {
                bd.jdbc().sql("""
                        insert into titularidad (id, tenant_id, persona_id, cuenta_id, desde)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?) on conflict do nothing""")
                        .params(app.mikraal.plataforma.id.Ids.nuevo(), actual.persona(), cuenta, ahora).update();
                Map<String, Object> datos = new HashMap<>();
                datos.put("cuentaId", cuenta);
                datos.put("personaId", actual.persona());
                datos.put("seccionId", lecturas.seccion(actual.persona()).map(s -> s.id()).orElse(null));
                outbox.publicar(Evento.nuevo("grupo.titular-vinculado.v1", datos));
            } else {
                List<Map<String, Object>> educandos = new ArrayList<>();
                for (UUID educando : lecturas.educandosDe(actual.persona())) {
                    Map<String, Object> e = new HashMap<>();
                    e.put("educandoId", educando);
                    e.put("seccionId", lecturas.seccion(educando).map(s -> s.id()).orElse(null));
                    e.put("derechos", lecturas.tutores(educando).stream().filter(t -> t.tutorId().equals(actual.persona()))
                            .findFirst().map(t -> Lecturas.lista(t.derechos())).orElse(List.of()));
                    educandos.add(e);
                }
                outbox.publicar(Evento.nuevo("grupo.tutor-vinculado.v1",
                        Map.of("cuentaId", cuenta, "personaId", actual.persona(), "educandos", educandos)));
            }
            return new Aceptada(actual.tenant(), actual.tipo());
        }));
        // Los hijos aparecen en cuanto acceso vincula la cuenta: se espera aquí para que la app los vea al volver.
        enGrupo(cuenta, f.tenant(), () -> {
            aplicar.hasta(() -> cuenta.equals(cuentas.cuentasDePersonas(List.of(f.persona())).get(f.persona())));
            return null;
        });
        return aceptada;
    }

    @Override
    public void rechazar(UUID invitacionId, String correoVerificado) {
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        Fila f = localizar(cuenta, invitacionId, correoVerificado);
        enGrupo(cuenta, f.tenant(), () -> bd.tx().enGrupoNueva(() -> {
            comprobarUsable(bloquear(invitacionId));
            bd.jdbc().sql("update invitacion set estado = 'rechazada', resuelta_en = ? where id = ?")
                    .params(lecturas.ahora(), invitacionId).update();
            return null;
        }));
    }

    // --- Kraal -----------------------------------------------------------------------------------------------

    @Override
    public List<Vista> invitar(List<Nueva> nuevas) {
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        permisos.exigir(cuenta, Relaciones.GESTIONAR_FAMILIAS, Objeto.grupo(tenant));
        List<Vista> hechas = new ArrayList<>();
        List<CanalCorreo.Correo> correos = new ArrayList<>();
        bd.tx().enGrupo(() -> {
            String grupo = nombreDeGrupo();
            for (Nueva n : nuevas) {
                hechas.add(invitarDentro(n, cuenta, grupo, correos));
            }
        });
        enviarCorreos(correos);
        return hechas;
    }

    /**
     * Crea una invitación dentro de la transacción del llamador, sin comprobar permisos: lo hace quien llama
     * (invitar, o la admisión de una inscripción). El correo se añade a {@code correos} para enviarlo al confirmar.
     */
    Vista invitarDentro(Nueva n, UUID actor, String grupo, List<CanalCorreo.Correo> correos) {
        String para = normalizar(n.correo());
        lecturas.bloquear(n.id());
        lecturas.bloquear(n.personaId());
        Optional<Fila> existente = buscar(n.id());
        if (existente.isPresent()) {
            // Reintento del mismo id: idempotente.
            return vista(existente.get());
        }
        lecturas.personaOError(n.personaId());
        String tipo = lecturas.esEducando(n.personaId()) ? "titular"
                : !lecturas.educandosDe(n.personaId()).isEmpty() ? "tutor" : null;
        if (tipo == null || cuentas.cuentasDePersonas(List.of(n.personaId())).containsKey(n.personaId())) {
            // Ni tutor ni educando, o ya tiene cuenta vinculada: no hay nada que invitar.
            throw new ErrorDeNegocio("conflicto", 409);
        }
        Timestamp ahora = lecturas.ahora();
        // Reenviar: la pendiente se anula y se crea otra, con la dirección corregida si hacía falta.
        bd.jdbc().sql("update invitacion set estado = 'anulada', resuelta_en = ? where persona_id = ? and estado = 'enviada'")
                .params(ahora, n.personaId()).update();
        bd.jdbc().sql("""
                insert into invitacion (id, tenant_id, persona_id, tipo, correo, estado, creada_en, caduca_en, actor_cuenta_id)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, 'enviada', ?, ?, ?)""")
                .params(n.id(), n.personaId(), tipo, para, ahora, Timestamp.from(ahora.toInstant().plus(VIGENCIA)), actor)
                .update();
        bd.jdbc().sql("""
                insert into buzon_invitaciones (invitacion_id, tenant_id, correo_sha256)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?)""")
                .params(n.id(), sha256(para)).update();
        correos.add(new CanalCorreo.Correo(para, "Invitación a mikraal",
                "Te invita el " + grupo + ".\n\nEntra en la app de mikraal con esta dirección de correo y acepta la"
                + " invitación. Caduca en 14 días.\n\nmikraal://invitaciones/" + n.id() + "\n"));
        return vista(buscar(n.id()).orElseThrow());
    }

    /** El correo sale después de confirmar. Si falla, la invitación sigue pendiente y se puede reenviar. */
    void enviarCorreos(List<CanalCorreo.Correo> correos) {
        for (CanalCorreo.Correo c : correos) {
            try {
                correo.enviar(c);
            } catch (RuntimeException e) {
                LOG.error("ALERTA no se ha podido enviar un correo: {}", e.getClass().getSimpleName());
            }
        }
    }

    @Override
    public void anular(UUID invitacionId) {
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        permisos.exigir(cuenta, Relaciones.GESTIONAR_FAMILIAS, Objeto.grupo(tenant));
        bd.tx().enGrupo(() -> {
            Fila f = buscar(invitacionId).orElseThrow(Lecturas::noEncontrado);
            if (!"enviada".equals(f.estado())) {
                throw new ErrorDeNegocio("conflicto", 409);
            }
            bd.jdbc().sql("update invitacion set estado = 'anulada', resuelta_en = ? where id = ?")
                    .params(lecturas.ahora(), invitacionId).update();
        });
    }

    /** Invitaciones de unas personas del grupo activo, con el estado ya calculado (caducada si pasó el plazo). */
    List<Vista> dePersonas(List<UUID> personas) {
        if (personas.isEmpty()) {
            return List.of();
        }
        return bd.jdbc().sql(SELECT + " where persona_id = any(?) order by creada_en desc")
                .param(personas.toArray(UUID[]::new)).query(InvitacionesJdbc::fila).list().stream().map(this::vista).toList();
    }

    // --- Ayudas ----------------------------------------------------------------------------------------------

    private static final String SELECT = "select id, tenant_id, persona_id, tipo, correo, estado, creada_en, caduca_en from invitacion";

    /** Encuentra la invitación por su id y explica si es de otro correo, sin decir cuál. */
    private Fila localizar(UUID cuenta, UUID invitacionId, String correoVerificado) {
        String mio = normalizar(correoVerificado);
        Object[] b = ContextoActual.con(Contexto.deCuenta(cuenta, null), () -> bd.tx().sinGrupoNueva(() ->
                bd.jdbc().sql("select tenant_id, correo_sha256 from buzon_invitaciones where invitacion_id = ?").param(invitacionId)
                        .query((rs, n) -> new Object[] {rs.getObject(1, UUID.class), rs.getBytes(2)}).optional()))
                .orElseThrow(Lecturas::noEncontrado);
        if (!java.security.MessageDigest.isEqual((byte[]) b[1], sha256(mio))) {
            throw new ErrorDeNegocio("invitacion-de-otro-correo", 403);
        }
        return enGrupo(cuenta, (UUID) b[0], () -> bd.tx().enGrupoNueva(() -> buscar(invitacionId)))
                .orElseThrow(Lecturas::noEncontrado);
    }

    private void comprobarUsable(Fila f) {
        switch (estado(f)) {
            case "enviada" -> { }
            case "aceptada", "rechazada" -> throw new ErrorDeNegocio("invitacion-usada", 409);
            case "anulada" -> throw new ErrorDeNegocio("invitacion-anulada", 410);
            default -> throw new ErrorDeNegocio("invitacion-caducada", 410);
        }
    }

    private String estado(Fila f) {
        return "enviada".equals(f.estado()) && !f.caduca().isAfter(lecturas.ahora().toInstant()) ? "caducada" : f.estado();
    }

    private Vista vista(Fila f) {
        return new Vista(f.id(), f.persona(), f.correo(), estado(f), f.creada(), f.caduca());
    }

    private Fila bloquear(UUID id) {
        return bd.jdbc().sql(SELECT + " where id = ? for update").param(id).query(InvitacionesJdbc::fila).optional()
                .orElseThrow(Lecturas::noEncontrado);
    }

    private Optional<Fila> buscar(UUID id) {
        return bd.jdbc().sql(SELECT + " where id = ?").param(id).query(InvitacionesJdbc::fila).optional();
    }

    private List<PersonaNombrada> personasDe(Fila f) {
        List<UUID> ids = "titular".equals(f.tipo()) ? List.of(f.persona()) : lecturas.educandosDe(f.persona());
        return ids.stream().map(lecturas::persona).flatMap(Optional::stream)
                .map(p -> new PersonaNombrada(p.id(), p.nombre(), p.apellidos())).toList();
    }

    String nombreDeGrupo() {
        return bd.jdbc().sql("select nombre from grupo where id = nullif(current_setting('app.tenant_id', true), '')::uuid")
                .query(String.class).single();
    }

    /**
     * Trabaja en el grupo de la invitación con la cuenta como actor, aunque aún no sea su grupo activo: es su propia
     * invitación, dirigida a su correo verificado (S33).
     */
    private <T> T enGrupo(UUID cuenta, UUID tenant, java.util.function.Supplier<T> accion) {
        return ContextoActual.con(Contexto.deCuenta(cuenta, tenant).enNombreDe("invitacion"), accion);
    }

    static byte[] sha256(String correoNormalizado) {
        try {
            return java.security.MessageDigest.getInstance("SHA-256")
                    .digest(correoNormalizado.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static String normalizar(String correo) {
        if (correo == null || correo.isBlank()) {
            throw new CorreoSinVerificar();
        }
        return correo.trim().toLowerCase(Locale.ROOT);
    }

    private static Fila fila(ResultSet rs, int n) throws SQLException {
        return new Fila(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), rs.getString(4),
                rs.getString(5), rs.getString(6), rs.getTimestamp(7).toInstant(), rs.getTimestamp(8).toInstant());
    }
}
