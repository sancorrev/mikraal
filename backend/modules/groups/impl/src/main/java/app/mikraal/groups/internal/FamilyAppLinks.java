package app.mikraal.groups.internal;

import java.net.URI;
import java.util.UUID;

/**
 * Addresses of the families app that this module gives away: in the invitation email and in the group's link, which the
 * kraal shows as a QR. They match the routes of {@code web/family/app}.
 */
final class FamilyAppLinks {

    private final String origin;

    /** @param origin scheme, host and port, with nothing after it: {@code https} except on this computer */
    FamilyAppLinks(String origin) {
        URI u = URI.create(origin);
        boolean secure = "https".equals(u.getScheme()) || ("http".equals(u.getScheme()) && "localhost".equals(u.getHost()));
        if (!secure || u.getHost() == null || !origin.equals(u.getScheme() + "://" + u.getAuthority()) || u.getUserInfo() != null) {
            throw new IllegalStateException("mikraal.groups.family-app-origin must be an https origin, without a path");
        }
        this.origin = origin;
    }

    String invitation(UUID id) {
        return origin + "/invitaciones/" + id;
    }

    String group(String code) {
        return origin + "/enlaces/" + code;
    }
}
