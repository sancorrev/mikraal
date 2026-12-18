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

    SembradorGrupo(@Qualifier("grupoBd") ModuloBd bd, Clock reloj) {
        this.bd = bd;
        this.reloj = reloj;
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
                    .sql("insert into grupo (id, nombre, zona_horaria, provincia, creado_en) values (?, ?, ?, ?, ?) "
                         + "on conflict (id) do nothing")
                    .params(tenant, g.texto("nombre"), zona.getId(), g.textoO("provincia", null), ahora())
                    .update());
            ContextoActual.con(Contexto.sistema(tenant), () -> bd.tx().enGrupo(() -> sembrarGrupo(g, tenant, zona)));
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
            bd.jdbc().sql("insert into tutela (id, tenant_id, tutor_id, educando_id, desde) values (?, ?, ?, ?, ?) "
                          + "on conflict (id) do nothing")
                    .params(t.id("id"), tenant, personas.get(t.texto("tutor")), personas.get(t.texto("educando")),
                            inicio(t.fecha("desde"), zona))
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

    private static Timestamp inicio(LocalDate dia, ZoneId zona) {
        return Timestamp.from(dia.atStartOfDay(zona).toInstant());
    }

    private Timestamp ahora() {
        return Timestamp.from(reloj.instant());
    }
}
