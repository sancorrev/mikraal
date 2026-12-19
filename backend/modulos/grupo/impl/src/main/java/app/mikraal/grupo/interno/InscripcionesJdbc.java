package app.mikraal.grupo.interno;

import app.mikraal.acceso.api.SinPermiso;
import app.mikraal.grupo.api.Familias;
import app.mikraal.grupo.api.Inscripciones;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.correo.CanalCorreo;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.Outbox;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Period;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Paquete 04. Solicitudes de inscripción vistas por la cuenta que las envía. El grupo sale siempre de
 * {@link AccesoDelSolicitante}; dentro, cada consulta filtra además por la cuenta.
 */
class InscripcionesJdbc implements Inscripciones {

    static final int ABIERTAS_POR_CUENTA = 5;
    private static final Pattern CORREO = Pattern.compile("^[^@\\s]{1,64}@[^@\\s]{1,189}\\.[^@\\s]{2,}$");
    private static final Pattern TELEFONO = Pattern.compile("^\\+?[0-9 ]{9,20}$");

    private final ModuloBd bd;
    private final Outbox outbox;
    private final Lecturas lecturas;
    private final Solicitudes solicitudes;
    private final AccesoDelSolicitante acceso;
    private final InvitacionesJdbc invitaciones;

    InscripcionesJdbc(ModuloBd bd, Outbox outbox, Lecturas lecturas, Solicitudes solicitudes, AccesoDelSolicitante acceso,
                      InvitacionesJdbc invitaciones) {
        this.bd = bd;
        this.outbox = outbox;
        this.lecturas = lecturas;
        this.solicitudes = solicitudes;
        this.acceso = acceso;
        this.invitaciones = invitaciones;
    }

    @Override
    public List<Solicitud> mias() {
        UUID cuenta = cuenta();
        List<UUID[]> buzon = bd.tx().sinGrupo(() -> bd.jdbc().sql("""
                select solicitud_id, tenant_id from buzon_solicitudes where cuenta_id = ? order by creada_en desc, solicitud_id""")
                .param(cuenta).query((rs, n) -> new UUID[] {rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)}).list());
        List<Solicitud> r = new ArrayList<>();
        for (UUID[] b : buzon) {
            acceso.enGrupo(cuenta, b[1], () -> suya(cuenta, b[0]).map(this::vista)).ifPresent(r::add);
        }
        return r;
    }

    @Override
    public Solicitud mia(UUID id) {
        UUID cuenta = cuenta();
        UUID tenant = acceso.grupoDeSolicitud(cuenta, id);
        return acceso.enGrupo(cuenta, tenant, () -> vista(suya(cuenta, id).orElseThrow(Lecturas::noEncontrado)));
    }

    @Override
    public Solicitud guardar(Borrador b, String correoVerificado) {
        UUID cuenta = cuenta();
        String correo = InvitacionesJdbc.normalizar(correoVerificado);
        validar(b);
        Optional<UUID> yaEn = bd.tx().sinGrupo(() -> bd.jdbc().sql("select tenant_id from buzon_solicitudes where solicitud_id = ? and cuenta_id = ?")
                .params(b.id(), cuenta).query(UUID.class).optional());
        UUID tenant = yaEn.orElseGet(() -> acceso.grupoParaPedir(b.grupoId(), b.codigoEnlace()));
        if (yaEn.isPresent() && !tenant.equals(b.grupoId())) {
            throw new ErrorDeNegocio("conflicto", 409);
        }
        return acceso.enGrupo(cuenta, tenant, () -> {
            lecturas.bloquear(cuenta);
            noBloqueada(cuenta);
            Timestamp ahora = lecturas.ahora();
            Optional<Solicitudes.Fila> existente = solicitudes.bloquear(b.id());
            if (existente.isPresent()) {
                Solicitudes.Fila f = existente.get();
                if (!f.cuenta().equals(cuenta)) {
                    throw new ErrorDeNegocio("conflicto", 409);
                }
                if (!"borrador".equals(f.estado())) {
                    throw new ErrorDeNegocio("transicion-no-permitida", 409, Map.of("estado", f.estado()));
                }
                bd.jdbc().sql("""
                        update solicitud_inscripcion set para = ?, nombre = ?, apellidos = ?, fecha_nacimiento = ?, hermanos = ?,
                          tutores = cast(? as jsonb), contacto_emergencia = cast(? as jsonb), correo_educando = ?
                        where id = ?""")
                        .params(datos(b, b.id())).update();
                solicitudes.subirVersion(b.id(), ahora);
            } else {
                UUID ronda = plazoAbierto().orElseThrow(() -> new ErrorDeNegocio("plazo-cerrado", 409));
                int abiertas = bd.jdbc().sql("select count(*) from buzon_solicitudes where cuenta_id = ? and abierta")
                        .param(cuenta).query(Integer.class).single();
                if (abiertas >= ABIERTAS_POR_CUENTA) {
                    throw new ErrorDeNegocio("limite-de-solicitudes", 429, Map.of("limite", ABIERTAS_POR_CUENTA));
                }
                bd.jdbc().sql("""
                        insert into solicitud_inscripcion (id, tenant_id, cuenta_id, correo_solicitante, para, estado, ronda_id,
                          creada_en, actualizada_en)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, 'borrador', ?, ?, ?)""")
                        .params(b.id(), cuenta, correo, b.para(), ronda, ahora, ahora).update();
                bd.jdbc().sql("""
                        update solicitud_inscripcion set para = ?, nombre = ?, apellidos = ?, fecha_nacimiento = ?, hermanos = ?,
                          tutores = cast(? as jsonb), contacto_emergencia = cast(? as jsonb), correo_educando = ?
                        where id = ?""")
                        .params(datos(b, b.id())).update();
                bd.jdbc().sql("""
                        insert into buzon_solicitudes (solicitud_id, tenant_id, cuenta_id, abierta, creada_en)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, true, ?)""")
                        .params(b.id(), cuenta, ahora).update();
            }
            return vista(suya(cuenta, b.id()).orElseThrow());
        });
    }

    @Override
    public Solicitud enviar(UUID id) {
        UUID cuenta = cuenta();
        UUID tenant = acceso.grupoDeSolicitud(cuenta, id);
        List<CanalCorreo.Correo> correos = new ArrayList<>();
        Solicitud r = acceso.enGrupo(cuenta, tenant, () -> {
            Solicitudes.Fila f = solicitudes.bloquear(id).filter(x -> x.cuenta().equals(cuenta)).orElseThrow(Lecturas::noEncontrado);
            if (Set.of("enviada", "en_espera").contains(f.estado())) {
                return vista(f); // Pulsar dos veces, o repetir sin cobertura: la misma solicitud.
            }
            MaquinaDeInscripcion.comprobar(f.estado(), "enviada");
            noBloqueada(cuenta);
            UUID ronda = plazoAbierto().orElseThrow(() -> new ErrorDeNegocio("plazo-cerrado", 409));
            completa(f);
            Timestamp ahora = lecturas.ahora();
            Optional<Familias.Seccion> seccion = solicitudes.seccionParaEdad(solicitudes.edadDeRonda(ronda, f.fechaNacimiento()));
            String estado = seccion.isPresent() ? "enviada" : "en_espera";
            bd.jdbc().sql("""
                    update solicitud_inscripcion set estado = ?, ronda_id = ?, seccion_id = ?, enviada_en = ?,
                      en_espera_desde = case when ? = 'en_espera' then ? else null end
                    where id = ?""")
                    .params(estado, ronda, seccion.map(Familias.Seccion::id).orElse(null), ahora, estado, ahora, id).update();
            solicitudes.subirVersion(id, ahora);
            if (seccion.isPresent()) {
                outbox.publicar(Evento.nuevo("grupo.inscripcion-enviada.v1", Map.of("inscripcionId", id, "seccionId", seccion.get().id())));
            } else {
                outbox.publicar(Evento.nuevo("grupo.inscripcion-en-espera.v1", Map.of("inscripcionId", id)));
            }
            Solicitudes.avisar(correos, f.correoSolicitante(), invitaciones.nombreDeGrupo());
            return vista(suya(cuenta, id).orElseThrow());
        });
        invitaciones.enviarCorreos(correos);
        return r;
    }

    @Override
    public Solicitud retirar(UUID id) {
        UUID cuenta = cuenta();
        UUID tenant = acceso.grupoDeSolicitud(cuenta, id);
        return acceso.enGrupo(cuenta, tenant, () -> {
            Solicitudes.Fila f = solicitudes.bloquear(id).filter(x -> x.cuenta().equals(cuenta)).orElseThrow(Lecturas::noEncontrado);
            if ("retirada".equals(f.estado())) {
                return vista(f);
            }
            MaquinaDeInscripcion.comprobar(f.estado(), "retirada");
            Timestamp ahora = lecturas.ahora();
            bd.jdbc().sql("update solicitud_inscripcion set estado = 'retirada', resuelta_en = ?, resuelta_por = ? where id = ?")
                    .params(ahora, cuenta, id).update();
            solicitudes.subirVersion(id, ahora);
            solicitudes.cerrarEnBuzon(id);
            return vista(suya(cuenta, id).orElseThrow());
        });
    }

    // --- Ayudas ----------------------------------------------------------------------------------------------

    private static UUID cuenta() {
        return ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
    }

    private Optional<Solicitudes.Fila> suya(UUID cuenta, UUID id) {
        return solicitudes.buscar(id).filter(f -> f.cuenta().equals(cuenta));
    }

    /** Plazo abierto: grupo verificado, plazo abierto y una ronda abierta. Devuelve la ronda. */
    private Optional<UUID> plazoAbierto() {
        boolean abierto = bd.jdbc().sql("""
                select verificado and plazo_abierto from grupo where id = nullif(current_setting('app.tenant_id', true), '')::uuid""")
                .query(Boolean.class).single();
        return abierto ? solicitudes.rondaAbierta() : Optional.empty();
    }

    private void noBloqueada(UUID cuenta) {
        if (bd.jdbc().sql("select count(*) from bloqueo_cuenta where cuenta_id = ?").param(cuenta).query(Integer.class).single() > 0) {
            throw new ErrorDeNegocio("no-admite-solicitudes", 403);
        }
    }

    private Object[] datos(Borrador b, UUID id) {
        DatosEducando e = b.educando() == null ? new DatosEducando(null, null, null, null) : b.educando();
        return new Object[] {b.para(), recortar(e.nombre()), recortar(e.apellidos()),
                e.fechaNacimiento() == null ? null : Date.valueOf(e.fechaNacimiento()), recortar(e.hermanosEnElGrupo()),
                solicitudes.tutoresJson(b.tutores()), solicitudes.contactoJson(b.contactoEmergencia()),
                b.correoDelEducando() == null ? null : b.correoDelEducando().trim().toLowerCase(java.util.Locale.ROOT), id};
    }

    private static String recortar(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    /** Formato del borrador: puede estar a medias, pero lo que trae tiene que ser válido. */
    private static void validar(Borrador b) {
        boolean ok = b.id() != null && b.grupoId() != null && Set.of("hijo", "mi").contains(b.para());
        DatosEducando e = b.educando();
        if (ok && e != null) {
            ok = largo(e.nombre(), 80) && largo(e.apellidos(), 120) && largo(e.hermanosEnElGrupo(), 200);
        }
        List<TutorInscrito> t = b.tutores() == null ? List.of() : b.tutores();
        ok = ok && t.size() <= 4 && t.stream().filter(TutorInscrito::soyYo).count() <= 1
                && t.stream().allMatch(x -> FichasPublicas.texto(x.nombre(), 80) && FichasPublicas.texto(x.apellidos(), 120)
                        && largo(x.parentesco(), 40) && (x.correo() == null || CORREO.matcher(x.correo().trim()).matches()));
        Contacto c = b.contactoEmergencia();
        ok = ok && (c == null || (FichasPublicas.texto(c.nombre(), 120) && c.telefono() != null && TELEFONO.matcher(c.telefono()).matches()));
        ok = ok && (b.correoDelEducando() == null || CORREO.matcher(b.correoDelEducando().trim()).matches());
        if (!ok) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
    }

    private static boolean largo(String s, int max) {
        return s == null || s.length() <= max;
    }

    /** Lo necesario para decidir. Nada de salud ni documentos. */
    private void completa(Solicitudes.Fila f) {
        List<String> faltan = new ArrayList<>();
        if (f.nombre() == null) {
            faltan.add("educando.nombre");
        }
        if (f.apellidos() == null) {
            faltan.add("educando.apellidos");
        }
        if (f.fechaNacimiento() == null || f.fechaNacimiento().isAfter(lecturas.hoy())) {
            faltan.add("educando.fechaNacimiento");
        }
        if ("hijo".equals(f.para()) && f.solicitante().isEmpty()) {
            faltan.add("tutores");
        }
        if ("mi".equals(f.para()) && f.contacto() == null) {
            faltan.add("contactoEmergencia");
        }
        if (!faltan.isEmpty()) {
            throw new ErrorDeNegocio("inscripcion-incompleta", 400, Map.of("campos", faltan));
        }
        if ("mi".equals(f.para()) && Period.between(f.fechaNacimiento(), lecturas.hoy()).getYears() < 18) {
            throw new ErrorDeNegocio("aun-no-es-mayor-de-edad", 409);
        }
    }

    private Solicitud vista(Solicitudes.Fila f) {
        Optional<Familias.Seccion> seccion = f.seccionId() != null ? solicitudes.seccion(f.seccionId())
                : "borrador".equals(f.estado()) && f.fechaNacimiento() != null
                        ? solicitudes.seccionParaEdad(solicitudes.edadDeRonda(f.rondaId(), f.fechaNacimiento()))
                        : Optional.empty();
        return new Solicitud(f.id(), f.tenant(), invitaciones.nombreDeGrupo(), f.para(), f.estado(), f.educando(),
                solicitudes.rondaNombre(f.rondaId()), seccion.orElse(null), f.tutores(), f.contacto(), f.correoEducando(),
                "rechazada".equals(f.estado()) ? f.mensajeFamilia() : null, f.enviada(), f.enEspera(), f.resuelta(), f.version());
    }
}
