package app.mikraal.app.security;

import app.mikraal.app.security.Webs.Web;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.Optional;
import org.springframework.http.ResponseCookie;

/**
 * The cookies of each web. All of them {@code HttpOnly}, {@code Secure}, {@code SameSite=Lax} and {@code __Host-}: only
 * for the exact domain that set them. {@code Lax} and not {@code Strict} because coming back from the provider is a
 * navigation from another site.
 */
public enum SessionCookies {
    /** The opaque identifier of the session. */
    SESSION(""),
    /** The sign-in attempt under way. */
    ATTEMPT("-attempt"),
    /** Where the person was going: a path of the web, never personal data. */
    RETURN("-return");

    private final String suffix;

    SessionCookies(String suffix) {
        this.suffix = suffix;
    }

    String name(Web web) {
        return "__Host-mikraal-" + web.name() + suffix;
    }

    public Optional<String> read(HttpServletRequest request, Web web) {
        Cookie[] cookies = request.getCookies();
        if (cookies != null) {
            for (Cookie c : cookies) {
                if (c.getName().equals(name(web)) && !c.getValue().isBlank()) {
                    return Optional.of(c.getValue());
                }
            }
        }
        return Optional.empty();
    }

    public String set(Web web, String value, Duration validity) {
        return ResponseCookie.from(name(web), value).httpOnly(true).secure(true).sameSite("Lax").path("/").maxAge(validity).build()
                .toString();
    }

    public String clear(Web web) {
        return set(web, "", Duration.ZERO);
    }
}
