package app.mikraal.app.common;

import app.mikraal.activities.api.CalendarLinks;
import app.mikraal.platform.errors.BusinessError;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/**
 * Package 12. Opens a family's calendar for Google, Apple or Outlook, which have no session: the link is the credential, so it
 * is never logged and the answer is never cached.
 */
@RestController
public class CalendarController {

    private static final MediaType CALENDAR = new MediaType("text", "calendar", StandardCharsets.UTF_8);

    private final CalendarLinks links;

    CalendarController(CalendarLinks links) {
        this.links = links;
    }

    /** The link to {@link #open}. */
    public static URI url(String token) {
        return ServletUriComponentsBuilder.fromCurrentContextPath().path("/v1/calendars/{token}.ics").build(token);
    }

    @GetMapping(path = "/v1/calendars/{token}.ics")
    ResponseEntity<String> open(@PathVariable String token) {
        String calendar = links.open(token).orElseThrow(() -> new BusinessError("not-found", 404));
        return ResponseEntity.ok()
                .contentType(CALENDAR)
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header("Referrer-Policy", "no-referrer")
                .body(calendar);
    }
}
