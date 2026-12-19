package app.mikraal.grupo.interno;

import app.mikraal.acceso.api.Cuentas;
import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Relaciones;
import app.mikraal.acceso.api.SinPermiso;
import app.mikraal.grupo.api.Familias;
import app.mikraal.grupo.api.GestionDeInscripciones;
import app.mikraal.grupo.api.Inscripciones;
import app.mikraal.grupo.api.Invitaciones;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.correo.CanalCorreo;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.Outbox;
import java.nio.charset.StandardCharsets;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Paquete 04. Las solicitudes en la web del kraal. Cada coordinación de sección ve y decide las de su sección; la
 * coordinación de grupo, todas, también las que no tienen sección. Lo que no ve responde 404.
 */
class GestionDeInscripcionesJdbc implements GestionDeInscripciones {

    private final ModuloBd bd;
    private final Outbox outbox;
    private final Lecturas lecturas;
    private final Solicitudes solicitudes;
    private final Cuentas cuentas;
    private final Permisos permisos;
    private final InvitacionesJdbc invitaciones;
    private final AplicarAhora aplicar;

    GestionDeInscripcionesJdbc(ModuloBd bd, Outbox outbox, Lecturas lecturas, Solicitudes solicitudes, Cuentas cuentas,
                               Permisos permisos, InvitacionesJdbc invitaciones, AplicarAhora aplicar) {
        this.bd = bd;
        this.outbox = outbox;
        this.lecturas = lecturas;
        this.solicitudes = solicitudes;
        this.cuentas = cuentas;
        this.permisos = permisos;
        this.invitaciones = invitaciones;
        this.aplicar = aplicar;
    }

    /** Lo que la persona puede ver y decidir en el grupo activo. */
    private record Alcance(UUID cuenta, Set<UUID> secciones, boolean coordinacionDeGrupo) {
        boolean ve(Solicitudes.Fila f) {
            return !"borrador".equals(f.estado())
                    && (f.seccionId() == null ? coordinacionDeGrupo : secciones.contains(f.seccionId()));
        }
    }

    @Override
    public Bandeja listar(String estado, UUID seccionId) {
        if (estado != null && !Set.of("enviada", "en_espera", "admitida", "rechazada", "retirada").contains(estado)) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        Alcance a = alcance();
        return bd.tx().enGrupo(() -> {
            Set<UUID> cuentasDeTutores = cuentasDeTutores();
            List<EnBandeja> r = new ArrayList<>();
            for (Solicitudes.Fila f : solicitudes.todas("where estado <> 'borrador' order by enviada_en, id")) {
                if (a.ve(f) && (estado == null || estado.equals(f.estado())) && (seccionId == null || seccionId.equals(f.seccionId()))) {
                    r.add(resumen(f, cuentasDeTutores));
                }
            }
            return new Bandeja(ocupacion(a.secciones()), r);
        });
    }

    @Override
    public Detalle detalle(UUID id) {
        Alcance a = alcance();
        return bd.tx().enGrupo(() -> detalle(visible(a, solicitudes.buscar(id))));
    }

    @Override
    public Detalle admitir(UUID id, Admision admision) {
        Alcance a = alcance();
        Admision ad = admision == null ? new Admision(false, null, Map.of()) : admision;
        Map<Integer, Set<String>> derechos = new HashMap<>();
        (ad.derechos() == null ? Map.<Integer, Set<String>>of() : ad.derechos())
                .forEach((i, d) -> derechos.put(i, Lecturas.validar(d)));
        List<CanalCorreo.Correo> correos = new ArrayList<>();
        UUID[] espera = new UUID[2]; // persona de quien solicita, educando
        Detalle r = bd.tx().enGrupo(() -> {
            Solicitudes.Fila f = visible(a, solicitudes.bloquear(id));
            if (MaquinaDeInscripcion.FINALES.contains(f.estado())) {
                throw new ErrorDeNegocio("inscripcion-ya-resuelta", 409, Map.of("estado", f.estado()));
            }
            MaquinaDeInscripcion.comprobar(f.estado(), "admitida");
            if (derechos.keySet().stream().anyMatch(i -> i < 0 || i >= f.tutores().size())) {
                throw new ErrorDeNegocio("peticion-no-valida", 400);
            }
            UUID seccion = Optional.ofNullable(ad.seccionId()).or(() -> Optional.ofNullable(f.seccionId()))
                    .orElseThrow(() -> new ErrorDeNegocio("sin-seccion", 409));
            solicitudes.seccion(seccion).orElseThrow(Lecturas::noEncontrado);
            if (!a.secciones().contains(seccion)) {
                throw new SinPermiso();
            }
            UUID ronda = solicitudes.rondaAbierta().orElseThrow(() -> new ErrorDeNegocio("conflicto", 409));
            Ocupacion o = ocupacion(Set.of(seccion)).get(0);
            if (o.tope() != null && o.ocupadas() >= o.tope() && !ad.confirmarSobreTope()) {
                throw new ErrorDeNegocio("seccion-llena", 409, Map.of("ocupadas", o.ocupadas(), "tope", o.tope()));
            }
            Timestamp ahora = lecturas.ahora();
            String grupo = invitaciones.nombreDeGrupo();
            UUID educando = Ids.nuevo();
            insertarPersona(educando, f.nombre(), f.apellidos(), f.fechaNacimiento(), ahora);
            bd.jdbc().sql("""
                    insert into pertenencia (id, tenant_id, persona_id, seccion_id, ronda_id, rol, desde)
                    values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, 'educando', ?)""")
                    .params(Ids.nuevo(), educando, seccion, ronda, ahora).update();
            boolean paraMi = "mi".equals(f.para());
            UUID personaSolicitante = paraMi ? educando : null;
            Set<String> derechosSolicitante = Set.of();
            List<Invitaciones.Nueva> invitar = new ArrayList<>();
            Map<UUID, UUID> deSuCuenta = personasConCuenta();
            UUID propia = deSuCuenta.entrySet().stream().filter(e -> e.getValue().equals(f.cuenta())).map(Map.Entry::getKey)
                    .findFirst().orElse(null);
            int orden = 1;
            for (int i = 0; i < f.tutores().size(); i++) {
                Inscripciones.TutorInscrito t = f.tutores().get(i);
                if (paraMi && t.soyYo()) {
                    continue; // Quien se inscribe a sí mismo no es su propio tutor.
                }
                UUID persona = t.soyYo() ? Optional.ofNullable(propia).orElseGet(Ids::nuevo)
                        : hermanoDe(propia, t).orElseGet(Ids::nuevo);
                if (lecturas.persona(persona).isEmpty()) {
                    insertarPersona(persona, t.nombre(), t.apellidos(), null, ahora);
                }
                Set<String> d = derechos.getOrDefault(i, t.soyYo() && !paraMi ? Familias.DERECHOS : Set.of());
                UUID tutela = Ids.nuevo();
                bd.jdbc().sql("""
                        insert into tutela (id, tenant_id, tutor_id, educando_id, parentesco, orden_contacto, desde)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                        .params(tutela, persona, educando, t.parentesco(), orden++, ahora).update();
                bd.jdbc().sql("""
                        insert into derechos_tutor (id, tenant_id, tutela_id, derechos, origen, actor_cuenta_id, desde)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, 'alta', ?, ?)""")
                        .params(Ids.nuevo(), tutela, Lecturas.ordenar(d).toArray(String[]::new), a.cuenta(), ahora).update();
                if (t.soyYo()) {
                    personaSolicitante = persona;
                    derechosSolicitante = d;
                } else if (t.correo() != null && !deSuCuenta.containsKey(persona)) {
                    invitar.add(new Invitaciones.Nueva(derivado(id, "tutor/" + i), persona, t.correo()));
                }
            }
            outbox.publicar(Evento.nuevo("grupo.educando-dado-de-alta.v1", Map.of("educandoId", educando, "seccionId", seccion)));
            if (paraMi) {
                bd.jdbc().sql("""
                        insert into titularidad (id, tenant_id, persona_id, cuenta_id, desde)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?)""")
                        .params(Ids.nuevo(), educando, f.cuenta(), ahora).update();
                outbox.publicar(Evento.nuevo("grupo.titular-vinculado.v1",
                        Map.of("cuentaId", f.cuenta(), "personaId", educando, "seccionId", seccion)));
            } else {
                Map<String, Object> e = new HashMap<>();
                e.put("educandoId", educando);
                e.put("seccionId", seccion);
                e.put("derechos", Lecturas.lista(Lecturas.ordenar(derechosSolicitante)));
                outbox.publicar(Evento.nuevo("grupo.tutor-vinculado.v1",
                        Map.of("cuentaId", f.cuenta(), "personaId", personaSolicitante, "educandos", List.of(e))));
                if (f.correoEducando() != null && lecturas.mayorDeEdad(f.fechaNacimiento())) {
                    // Lo inscribió su familia con 18 o más: actúa ella y se invita a la persona a crear su cuenta.
                    invitar.add(new Invitaciones.Nueva(derivado(id, "titular"), educando, f.correoEducando()));
                }
            }
            for (Invitaciones.Nueva n : invitar) {
                invitaciones.invitarDentro(n, a.cuenta(), grupo, correos);
            }
            bd.jdbc().sql("""
                    update solicitud_inscripcion set estado = 'admitida', educando_id = ?, seccion_id = ?, resuelta_en = ?,
                      resuelta_por = ? where id = ?""")
                    .params(educando, seccion, ahora, a.cuenta(), id).update();
            solicitudes.subirVersion(id, ahora);
            solicitudes.cerrarEnBuzon(id);
            outbox.publicar(Evento.nuevo("grupo.inscripcion-admitida.v1",
                    Map.of("inscripcionId", id, "educandoId", educando, "seccionId", seccion)));
            Solicitudes.avisar(correos, f.correoSolicitante(), grupo);
            espera[0] = personaSolicitante;
            espera[1] = educando;
            return detalle(solicitudes.buscar(id).orElseThrow());
        });
        invitaciones.enviarCorreos(correos);
        // La familia ve a su hija en cuanto acceso aplica el vínculo; la respuesta espera a que esté hecho.
        UUID cuentaFamilia = bd.tx().enGrupo(() -> solicitudes.buscar(id).orElseThrow().cuenta());
        aplicar.hasta(() -> cuentaFamilia.equals(cuentas.cuentasDePersonas(List.of(espera[0])).get(espera[0]))
                && permisos.puede(a.cuenta(), Relaciones.VER_EN_KRAAL, Objeto.educando(espera[1])));
        return r;
    }

    @Override
    public Detalle esperar(UUID id) {
        Alcance a = alcance();
        List<CanalCorreo.Correo> correos = new ArrayList<>();
        Detalle r = bd.tx().enGrupo(() -> {
            Solicitudes.Fila f = visible(a, solicitudes.bloquear(id));
            decidible(f, "en_espera");
            Timestamp ahora = lecturas.ahora();
            bd.jdbc().sql("update solicitud_inscripcion set estado = 'en_espera', en_espera_desde = ? where id = ?").params(ahora, id).update();
            solicitudes.subirVersion(id, ahora);
            outbox.publicar(Evento.nuevo("grupo.inscripcion-en-espera.v1", Map.of("inscripcionId", id)));
            Solicitudes.avisar(correos, f.correoSolicitante(), invitaciones.nombreDeGrupo());
            return detalle(solicitudes.buscar(id).orElseThrow());
        });
        invitaciones.enviarCorreos(correos);
        return r;
    }

    @Override
    public Detalle rechazar(UUID id, String mensajeFamilia, String notaInterna) {
        if ((mensajeFamilia != null && mensajeFamilia.length() > 1000) || (notaInterna != null && notaInterna.length() > 2000)) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        Alcance a = alcance();
        List<CanalCorreo.Correo> correos = new ArrayList<>();
        Detalle r = bd.tx().enGrupo(() -> {
            Solicitudes.Fila f = visible(a, solicitudes.bloquear(id));
            decidible(f, "rechazada");
            Timestamp ahora = lecturas.ahora();
            bd.jdbc().sql("""
                    update solicitud_inscripcion set estado = 'rechazada', mensaje_familia = ?, nota_interna = ?, resuelta_en = ?,
                      resuelta_por = ? where id = ?""")
                    .params(vacio(mensajeFamilia), vacio(notaInterna), ahora, a.cuenta(), id).update();
            solicitudes.subirVersion(id, ahora);
            solicitudes.cerrarEnBuzon(id);
            outbox.publicar(Evento.nuevo("grupo.inscripcion-rechazada.v1", Map.of("inscripcionId", id)));
            Solicitudes.avisar(correos, f.correoSolicitante(), invitaciones.nombreDeGrupo());
            return detalle(solicitudes.buscar(id).orElseThrow());
        });
        invitaciones.enviarCorreos(correos);
        return r;
    }

    @Override
    public void bloquearCuenta(UUID solicitudId) {
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        permisos.exigir(cuenta, Relaciones.COORDINACION, Objeto.grupo(tenant));
        bd.tx().enGrupo(() -> {
            Solicitudes.Fila f = solicitudes.buscar(solicitudId).filter(x -> !"borrador".equals(x.estado()))
                    .orElseThrow(Lecturas::noEncontrado);
            bd.jdbc().sql("""
                    insert into bloqueo_cuenta (tenant_id, cuenta_id, desde, actor_cuenta_id)
                    values (nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?) on conflict do nothing""")
                    .params(f.cuenta(), lecturas.ahora(), cuenta).update();
        });
    }

    @Override
    public List<PeticionVista> peticionesDeVinculo() {
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        permisos.exigir(cuenta, Relaciones.GESTIONAR_FAMILIAS, Objeto.grupo(tenant));
        return bd.tx().enGrupo(() -> bd.jdbc().sql("""
                select v.id, v.nombre, v.apellidos, v.fecha_nacimiento, v.creada_en,
                       (select p.id from persona p join pertenencia pe on pe.persona_id = p.id and pe.rol = 'educando'
                        where lower(p.nombre) = lower(v.nombre) and lower(p.apellidos) = lower(v.apellidos)
                          and p.fecha_nacimiento = v.fecha_nacimiento and p.borrado_en is null limit 1)
                from peticion_vinculo v where not v.descartada and v.atendida_en is null order by v.creada_en, v.id""")
                .query((rs, n) -> new PeticionVista(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getObject(4, LocalDate.class), rs.getTimestamp(5).toInstant(), rs.getObject(6, UUID.class))).list());
    }

    @Override
    public void atenderPeticion(UUID id) {
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        permisos.exigir(cuenta, Relaciones.GESTIONAR_FAMILIAS, Objeto.grupo(tenant));
        bd.tx().enGrupo(() -> {
            int n = bd.jdbc().sql("update peticion_vinculo set atendida_en = coalesce(atendida_en, ?), atendida_por = coalesce(atendida_por, ?) where id = ? and not descartada")
                    .params(lecturas.ahora(), cuenta, id).update();
            if (n == 0) {
                throw Lecturas.noEncontrado();
            }
        });
    }

    // --- Ayudas ----------------------------------------------------------------------------------------------

    private Alcance alcance() {
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        List<UUID> todas = bd.tx().enGrupo(() -> bd.jdbc().sql("select id from seccion order by edad_min").query(UUID.class).list());
        Set<UUID> mias = new LinkedHashSet<>();
        for (UUID s : todas) {
            if (permisos.puede(cuenta, Relaciones.GESTIONAR_INSCRIPCIONES, Objeto.seccion(s))) {
                mias.add(s);
            }
        }
        boolean grupo = permisos.puede(cuenta, Relaciones.COORDINACION, Objeto.grupo(tenant));
        if (mias.isEmpty() && !grupo) {
            throw new SinPermiso();
        }
        return new Alcance(cuenta, mias, grupo);
    }

    private static Solicitudes.Fila visible(Alcance a, Optional<Solicitudes.Fila> f) {
        return f.filter(a::ve).orElseThrow(Lecturas::noEncontrado);
    }

    private static void decidible(Solicitudes.Fila f, String a) {
        if (MaquinaDeInscripcion.FINALES.contains(f.estado())) {
            throw new ErrorDeNegocio("inscripcion-ya-resuelta", 409, Map.of("estado", f.estado()));
        }
        MaquinaDeInscripcion.comprobar(f.estado(), a);
    }

    /** Plazas ocupadas (educandos con pertenencia vigente en la ronda abierta) y tope de cada sección. */
    private List<Ocupacion> ocupacion(Set<UUID> secciones) {
        Timestamp ahora = lecturas.ahora();
        List<Ocupacion> r = new ArrayList<>();
        for (UUID s : secciones) {
            r.add(bd.jdbc().sql("""
                    select s.id, s.nombre, s.tipo, s.tope,
                      (select count(*) from pertenencia pe join ronda ro on ro.id = pe.ronda_id and ro.estado = 'abierta'
                       where pe.seccion_id = s.id and pe.rol = 'educando' and pe.desde <= ? and (pe.hasta is null or pe.hasta > ?))
                    from seccion s where s.id = ?""")
                    .params(ahora, ahora, s)
                    .query((rs, n) -> new Ocupacion(new Familias.Seccion(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)),
                            rs.getInt(5), (Integer) rs.getObject(4))).single());
        }
        return r;
    }

    private EnBandeja resumen(Solicitudes.Fila f, Set<UUID> cuentasDeTutores) {
        List<String> avisos = new ArrayList<>();
        if (!duplicados(f).isEmpty()) {
            avisos.add("posible-duplicado");
        }
        if (f.hermanos() != null || cuentasDeTutores.contains(f.cuenta())) {
            avisos.add("hermano-en-el-grupo");
        }
        if (lecturas.mayorDeEdad(f.fechaNacimiento())) {
            avisos.add("mayor-de-edad");
        }
        return new EnBandeja(f.id(), f.estado(), f.para(), f.nombre(), f.apellidos(), f.fechaNacimiento(),
                solicitudes.edadDeRonda(f.rondaId(), f.fechaNacimiento()), solicitudes.seccion(f.seccionId()).orElse(null),
                f.enviada(), f.enEspera(), avisos);
    }

    private Detalle detalle(Solicitudes.Fila f) {
        List<TutorSolicitado> tutores = new ArrayList<>();
        for (int i = 0; i < f.tutores().size(); i++) {
            Inscripciones.TutorInscrito t = f.tutores().get(i);
            tutores.add(new TutorSolicitado(i, t.nombre(), t.apellidos(), t.parentesco(),
                    t.soyYo() ? f.correoSolicitante() : t.correo(), t.soyYo()));
        }
        return new Detalle(resumen(f, cuentasDeTutores()), f.hermanos(), duplicados(f), tutores, f.contacto(), f.correoEducando(),
                f.mensajeFamilia(), f.notaInterna(), f.educandoId(), f.resuelta(), f.version());
    }

    /** Otras solicitudes vivas o personas del grupo con el mismo nombre, apellidos y fecha de nacimiento. */
    private List<UUID> duplicados(Solicitudes.Fila f) {
        if (f.nombre() == null || f.fechaNacimiento() == null) {
            return List.of();
        }
        return bd.jdbc().sql("""
                select id from solicitud_inscripcion where id <> ? and estado not in ('borrador', 'retirada', 'rechazada')
                  and lower(nombre) = lower(?) and lower(apellidos) = lower(?) and fecha_nacimiento = ?
                union
                select id from persona where lower(nombre) = lower(?) and lower(apellidos) = lower(?) and fecha_nacimiento = ?
                  and borrado_en is null and id is distinct from ?
                order by 1""")
                .params(f.id(), f.nombre(), f.apellidos(), Date.valueOf(f.fechaNacimiento()), f.nombre(), f.apellidos(),
                        Date.valueOf(f.fechaNacimiento()), f.educandoId())
                .query(UUID.class).list();
    }

    private Set<UUID> cuentasDeTutores() {
        return new HashSet<>(personasConCuenta().values());
    }

    /** Tutores y titulares del grupo con cuenta vinculada: persona → cuenta. */
    private Map<UUID, UUID> personasConCuenta() {
        List<UUID> personas = bd.jdbc().sql("""
                select tutor_id from tutela where hasta is null union select persona_id from titularidad where hasta is null""")
                .query(UUID.class).list();
        return personas.isEmpty() ? Map.of() : cuentas.cuentasDePersonas(personas);
    }

    /** Al inscribir a un hermano: el otro tutor ya es persona del grupo si coincide con un tutor de sus hermanos. */
    private Optional<UUID> hermanoDe(UUID solicitante, Inscripciones.TutorInscrito t) {
        if (solicitante == null) {
            return Optional.empty();
        }
        for (UUID hermano : lecturas.educandosDe(solicitante)) {
            for (Lecturas.TutorVigente o : lecturas.tutores(hermano)) {
                if (!o.tutorId().equals(solicitante) && o.nombre().toLowerCase(Locale.ROOT).equals(t.nombre().trim().toLowerCase(Locale.ROOT))
                        && o.apellidos().toLowerCase(Locale.ROOT).equals(t.apellidos().trim().toLowerCase(Locale.ROOT))) {
                    return Optional.of(o.tutorId());
                }
            }
        }
        return Optional.empty();
    }

    private void insertarPersona(UUID id, String nombre, String apellidos, LocalDate nacimiento, Timestamp ahora) {
        bd.jdbc().sql("""
                insert into persona (id, tenant_id, nombre, apellidos, fecha_nacimiento, creada_en, actualizada_en)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                .params(id, nombre.trim(), apellidos.trim(), nacimiento == null ? null : Date.valueOf(nacimiento), ahora, ahora).update();
    }

    private static UUID derivado(UUID solicitud, String que) {
        return UUID.nameUUIDFromBytes((solicitud + "/" + que).getBytes(StandardCharsets.UTF_8));
    }

    private static String vacio(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
