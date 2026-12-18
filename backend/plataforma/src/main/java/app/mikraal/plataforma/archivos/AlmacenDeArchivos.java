package app.mikraal.plataforma.archivos;

import java.net.URI;
import java.time.Duration;

/**
 * Almacenamiento de ficheros compatible con S3. Todas las claves van bajo el prefijo del grupo activo
 * ({@code grupos/<tenant>/}): el grupo sale del contexto, nunca de quien llama. Las URL firmadas caducan en
 * minutos (como mucho, {@link #VALIDEZ_MAXIMA}).
 */
public interface AlmacenDeArchivos {

    Duration VALIDEZ_MAXIMA = Duration.ofMinutes(15);

    void guardar(String clave, byte[] contenido, String tipoMime);

    byte[] leer(String clave);

    boolean existe(String clave);

    void borrar(String clave);

    URI urlDeDescarga(String clave, Duration validez);

    URI urlDeSubida(String clave, String tipoMime, Duration validez);
}
