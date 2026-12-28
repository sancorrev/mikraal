package app.mikraal.app.security;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** mikraal's webs that call this API from a browser ({@code mikraal.web-session.webs}), each on its own domain. */
@Component
public class Webs {

    /**
     * @param name   {@code family} or {@code kraal}: also the part of the API that is its own
     * @param origin its address as a browser sends it in {@code Origin}
     * @param landing the page it goes to after signing in
     */
    public record Web(String name, String origin, URI landing) {
    }

    private final List<Web> all;

    Webs(Environment env) {
        List<Web> r = new ArrayList<>();
        for (String name : env.getProperty("mikraal.web-session.webs", String[].class, new String[0])) {
            String p = "mikraal.web-session." + name + ".";
            String origin = env.getRequiredProperty(p + "origin");
            r.add(new Web(name, origin, URI.create(origin + env.getRequiredProperty(p + "landing"))));
        }
        this.all = List.copyOf(r);
    }

    public List<Web> all() {
        return all;
    }

    /**
     * The web this request came through, as its server says when it forwards it. Only to choose between the cookies of
     * several webs on the same domain with different ports, as locally: anybody can write this header, so it allows nothing.
     */
    public Optional<Web> forwardedBy(HttpServletRequest request) {
        String host = request.getHeader("X-Forwarded-Host");
        return all.stream().filter(w -> URI.create(w.origin()).getAuthority().equals(host)).findFirst();
    }

    /** Those that have this cookie in the request, without the ones that are not the web it came through, if known. */
    public List<Web> withCookie(SessionCookies cookie, HttpServletRequest request) {
        Optional<Web> through = forwardedBy(request);
        return all.stream().filter(w -> through.isEmpty() || through.get().equals(w))
                .filter(w -> cookie.read(request, w).isPresent()).toList();
    }

    public Optional<Web> ofOrigin(String origin) {
        return all.stream().filter(w -> w.origin().equals(origin)).findFirst();
    }
}
