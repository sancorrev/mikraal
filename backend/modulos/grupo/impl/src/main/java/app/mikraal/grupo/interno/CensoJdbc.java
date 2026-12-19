package app.mikraal.grupo.interno;

import app.mikraal.acceso.api.Cuentas;
import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Relaciones;
import app.mikraal.acceso.api.SinPermiso;
import app.mikraal.grupo.api.Censo;
import app.mikraal.grupo.api.Familias;
import app.mikraal.grupo.api.Invitaciones;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.Outbox;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Paquete 03. Censo, ficha de educando, derechos de los tutores y alta manual, para la web del kraal. */
class CensoJdbc implements Censo {

    private final ModuloBd bd;
    private final Outbox outbox;
    private final Lecturas lecturas;
    private final Cuentas cuentas;
    private final Permisos permisos;
    private final DerechosTutor derechosTutor;
    private final InvitacionesJdbc invitaciones;

    CensoJdbc(ModuloBd bd, Outbox outbox, Lecturas lecturas, Cuentas cuentas, Permisos permisos, DerechosTutor derechosTutor,
              InvitacionesJdbc invitaciones) {
        this.bd = bd;
        this.outbox = outbox;
        this.lecturas = lecturas;
        this.cuentas = cuentas;
        this.permisos = permisos;
        this.derechosTutor = derechosTutor;
        this.invitaciones = invitaciones;
    }

    @Override
    public List<Educando> listar(UUID seccionId, String busqueda, Boolean soloMayores) {
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        Set<UUID> visibles = new HashSet<>(permisos.objetosCon(cuenta, Relaciones.VER_CENSO, "seccion"));
        return bd.tx().enGrupo(() -> {
            // Solo las secciones de este grupo (RLS) que la persona puede ver; sin ninguna, no es kraal de este grupo.
            List<UUID> mias = bd.jdbc().sql("select id from seccion order by edad_min").query(UUID.class).list().stream()
                    .filter(visibles::contains).toList();
            if (mias.isEmpty()) {
                throw new SinPermiso();
            }
            // Una sección que no ve (o de otro grupo) da una lista vacía, igual que una sección sin educandos.
            List<UUID> secciones = mias.stream().filter(x -> seccionId == null || x.equals(seccionId)).toList();
            if (secciones.isEmpty()) {
                return List.<Educando>of();
            }
            Timestamp ahora = lecturas.ahora();
            String patron = busqueda == null || busqueda.isBlank() ? null
                    : "%" + busqueda.trim().toLowerCase(Locale.ROOT).replace("%", "").replace("_", "") + "%";
            List<UUID> ids = bd.jdbc().sql("""
                    select p.id from persona p join pertenencia pe on pe.persona_id = p.id
                    where pe.rol = 'educando' and pe.seccion_id = any(?) and pe.desde <= ? and (pe.hasta is null or pe.hasta > ?)
                      and p.borrado_en is null
                      and (cast(? as text) is null or lower(p.nombre || ' ' || p.apellidos) like cast(? as text))
                    order by p.apellidos, p.nombre, p.id""")
                    .params(secciones.toArray(UUID[]::new), ahora, ahora, patron, patron).query(UUID.class).list();
            Map<UUID, UUID> conCuenta = cuentasDe(ids);
            List<Educando> r = new ArrayList<>();
            for (UUID id : ids) {
                Educando e = educando(lecturas.personaOError(id), conCuenta);
                if (!Boolean.TRUE.equals(soloMayores) || e.mayorDeEdad()) {
                    r.add(e);
                }
            }
            return r;
        });
    }

    @Override
    public Ficha ficha(UUID educandoId) {
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        ContextoActual.tenantObligatorio();
        return bd.tx().enGrupo(() -> fichaVisible(cuenta, educandoId));
    }

    @Override
    public Ficha cambiarDerechos(UUID educandoId, UUID tutorPersonaId, Set<String> derechos, String motivo) {
        Set<String> nuevos = Lecturas.validar(derechos);
        if (motivo == null || motivo.isBlank() || motivo.length() > 500) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        ContextoActual.tenantObligatorio();
        bd.tx().enGrupo(() -> {
            fichaVisible(cuenta, educandoId);
            permisos.exigir(cuenta, Relaciones.GESTIONAR_DERECHOS, Objeto.educando(educandoId));
            // Mayor de edad y titular de su ficha: decide él, no la coordinación ni el documento de custodia.
            if (lecturas.titularDe(educandoId).isPresent()) {
                throw new ErrorDeNegocio("derechos-los-decide-el-titular", 409);
            }
            Lecturas.TutorVigente tutor = lecturas.tutores(educandoId).stream().filter(t -> t.tutorId().equals(tutorPersonaId))
                    .findFirst().orElseThrow(Lecturas::noEncontrado);
            derechosTutor.cambiar(tutor, educandoId, nuevos, "coordinacion", motivo.trim(), cuenta);
        });
        derechosTutor.esperarAplicado(tutorPersonaId, educandoId, nuevos);
        return ficha(educandoId);
    }

    @Override
    public Ficha darDeAlta(AltaManual alta) {
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        permisos.exigir(cuenta, Relaciones.GESTIONAR_FAMILIAS, Objeto.grupo(tenant));
        validar(alta);
        bd.tx().enGrupo(() -> {
            lecturas.bloquear(alta.id());
            if (lecturas.persona(alta.id()).isPresent()) {
                return false; // Reintento con el mismo id: idempotente.
            }
            UUID ronda = bd.jdbc().sql("select id from ronda where estado = 'abierta'").query(UUID.class).optional()
                    .orElseThrow(() -> new ErrorDeNegocio("conflicto", 409));
            Integer existe = bd.jdbc().sql("select count(*) from seccion where id = ?").param(alta.seccionId()).query(Integer.class).single();
            if (existe == 0) {
                throw Lecturas.noEncontrado();
            }
            Timestamp ahora = lecturas.ahora();
            insertarPersona(alta.id(), alta.nombre(), alta.apellidos(), alta.fechaNacimiento(), ahora);
            bd.jdbc().sql("""
                    insert into pertenencia (id, tenant_id, persona_id, seccion_id, ronda_id, rol, desde)
                    values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, 'educando', ?)""")
                    .params(Ids.nuevo(), alta.id(), alta.seccionId(), ronda, ahora).update();
            int orden = 1;
            for (TutorNuevo t : alta.tutores()) {
                if (lecturas.persona(t.id()).isEmpty()) {
                    insertarPersona(t.id(), t.nombre(), t.apellidos(), null, ahora);
                }
                UUID tutela = Ids.nuevo();
                bd.jdbc().sql("""
                        insert into tutela (id, tenant_id, tutor_id, educando_id, parentesco, orden_contacto, desde)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                        .params(tutela, t.id(), alta.id(), t.parentesco(), orden++, ahora).update();
                bd.jdbc().sql("""
                        insert into derechos_tutor (id, tenant_id, tutela_id, derechos, origen, actor_cuenta_id, desde)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, 'alta', ?, ?)""")
                        .params(Ids.nuevo(), tutela, Lecturas.validar(t.derechos()).toArray(String[]::new), cuenta, ahora).update();
            }
            outbox.publicar(Evento.nuevo("grupo.educando-dado-de-alta.v1",
                    Map.of("educandoId", alta.id(), "seccionId", alta.seccionId())));
            return true;
        });
        // También en un reintento simultáneo: la respuesta no sale hasta que el kraal puede verlo en OpenFGA.
        derechosTutor.hasta(() -> permisos.puede(cuenta, Relaciones.VER_EN_KRAAL, Objeto.educando(alta.id())));
        return ficha(alta.id());
    }

    // --- Ayudas ----------------------------------------------------------------------------------------------

    /** Fuera de lo que la persona ve, responde como si no existiera. */
    private Ficha fichaVisible(UUID cuenta, UUID educandoId) {
        Lecturas.Persona p = lecturas.persona(educandoId).orElseThrow(Lecturas::noEncontrado);
        if (!permisos.puede(cuenta, Relaciones.VER_EN_KRAAL, Objeto.educando(educandoId))) {
            throw Lecturas.noEncontrado();
        }
        List<Lecturas.TutorVigente> tutores = lecturas.tutores(educandoId);
        List<UUID> personas = new ArrayList<>();
        personas.add(educandoId);
        tutores.forEach(t -> personas.add(t.tutorId()));
        Educando e = educando(p, cuentasDe(personas));
        return new Ficha(e, p.fechaNacimiento(), lecturas.enElGrupoDesde(educandoId), invitaciones.dePersonas(personas),
                historial(educandoId), p.version());
    }

    private Educando educando(Lecturas.Persona p, Map<UUID, UUID> conCuenta) {
        List<Lecturas.TutorVigente> tutores = lecturas.tutores(p.id());
        List<UUID> ids = new ArrayList<>();
        ids.add(p.id());
        tutores.forEach(t -> ids.add(t.tutorId()));
        Map<UUID, String> estados = estadosApp(ids, conCuenta);
        List<TutorDelCenso> vistos = tutores.stream().map(t -> new TutorDelCenso(t.tutorId(), t.nombre(), t.apellidos(),
                t.parentesco(), t.ordenContacto(), t.derechos(), "titular".equals(t.origen()), estados.get(t.tutorId()))).toList();
        boolean mayor = lecturas.mayorDeEdad(p.fechaNacimiento());
        EstadoTitular titular = null;
        if (mayor) {
            boolean confirmado = lecturas.titularDe(p.id()).isPresent()
                    && (tutores.isEmpty() || tutores.stream().anyMatch(t -> "titular".equals(t.origen())));
            titular = new EstadoTitular(estados.get(p.id()), confirmado);
        }
        return new Educando(p.id(), p.nombre(), p.apellidos(), lecturas.seccion(p.id()).orElse(null), mayor, titular, vistos);
    }

    /** activa (con cuenta), invitacion-enviada, invitacion-rechazada o sin-invitar. */
    private Map<UUID, String> estadosApp(List<UUID> personas, Map<UUID, UUID> conCuenta) {
        Map<UUID, String> r = new HashMap<>();
        Map<UUID, String> ultima = new HashMap<>();
        for (Invitaciones.Vista v : invitaciones.dePersonas(personas)) {
            ultima.putIfAbsent(v.personaId(), v.estado());
        }
        for (UUID p : personas) {
            String inv = ultima.get(p);
            r.put(p, conCuenta.containsKey(p) ? "activa"
                    : "enviada".equals(inv) ? "invitacion-enviada"
                    : "rechazada".equals(inv) ? "invitacion-rechazada" : "sin-invitar");
        }
        return r;
    }

    private Map<UUID, UUID> cuentasDe(List<UUID> personas) {
        // Las personas de los tutores también: se piden todas a la vez.
        Set<UUID> todas = new HashSet<>(personas);
        for (UUID p : personas) {
            lecturas.tutores(p).forEach(t -> todas.add(t.tutorId()));
        }
        return cuentas.cuentasDePersonas(todas);
    }

    private List<CambioHecho> historial(UUID educando) {
        List<CambioHecho> r = new ArrayList<>();
        Map<UUID, Set<String>> anterior = new HashMap<>();
        bd.jdbc().sql("""
                select t.tutor_id, d.derechos, d.origen, d.motivo, d.actor_cuenta_id, d.desde
                from derechos_tutor d join tutela t on t.id = d.tutela_id
                where t.educando_id = ? order by d.desde, d.id""")
                .param(educando)
                .query((rs, n) -> {
                    UUID tutor = rs.getObject(1, UUID.class);
                    Set<String> despues = Lecturas.derechos(rs.getArray(2));
                    r.add(new CambioHecho(tutor, anterior.getOrDefault(tutor, Set.of()), despues, rs.getString(3),
                            rs.getString(4), rs.getObject(5, UUID.class), rs.getTimestamp(6).toInstant()));
                    anterior.put(tutor, despues);
                    return null;
                }).list();
        java.util.Collections.reverse(r);
        return r;
    }

    private void insertarPersona(UUID id, String nombre, String apellidos, LocalDate nacimiento, Timestamp ahora) {
        bd.jdbc().sql("""
                insert into persona (id, tenant_id, nombre, apellidos, fecha_nacimiento, creada_en, actualizada_en)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                .params(id, nombre.trim(), apellidos.trim(), nacimiento, ahora, ahora).update();
    }

    private static void validar(AltaManual a) {
        boolean ok = a.id() != null && a.seccionId() != null && a.fechaNacimiento() != null && texto(a.nombre(), 80)
                && texto(a.apellidos(), 120) && a.tutores() != null && a.tutores().size() <= 4
                && a.tutores().stream().allMatch(t -> t.id() != null && !t.id().equals(a.id()) && texto(t.nombre(), 80)
                        && texto(t.apellidos(), 120) && t.derechos() != null);
        if (!ok) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
    }

    private static boolean texto(String s, int max) {
        return s != null && !s.isBlank() && s.length() <= max;
    }
}
