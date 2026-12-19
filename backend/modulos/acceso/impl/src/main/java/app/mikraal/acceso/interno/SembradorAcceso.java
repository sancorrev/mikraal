package app.mikraal.acceso.interno;

import static app.mikraal.acceso.api.Relaciones.COORDINACION;
import static app.mikraal.acceso.api.Relaciones.GRUPO;
import static app.mikraal.acceso.api.Relaciones.SCOUTER;
import static app.mikraal.acceso.api.Relaciones.SECCION;
import static app.mikraal.acceso.api.Relaciones.SECRETARIA;
import static app.mikraal.acceso.api.Relaciones.TESORERIA;
import static app.mikraal.acceso.api.Relaciones.TITULAR;
import static app.mikraal.acceso.api.Relaciones.TUTOR;

import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Condiciones;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Relaciones;
import app.mikraal.acceso.api.Tupla;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.semilla.Sembrador;
import app.mikraal.plataforma.semilla.Semilla;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.Period;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Siembra cuentas, vínculos cuenta-persona y las relaciones de permisos (cargos, secciones, tutores y
 * titulares). Idempotente.
 */
@Component
@Profile("local")
class SembradorAcceso implements Sembrador {

    private final ModuloBd bd;
    private final Permisos permisos;
    private final Clock reloj;

    private final Condiciones condiciones;

    SembradorAcceso(@Qualifier("accesoBd") ModuloBd bd, Permisos permisos, Clock reloj, Condiciones condiciones) {
        this.bd = bd;
        this.permisos = permisos;
        this.reloj = reloj;
        this.condiciones = condiciones;
    }

    @Override
    public int orden() {
        return 20;
    }

    @Override
    public void sembrar(Semilla semilla) {
        // grupo/persona -> (tenant, persona)
        Map<String, UUID[]> personas = new HashMap<>();
        Map<String, LocalDate> nacimientos = new HashMap<>();
        Map<String, String[]> nombres = new HashMap<>();
        for (Semilla.Nodo g : semilla.lista("grupos")) {
            for (Semilla.Nodo p : g.lista("personas")) {
                String clave = g.texto("clave") + "/" + p.texto("clave");
                nombres.put(clave, new String[] {p.texto("nombre"), p.texto("apellidos")});
                personas.put(clave, new UUID[] {g.id("id"), p.id("id")});
                nacimientos.put(clave, p.fecha("fecha_nacimiento"));
            }
        }
        Map<String, UUID> cuentaDePersona = new HashMap<>();
        Timestamp ahora = Timestamp.from(reloj.instant());
        for (Semilla.Nodo c : semilla.lista("cuentas")) {
            UUID cuenta = c.id("id");
            bd.tx().sinGrupo(() -> bd.jdbc()
                    .sql("insert into cuenta (id, idp_sujeto, creada_en) values (?, ?, ?) on conflict (id) do nothing")
                    .params(cuenta, c.texto("idp_sujeto"), ahora).update());
            // Alta completa (paquete 02): correo verificado, mayoría de edad y condiciones vigentes.
            String[] nombre = nombres.get(c.textos("personas").get(0));
            ContextoActual.con(Contexto.deCuenta(cuenta, null), () -> bd.tx().sinGrupo(() -> bd.jdbc().sql("""
                    insert into cuenta_datos (cuenta_id, correo, correo_verificado_en, nombre, apellidos, idioma,
                                              mayor_de_edad_en, condiciones_version, condiciones_aceptadas_en, actualizada_en)
                    values (?, ?, ?, ?, ?, 'es-ES', ?, ?, ?, ?) on conflict do nothing""")
                    .params(cuenta, c.texto("correo"), ahora, nombre[0], nombre[1], ahora, condiciones.vigentes().version(),
                            ahora, ahora).update()));
            for (String p : c.textos("personas")) {
                UUID[] tp = personas.get(p);
                cuentaDePersona.put(p, cuenta);
                // El id del vínculo se deriva de cuenta y persona para que sea estable entre ejecuciones.
                UUID vinculo = UUID.nameUUIDFromBytes((cuenta + "/" + tp[1]).getBytes(java.nio.charset.StandardCharsets.UTF_8));
                ContextoActual.con(Contexto.sistema(tp[0]), () -> bd.tx().enGrupo(() -> bd.jdbc()
                        .sql("insert into cuenta_persona (id, tenant_id, cuenta_id, persona_id, desde) values (?, ?, ?, ?, ?) "
                             + "on conflict (id) do nothing")
                        .params(vinculo, tp[0], cuenta, tp[1], ahora).update()));
            }
        }
        permisos.conceder(tuplas(semilla, cuentaDePersona, nacimientos));
    }

    private List<Tupla> tuplas(Semilla semilla, Map<String, UUID> cuentaDePersona, Map<String, LocalDate> nacimientos) {
        List<Tupla> t = new ArrayList<>();
        LocalDate hoy = LocalDate.ofInstant(reloj.instant(), java.time.ZoneOffset.UTC);
        for (Semilla.Nodo g : semilla.lista("grupos")) {
            String gc = g.texto("clave");
            Objeto grupo = Objeto.grupo(g.id("id"));
            Map<String, Objeto> secciones = new HashMap<>();
            for (Semilla.Nodo s : g.lista("secciones")) {
                Objeto seccion = Objeto.seccion(s.id("id"));
                secciones.put(s.texto("clave"), seccion);
                t.add(Tupla.de(grupo, GRUPO, seccion));
            }
            Map<String, UUID> ids = new HashMap<>();
            g.lista("personas").forEach(p -> ids.put(p.texto("clave"), p.id("id")));
            for (Semilla.Nodo p : g.lista("pertenencias")) {
                if (!"educando".equals(p.texto("rol"))) {
                    continue;
                }
                String clave = gc + "/" + p.texto("persona");
                Objeto educando = Objeto.educando(ids.get(p.texto("persona")));
                t.add(Tupla.de(grupo, GRUPO, educando));
                t.add(Tupla.de(secciones.get(p.texto("seccion")), SECCION, educando));
                UUID propia = cuentaDePersona.get(clave);
                if (propia != null && Period.between(nacimientos.get(clave), hoy).getYears() >= 18) {
                    t.add(Tupla.de(Objeto.cuenta(propia), TITULAR, educando));
                }
            }
            for (Semilla.Nodo tu : g.lista("tutelas")) {
                UUID cuenta = cuentaDePersona.get(gc + "/" + tu.texto("tutor"));
                if (cuenta == null) {
                    continue;
                }
                Objeto educando = Objeto.educando(ids.get(tu.texto("educando")));
                t.add(Tupla.de(Objeto.cuenta(cuenta), TUTOR, educando));
                for (String derecho : tu.textos("derechos")) {
                    t.add(Tupla.de(Objeto.cuenta(cuenta), Relaciones.deDerecho(derecho), educando));
                }
            }
            for (Semilla.Nodo c : g.lista("cargos")) {
                UUID cuenta = cuentaDePersona.get(gc + "/" + c.texto("persona"));
                if (cuenta == null) {
                    continue;
                }
                Objeto quien = Objeto.cuenta(cuenta);
                switch (c.texto("cargo")) {
                    case "coordinacion-grupo" -> t.add(Tupla.de(quien, COORDINACION, grupo));
                    case "secretaria" -> t.add(Tupla.de(quien, SECRETARIA, grupo));
                    case "tesoreria" -> t.add(Tupla.de(quien, TESORERIA, grupo));
                    case "coordinacion-seccion" -> t.add(Tupla.de(quien, COORDINACION, secciones.get(c.texto("seccion"))));
                    case "scouter" -> t.add(Tupla.de(quien, SCOUTER, secciones.get(c.texto("seccion"))));
                    default -> throw new IllegalStateException("Cargo desconocido en la semilla: " + c.texto("cargo"));
                }
            }
        }
        return t;
    }
}
