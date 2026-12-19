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

    // Paquete 03
    public static final String GESTIONAR_FAMILIAS = "gestionar_familias";
    public static final String VER_CENSO = "ver_censo";
    public static final String VER_EN_KRAAL = "ver_en_kraal";
    public static final String GESTIONAR_DERECHOS = "gestionar_derechos";
    public static final String GESTIONAR_INSCRIPCIONES = "gestionar_inscripciones";

    /** Los seis derechos de un tutor, con el nombre de la API, y su relación en el modelo. */
    public static final java.util.Map<String, String> DE_DERECHO = java.util.Map.of(
            "ver", PUEDE_VER, "documentar", PUEDE_DOCUMENTAR, "firmar", PUEDE_FIRMAR,
            "pagar", PUEDE_PAGAR, "avisos", RECIBE_AVISOS, "recoger", PUEDE_RECOGER);

    /** Relación del modelo para un derecho de la API ({@code ver}, {@code firmar}…). */
    public static String deDerecho(String derecho) {
        String r = DE_DERECHO.get(derecho);
        if (r == null) {
            throw new IllegalArgumentException("Derecho desconocido: " + derecho);
        }
        return r;
    }

    private Relaciones() {
    }
}
