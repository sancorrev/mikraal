package app.mikraal.platform.files;

import app.mikraal.platform.context.CurrentContext;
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

/** {@link FileStore} on an S3-compatible service (RustFS locally). */
public class S3Store implements FileStore, AutoCloseable {

    /**
     * @param endpoint       URL from the backend
     * @param publicEndpoint URL from the clients, to sign the URLs (the host changes locally)
     */
    public record Config(String endpoint, String publicEndpoint, String region, String bucket, String access,
                         String secret, boolean createBucket) {
    }

    private final S3Client s3;
    private final S3Presigner signer;
    private final String bucket;

    public S3Store(Config cfg) {
        var credentials = StaticCredentialsProvider.create(AwsBasicCredentials.create(cfg.access(), cfg.secret()));
        var paths = S3Configuration.builder().pathStyleAccessEnabled(true).build();
        this.s3 = S3Client.builder()
                .endpointOverride(URI.create(cfg.endpoint()))
                .region(Region.of(cfg.region()))
                .credentialsProvider(credentials)
                .serviceConfiguration(paths)
                .httpClient(UrlConnectionHttpClient.create())
                .build();
        this.signer = S3Presigner.builder()
                .endpointOverride(URI.create(cfg.publicEndpoint()))
                .region(Region.of(cfg.region()))
                .credentialsProvider(credentials)
                .serviceConfiguration(paths)
                .build();
        this.bucket = cfg.bucket();
        if (cfg.createBucket() && s3.listBuckets().buckets().stream().noneMatch(b -> b.name().equals(bucket))) {
            s3.createBucket(b -> b.bucket(bucket));
        }
    }

    static String withPrefix(String key) {
        if (key == null || key.isBlank() || key.contains("..") || key.startsWith("/")) {
            throw new IllegalArgumentException("Invalid file key");
        }
        return "groups/" + CurrentContext.tenantRequired() + "/" + key;
    }

    @Override
    public void save(String key, byte[] content, String mimeType) {
        s3.putObject(b -> b.bucket(bucket).key(withPrefix(key)).contentType(mimeType), RequestBody.fromBytes(content));
    }

    @Override
    public byte[] read(String key) {
        return s3.getObjectAsBytes(b -> b.bucket(bucket).key(withPrefix(key))).asByteArray();
    }

    @Override
    public boolean exists(String key) {
        try {
            s3.headObject(b -> b.bucket(bucket).key(withPrefix(key)));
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
    public void delete(String key) {
        s3.deleteObject(b -> b.bucket(bucket).key(withPrefix(key)));
    }

    @Override
    public URI downloadUrl(String key, Duration validity) {
        String k = withPrefix(key);
        return URI.create(signer.presignGetObject(p -> p.signatureDuration(limit(validity))
                .getObjectRequest(g -> g.bucket(bucket).key(k))).url().toString());
    }

    @Override
    public URI uploadUrl(String key, String mimeType, Duration validity) {
        String k = withPrefix(key);
        return URI.create(signer.presignPutObject(p -> p.signatureDuration(limit(validity))
                .putObjectRequest(or -> or.bucket(bucket).key(k).contentType(mimeType))).url().toString());
    }

    private static Duration limit(Duration validity) {
        if (validity.isNegative() || validity.isZero()) {
            throw new IllegalArgumentException("Invalid validity");
        }
        return validity.compareTo(MAX_VALIDITY) > 0 ? MAX_VALIDITY : validity;
    }

    @Override
    public void close() {
        s3.close();
        signer.close();
    }
}
