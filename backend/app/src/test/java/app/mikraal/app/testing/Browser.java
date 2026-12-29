package app.mikraal.app.testing;

import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * A browser, as far as the session needs it: it keeps each site's cookies, sends {@code Origin} when it is not a GET and
 * fills in Keycloak's forms. mikraal's web is not running: what goes to its domain gets to the backend, as its server
 * would forward it.
 */
public final class Browser {

    private static final Pattern FORM = Pattern.compile("<form[^>]*action=\"([^\"]+)\"");

    private final String web;
    private final int backendPort;
    private final HttpClient http = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).build();
    private Map<String, Map<String, String>> cookies = new LinkedHashMap<>();
    /** Every {@code Set-Cookie} of the backend, whole. */
    public final List<String> setCookies = new ArrayList<>();
    /** Every address opened. */
    public final List<String> visited = new ArrayList<>();

    public Browser(String web, int backendPort) {
        this.web = web;
        this.backendPort = backendPort;
    }

    /**
     * Another web open in this same browser: they share the provider's cookies and, as on {@code localhost}, where cookies
     * do not tell ports apart, their own too.
     */
    public Browser at(String otherWeb) {
        Browser b = new Browser(otherWeb, backendPort);
        b.cookies = cookies;
        cookies.put(otherWeb, cookies());
        return b;
    }

    public Map<String, String> cookies() {
        return cookies.computeIfAbsent(web, k -> new LinkedHashMap<>());
    }

    public void forgetProvider() {
        cookies.keySet().removeIf(site -> !site.equals(web));
    }

    /** A call of the web's code to its own domain. */
    public HttpResponse<String> call(String method, String path, String json, String... headers) throws Exception {
        List<String> all = new ArrayList<>(List.of("Mikraal-App", "1.0.0"));
        if (!method.equals("GET")) {
            all.addAll(List.of("Origin", web, "Content-Type", "application/json"));
        }
        all.addAll(List.of(headers));
        return send(method, web + path, json, all);
    }

    /** The same without {@code Origin} or with whatever is said. */
    public HttpResponse<String> callFrom(String origin, String method, String path, String json) throws Exception {
        return send(method, web + path, json, origin == null ? List.of("Mikraal-App", "1.0.0", "Content-Type", "application/json")
                : List.of("Mikraal-App", "1.0.0", "Content-Type", "application/json", "Origin", origin));
    }

    public HttpResponse<String> open(String url) throws Exception {
        visited.add(url);
        return send("GET", url, null, List.of("Accept", "text/html"));
    }

    /** Opens and follows redirects until a page, or until an address of the web that is not the API's. */
    public HttpResponse<String> navigate(String url) throws Exception {
        String at = url;
        while (true) {
            HttpResponse<String> r = open(at);
            if (r.statusCode() / 100 != 3) {
                return r;
            }
            at = URI.create(at).resolve(r.headers().firstValue("Location").orElseThrow()).toString();
            if (at.startsWith(web) && !at.startsWith(web + "/v1/")) {
                visited.add(at);
                return r;
            }
        }
    }

    public String last() {
        return visited.getLast();
    }

    /** Fills in the only form of a provider's page and follows where it leads. */
    public HttpResponse<String> submit(HttpResponse<String> page, Map<String, String> fields) throws Exception {
        String action = form(page);
        HttpResponse<String> r = post(action, fields);
        return r.statusCode() / 100 == 3 ? navigate(URI.create(action).resolve(r.headers().firstValue("Location").orElseThrow()).toString()) : r;
    }

    /** Fills it in and stays with the redirect, without following it. */
    public String submitAndStop(HttpResponse<String> page, Map<String, String> fields) throws Exception {
        return post(form(page), fields).headers().firstValue("Location").orElseThrow();
    }

    /** Whether, once filled in, the provider sends the person back to the web instead of another page of its own. */
    public boolean submitsAndLeaves(HttpResponse<String> page, Map<String, String> fields) throws Exception {
        return post(form(page), fields).headers().firstValue("Location").filter(l -> l.startsWith(web)).isPresent();
    }

    private HttpResponse<String> post(String action, Map<String, String> fields) throws Exception {
        String body = fields.entrySet().stream().map(e -> encode(e.getKey()) + "=" + encode(e.getValue())).collect(Collectors.joining("&"));
        return send("POST", action, body, List.of("Content-Type", "application/x-www-form-urlencoded"));
    }

    private static String form(HttpResponse<String> page) {
        Matcher m = FORM.matcher(page.body());
        if (!m.find()) {
            throw new AssertionError("No form in the page (" + page.statusCode() + ")");
        }
        return m.group(1).replace("&amp;", "&");
    }

    private HttpResponse<String> send(String method, String url, String body, List<String> headers) throws Exception {
        URI to = URI.create(url);
        String site = to.getScheme() + "://" + to.getAuthority();
        boolean ours = site.equals(web);
        HttpRequest.Builder b = HttpRequest.newBuilder(ours ? URI.create(url.replace(web, "http://localhost:" + backendPort)) : to)
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        for (int i = 0; i < headers.size(); i += 2) {
            b.header(headers.get(i), headers.get(i + 1));
        }
        if (ours) {
            b.header("X-Forwarded-Host", to.getAuthority());
        }
        Map<String, String> jar = cookies.computeIfAbsent(site, k -> new LinkedHashMap<>());
        if (!jar.isEmpty()) {
            b.header("Cookie", jar.entrySet().stream().map(e -> e.getKey() + "=" + e.getValue()).collect(Collectors.joining("; ")));
        }
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        for (String c : r.headers().allValues("Set-Cookie")) {
            if (ours) {
                setCookies.add(c);
            }
            String pair = c.split(";", 2)[0];
            String name = pair.substring(0, pair.indexOf('='));
            String value = pair.substring(pair.indexOf('=') + 1);
            if (value.isEmpty() || c.contains("Max-Age=0")) {
                jar.remove(name);
            } else {
                jar.put(name, value);
            }
        }
        return r;
    }

    public static Map<String, String> query(String url) {
        Map<String, String> r = new LinkedHashMap<>();
        String q = URI.create(url).getRawQuery();
        if (q != null) {
            for (String p : q.split("&")) {
                String[] kv = p.split("=", 2);
                r.put(kv[0], URLDecoder.decode(kv.length > 1 ? kv[1] : "", StandardCharsets.UTF_8));
            }
        }
        return r;
    }

    private static String encode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }

    /** The six digits of a second factor (RFC 6238, SHA-1, 30 seconds), as an authenticator app gives them. */
    public static String totp(String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA1");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA1"));
        byte[] h = mac.doFinal(java.nio.ByteBuffer.allocate(8).putLong(System.currentTimeMillis() / 30_000).array());
        int o = h[h.length - 1] & 0xf;
        int n = ((h[o] & 0x7f) << 24 | (h[o + 1] & 0xff) << 16 | (h[o + 2] & 0xff) << 8 | h[o + 3] & 0xff) % 1_000_000;
        return String.format("%06d", n);
    }
}
