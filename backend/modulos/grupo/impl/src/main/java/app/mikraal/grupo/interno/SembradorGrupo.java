package app.mikraal.grupo.interno;

import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.semilla.Sembrador;
import app.mikraal.plataforma.semilla.Semilla;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Siembra grupos, secciones, rondas, personas, pertenencias, tutelas y cargos. Idempotente. */
@Component
@Profile("local")
class SembradorGrupo implements Sembrador {

    private final ModuloBd bd;
    private final Clock reloj;

    private final FichasPublicas fichas;

    SembradorGrupo(@Qualifier("grupoBd") ModuloBd bd, Clock reloj, FichasPublicas fichas) {
        this.bd = bd;
        this.reloj = reloj;
        this.fichas = fichas;
    }

    @Override
    public int orden() {
        return 10;
    }

    @Override
    public void sembrar(Semilla semilla) {
        for (Semilla.Nodo g : semilla.lista("grupos")) {
            UUID tenant = g.id("id");
            ZoneId zona = ZoneId.of(g.texto("zona_horaria"));
            bd.tx().sinGrupo(() -> bd.jdbc()
                    .sql("insert into grupo (id, nombre, zona_horaria, provincia, creado_en, municipio, verificado, visibilidad,"
                         + " plazo_abierto) values (?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do update set"
                         + " municipio = excluded.municipio, verificado = excluded.verificado,"
                         + " visibilidad = excluded.visibilidad, plazo_abierto = excluded.plazo_abierto")
                    .params(tenant, g.texto("nombre"), zona.getId(), g.textoO("provincia", null), ahora(),
                            g.textoO("municipio", null), Boolean.parseBoolean(g.textoO("verificado", "false")),
                            g.textoO("visibilidad", "solo_enlace"), Boolean.parseBoolean(g.textoO("plazo_abierto", "false")))
                    .update());
            ContextoActual.con(Contexto.sistema(tenant), () -> bd.tx().enGrupo(() -> {
                sembrarGrupo(g, tenant, zona);
                sembrarTitulares(semilla, g, tenant, zona);
                sembrarInvitaciones(semilla, g, tenant);
                fichas.refrescar();
                fichas.enlaceVigente();
            }));
        }
    }

    private void sembrarGrupo(Semilla.Nodo g, UUID tenant, ZoneId zona) {
        Map<String, UUID> secciones = new HashMap<>();
        for (Semilla.Nodo s : g.lista("secciones")) {
            secciones.put(s.texto("clave"), s.id("id"));
            bd.jdbc().sql("insert into seccion (id, tenant_id, tipo, nombre, edad_min, edad_max) values (?, ?, ?, ?, ?, ?) "
                          + "on conflict (id) do nothing")
                    .params(s.id("id"), tenant, s.texto("clave"), s.texto("nombre"), s.entero("edad_min"), s.entero("edad_max"))
                    .update();
        }
        Map<String, UUID> rondas = new HashMap<>();
        for (Semilla.Nodo r : g.lista("rondas")) {
            rondas.put(r.texto("clave"), r.id("id"));
            bd.jdbc().sql("insert into ronda (id, tenant_id, nombre, desde, hasta, estado) values (?, ?, ?, ?, ?, ?) "
                          + "on conflict (id) do nothing")
                    .params(r.id("id"), tenant, r.texto("nombre"), r.fecha("desde"), r.fecha("hasta"), r.texto("estado"))
                    .update();
        }
        Map<String, UUID> personas = new HashMap<>();
        for (Semilla.Nodo p : g.lista("personas")) {
            personas.put(p.texto("clave"), p.id("id"));
            bd.jdbc().sql("""
                          insert into persona (id, tenant_id, nombre, apellidos, fecha_nacimiento, creada_en, actualizada_en)
                          values (?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(p.id("id"), tenant, p.texto("nombre"), p.texto("apellidos"), p.fecha("fecha_nacimiento"),
                            ahora(), ahora())
                    .update();
        }
        for (Semilla.Nodo p : g.lista("pertenencias")) {
            bd.jdbc().sql("""
                          insert into pertenencia (id, tenant_id, persona_id, seccion_id, ronda_id, rol, desde)
                          values (?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(p.id("id"), tenant, personas.get(p.texto("persona")), secciones.get(p.texto("seccion")),
                            rondas.get(p.texto("ronda")), p.texto("rol"), inicio(p.fecha("desde"), zona))
                    .update();
        }
        for (Semilla.Nodo t : g.lista("tutelas")) {
            Timestamp desde = inicio(t.fecha("desde"), zona);
            bd.jdbc().sql("""
                          insert into tutela (id, tenant_id, tutor_id, educando_id, parentesco, orden_contacto, desde)
                          values (?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(t.id("id"), tenant, personas.get(t.texto("tutor")), personas.get(t.texto("educando")),
                            t.textoO("parentesco", null), t.tiene("orden") ? t.entero("orden") : null, desde)
                    .update();
            // Derechos iniciales (paquete 03): id derivado de la tutela para que sea estable entre ejecuciones.
            UUID derechos = UUID.nameUUIDFromBytes((t.id("id") + "/alta").getBytes(java.nio.charset.StandardCharsets.UTF_8));
            bd.jdbc().sql("""
                          insert into derechos_tutor (id, tenant_id, tutela_id, derechos, origen, desde)
                          values (?, ?, ?, ?, 'alta', ?) on conflict (id) do nothing""")
                    .params(derechos, tenant, t.id("id"), t.textos("derechos").toArray(String[]::new), desde)
                    .update();
        }
        for (Semilla.Nodo c : g.lista("cargos")) {
            UUID seccion = c.tiene("seccion") ? secciones.get(c.texto("seccion")) : null;
            bd.jdbc().sql("insert into cargo (id, tenant_id, persona_id, tipo, seccion_id, desde) values (?, ?, ?, ?, ?, ?) "
                          + "on conflict (id) do nothing")
                    .params(c.id("id"), tenant, personas.get(c.texto("persona")), c.texto("cargo"), seccion,
                            inicio(c.fecha("desde"), zona))
                    .update();
        }
    }

    /** Paquete 03: una cuenta vinculada a su propia ficha de educando, con 18 años cumplidos, es su titular. */
    private void sembrarTitulares(Semilla semilla, Semilla.Nodo g, UUID tenant, ZoneId zona) {
        Map<String, Semilla.Nodo> personas = new HashMap<>();
        g.lista("personas").forEach(p -> personas.put(p.texto("clave"), p));
        java.util.Set<String> educandos = new java.util.HashSet<>();
        g.lista("pertenencias").stream().filter(p -> "educando".equals(p.texto("rol"))).forEach(p -> educandos.add(p.texto("persona")));
        LocalDate hoy = LocalDate.ofInstant(reloj.instant(), zona);
        for (Semilla.Nodo c : semilla.lista("cuentas")) {
            for (String clave : c.textos("personas")) {
                String[] gp = clave.split("/");
                if (!gp[0].equals(g.texto("clave")) || !educandos.contains(gp[1])) {
                    continue;
                }
                Semilla.Nodo p = personas.get(gp[1]);
                if (java.time.Period.between(p.fecha("fecha_nacimiento"), hoy).getYears() < 18) {
                    continue;
                }
                UUID id = UUID.nameUUIDFromBytes((c.id("id") + "/titular/" + p.id("id")).getBytes(java.nio.charset.StandardCharsets.UTF_8));
                bd.jdbc().sql("""
                              insert into titularidad (id, tenant_id, persona_id, cuenta_id, desde) values (?, ?, ?, ?, ?)
                              on conflict do nothing""")
                        .params(id, tenant, p.id("id"), c.id("id"), ahora()).update();
            }
        }
    }

    /** Paquete 03: invitaciones pendientes (con su entrada en el buzón) y mayorías de edad ya alcanzadas. */
    private void sembrarInvitaciones(Semilla semilla, Semilla.Nodo g, UUID tenant) {
        Map<String, UUID> personas = new HashMap<>();
        g.lista("personas").forEach(p -> personas.put(p.texto("clave"), p.id("id")));
        UUID actor = semilla.lista("cuentas").get(0).id("id");
        if (g.tiene("invitaciones")) {
            for (Semilla.Nodo i : g.lista("invitaciones")) {
                String correo = i.texto("correo").toLowerCase(java.util.Locale.ROOT);
                bd.jdbc().sql("""
                              insert into invitacion (id, tenant_id, persona_id, tipo, correo, estado, creada_en, caduca_en, actor_cuenta_id)
                              values (?, ?, ?, 'tutor', ?, 'enviada', ?, ?, ?) on conflict do nothing""")
                        .params(i.id("id"), tenant, personas.get(i.texto("persona")), correo, ahora(),
                                Timestamp.from(reloj.instant().plus(InvitacionesJdbc.VIGENCIA)), actor)
                        .update();
                bd.jdbc().sql("insert into buzon_invitaciones (invitacion_id, tenant_id, correo_sha256) values (?, ?, ?) on conflict do nothing")
                        .params(i.id("id"), tenant, InvitacionesJdbc.sha256(correo)).update();
            }
        }
        // Quien ya tenía 18 años al cargar la semilla no genera evento: ya se sabía.
        bd.jdbc().sql("""
                      insert into mayoria_alcanzada (tenant_id, persona_id, alcanzada_en)
                      select distinct p.tenant_id, p.id, cast(? as timestamptz) from persona p join pertenencia pe on pe.persona_id = p.id
                      where pe.rol = 'educando' and p.fecha_nacimiento <= ? on conflict do nothing""")
                .params(ahora(), java.time.LocalDate.ofInstant(reloj.instant(), java.time.ZoneOffset.UTC).minusYears(18)).update();
    }

    private static Timestamp inicio(LocalDate dia, ZoneId zona) {
        return Timestamp.from(dia.atStartOfDay(zona).toInstant());
    }

    private Timestamp ahora() {
        return Timestamp.from(reloj.instant());
    }
}
