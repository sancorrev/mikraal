package app.mikraal.acceso.api;

/** Relaciones del modelo de permisos ({@code modulos/acceso/impl/src/main/resources/permisos/modelo.fga}). */
public final class Relaciones {

    // grupo
    public static final String COORDINACION = "coordinacion";
    public static final String SECRETARIA = "secretaria";
    public static final String TESORERIA = "tesoreria";
    // seccion, educando y solicitud
    public static final String GRUPO = "grupo";
    public static final String SECCION = "seccion";
    public static final String SCOUTER = "scouter";
    public static final String TITULAR = "titular";
    public static final String TUTOR = "tutor";
    public static final String PUEDE_VER = "puede_ver";
    public static final String PUEDE_DOCUMENTAR = "puede_documentar";
    public static final String PUEDE_FIRMAR = "puede_firmar";
    public static final String PUEDE_PAGAR = "puede_pagar";
    public static final String RECIBE_AVISOS = "recibe_avisos";
    public static final String PUEDE_RECOGER = "puede_recoger";
    public static final String VER_SALUD = "ver_salud";
    public static final String EDUCANDO = "educando";
    public static final String SOLICITANTE = "solicitante";

    private Relaciones() {
    }
}
