package app.mikraal.app.dev;

import app.mikraal.platform.push.LocalPushChannel;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** What would have arrived at a phone. Only in the local profile, with the local push adapter (package 11). */
@RestController
@Profile("local")
class PushesController {

    record Push(UUID id, String platform, String title, String body, Map<String, String> data) {
    }

    record Pushes(List<Push> pushes) {
    }

    private final LocalPushChannel local;

    PushesController(LocalPushChannel local) {
        this.local = local;
    }

    @GetMapping("/v1/dev/pushes")
    Pushes to(@RequestParam String token) {
        return new Pushes(local.to(token).stream().map(p -> new Push(p.id(), p.platform(), p.title(), p.body(), p.data())).toList());
    }
}
