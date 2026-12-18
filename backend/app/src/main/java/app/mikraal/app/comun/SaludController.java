package app.mikraal.app.comun;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** {@code GET /salud}: el backend responde. Sin sesión. Operación común a las dos API (contratos/openapi/comun.yaml). */
@RestController
class SaludController {

    @GetMapping(path = "/salud", produces = "application/json")
    Map<String, String> salud() {
        return Map.of("estado", "ok");
    }
}
