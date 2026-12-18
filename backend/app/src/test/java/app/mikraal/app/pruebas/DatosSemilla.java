package app.mikraal.app.pruebas;

import app.mikraal.plataforma.semilla.Semilla;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Acceso cómodo a los identificadores de la semilla. */
public final class DatosSemilla {

    public static final Semilla SEMILLA = Semilla.desdeClasspath();

    private DatosSemilla() {
    }

    public static Semilla.Nodo grupoNodo(String clave) {
        return SEMILLA.lista("grupos").stream().filter(g -> g.texto("clave").equals(clave)).findFirst().orElseThrow();
    }

    public static UUID grupo(String clave) {
        return grupoNodo(clave).id("id");
    }

    public static UUID persona(String grupo, String clave) {
        return grupoNodo(grupo).lista("personas").stream().filter(p -> p.texto("clave").equals(clave)).findFirst()
                .orElseThrow().id("id");
    }

    public static UUID seccion(String grupo, String clave) {
        return grupoNodo(grupo).lista("secciones").stream().filter(p -> p.texto("clave").equals(clave)).findFirst()
                .orElseThrow().id("id");
    }

    public static Semilla.Nodo cuenta(String clave) {
        return SEMILLA.lista("cuentas").stream().filter(c -> c.texto("clave").equals(clave)).findFirst().orElseThrow();
    }

    public static UUID cuentaId(String clave) {
        return cuenta(clave).id("id");
    }

    public static String sujeto(String clave) {
        return cuenta(clave).texto("idp_sujeto");
    }

    /** Textos personales de la semilla (nombres completos, correos y fechas de nacimiento). */
    public static List<String> datosPersonales() {
        List<String> r = new ArrayList<>();
        for (Semilla.Nodo g : SEMILLA.lista("grupos")) {
            for (Semilla.Nodo p : g.lista("personas")) {
                r.add(p.texto("nombre") + " " + p.texto("apellidos"));
                r.add(p.texto("apellidos"));
                r.add(p.texto("fecha_nacimiento"));
            }
        }
        SEMILLA.lista("cuentas").forEach(c -> r.add(c.texto("correo")));
        return r;
    }
}
