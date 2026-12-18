package app.mikraal.plataforma.archivos;

import app.mikraal.plataforma.contexto.ContextoActual;
import java.net.URI;
import java.time.Duration;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

/** {@link AlmacenDeArchivos} sobre un servicio compatible con S3 (MinIO en local). */
public class AlmacenS3 implements AlmacenDeArchivos, AutoCloseable {

    /**
     * @param endpoint        URL desde el backend
     * @param endpointPublico URL desde los clientes, para firmar las URL (en local cambia el host)
     */
    public record Config(String endpoint, String endpointPublico, String region, String cubo, String acceso,
                         String secreto, boolean crearCubo) {
    }

    private final S3Client s3;
    private final S3Presigner firmante;
    private final String cubo;

    public AlmacenS3(Config cfg) {
        var credenciales = StaticCredentialsProvider.create(AwsBasicCredentials.create(cfg.acceso(), cfg.secreto()));
        var rutas = S3Configuration.builder().pathStyleAccessEnabled(true).build();
        this.s3 = S3Client.builder()
                .endpointOverride(URI.create(cfg.endpoint()))
                .region(Region.of(cfg.region()))
                .credentialsProvider(credenciales)
                .serviceConfiguration(rutas)
                .httpClient(UrlConnectionHttpClient.create())
                .build();
        this.firmante = S3Presigner.builder()
                .endpointOverride(URI.create(cfg.endpointPublico()))
                .region(Region.of(cfg.region()))
                .credentialsProvider(credenciales)
                .serviceConfiguration(rutas)
                .build();
        this.cubo = cfg.cubo();
        if (cfg.crearCubo() && s3.listBuckets().buckets().stream().noneMatch(b -> b.name().equals(cubo))) {
            s3.createBucket(b -> b.bucket(cubo));
        }
    }

    static String conPrefijo(String clave) {
        if (clave == null || clave.isBlank() || clave.contains("..") || clave.startsWith("/")) {
            throw new IllegalArgumentException("Clave de archivo no válida");
        }
        return "grupos/" + ContextoActual.tenantObligatorio() + "/" + clave;
    }

    @Override
    public void guardar(String clave, byte[] contenido, String tipoMime) {
        s3.putObject(b -> b.bucket(cubo).key(conPrefijo(clave)).contentType(tipoMime), RequestBody.fromBytes(contenido));
    }

    @Override
    public byte[] leer(String clave) {
        return s3.getObjectAsBytes(b -> b.bucket(cubo).key(conPrefijo(clave))).asByteArray();
    }

    @Override
    public boolean existe(String clave) {
        try {
            s3.headObject(b -> b.bucket(cubo).key(conPrefijo(clave)));
            return true;
        } catch (NoSuchKeyException e) {
            return false;
        } catch (software.amazon.awssdk.services.s3.model.S3Exception e) {
            if (e.statusCode() == 404) {
                return false;
            }
            throw e;
        }
    }

    @Override
    public void borrar(String clave) {
        s3.deleteObject(b -> b.bucket(cubo).key(conPrefijo(clave)));
    }

    @Override
    public URI urlDeDescarga(String clave, Duration validez) {
        String k = conPrefijo(clave);
        return URI.create(firmante.presignGetObject(p -> p.signatureDuration(acotar(validez))
                .getObjectRequest(g -> g.bucket(cubo).key(k))).url().toString());
    }

    @Override
    public URI urlDeSubida(String clave, String tipoMime, Duration validez) {
        String k = conPrefijo(clave);
        return URI.create(firmante.presignPutObject(p -> p.signatureDuration(acotar(validez))
                .putObjectRequest(o -> o.bucket(cubo).key(k).contentType(tipoMime))).url().toString());
    }

    private static Duration acotar(Duration validez) {
        if (validez.isNegative() || validez.isZero()) {
            throw new IllegalArgumentException("Validez no válida");
        }
        return validez.compareTo(VALIDEZ_MAXIMA) > 0 ? VALIDEZ_MAXIMA : validez;
    }

    @Override
    public void close() {
        s3.close();
        firmante.close();
    }
}
