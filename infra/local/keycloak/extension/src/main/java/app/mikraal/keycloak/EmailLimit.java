package app.mikraal.keycloak;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import org.keycloak.models.SingleUseObjectProvider;

/**
 * How many emails of one kind an address gets: one per pause and a few per hour, whoever asks and from wherever. What it
 * remembers is the hash of the address, only for that hour.
 */
record EmailLimit(int pauseSeconds, int perHour) {

    private static final int HOUR = 3600;

    boolean allows(SingleUseObjectProvider memory, String realm, String kind, String address) {
        String key = "mikraal-email-" + hash(realm + ' ' + kind + ' ' + address.toLowerCase(Locale.ROOT));
        if (!memory.putIfAbsent(key + "-pause", pauseSeconds)) {
            return false;
        }
        for (int i = 0; i < perHour; i++) {
            if (memory.putIfAbsent(key + '-' + i, HOUR)) {
                return true;
            }
        }
        return false;
    }

    private static String hash(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
