package app.mikraal.platform.push;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Package 11. Which endpoints a push may be sent to. The client sends the endpoint and this server makes requests to it,
 * so without this anyone with an account could aim it at an internal address. A closed list of push services, by name:
 * never an address, a port, credentials nor another scheme. Checked when it is registered and again before each request;
 * {@link WebPushChannel} follows no redirect either.
 */
public final class PushEndpoints {

    public static final int MAX_LENGTH = 2048;
    /** A name with at least two labels and a last one of letters, so it can never be an IP address. */
    private static final Pattern HOST = Pattern.compile("(\\*\\.)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z]{2,}");

    private final List<String> hosts;

    /** @param hosts exact names, or {@code *.example.com} for any name under it (not itself) */
    public PushEndpoints(List<String> hosts) {
        for (String h : hosts) {
            if (!HOST.matcher(h).matches()) {
                throw new IllegalStateException("mikraal.push.allowed-hosts: not a host name: " + h);
            }
        }
        this.hosts = List.copyOf(hosts);
    }

    public boolean allows(String endpoint) {
        if (endpoint == null || endpoint.length() > MAX_LENGTH || endpoint.chars().anyMatch(c -> c <= ' ' || c > '~')) {
            return false;
        }
        URI u;
        try {
            u = new URI(endpoint);
        } catch (URISyntaxException e) {
            return false;
        }
        String host = u.getHost();
        // Only the form a browser gives, in lower case and without a port: the same endpoint is always the same text, and
        // that text is what says whose it is.
        return host != null && endpoint.startsWith("https://" + host + "/") && u.getRawFragment() == null
                && hosts.stream().anyMatch(h -> h.startsWith("*.") ? host.endsWith(h.substring(1)) : host.equals(h));
    }
}
