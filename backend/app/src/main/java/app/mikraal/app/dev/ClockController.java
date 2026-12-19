package app.mikraal.app.dev;

import app.mikraal.platform.clock.AdjustableClock;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Moves the backend clock. It ONLY exists in the local profile, for the Bruno journeys that depend on the
 * date. A test checks that the route does not exist outside that profile. Contract: contracts/openapi/dev.yaml.
 */
@RestController
@Profile("local")
@RequestMapping(path = "/v1/dev/clock", produces = "application/json")
class ClockController {

    record Now(Instant now) {
    }

    private final AdjustableClock clock;

    ClockController(Clock clock) {
        this.clock = (AdjustableClock) clock;
    }

    @GetMapping
    Map<String, Object> view() {
        return Map.of("now", clock.instant().toString(), "skewSeconds", clock.skew().toSeconds());
    }

    @PutMapping(consumes = "application/json")
    Map<String, Object> set(@RequestBody Now body) {
        clock.set(body.now());
        return view();
    }

    @DeleteMapping
    Map<String, Object> reset() {
        clock.reset();
        return view();
    }
}
