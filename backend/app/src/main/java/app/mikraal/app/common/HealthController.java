package app.mikraal.app.common;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** {@code GET /health}: the backend responds. No session. Operation common to both APIs (contracts/openapi/common.yaml). */
@RestController
class HealthController {

    @GetMapping(path = "/health", produces = "application/json")
    Map<String, String> health() {
        return Map.of("status", "ok");
    }
}
