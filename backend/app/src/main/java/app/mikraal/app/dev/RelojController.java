package app.mikraal.app.dev;

import app.mikraal.plataforma.reloj.RelojAjustable;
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
 * Mover el reloj del backend. SOLO existe en el perfil local, para los recorridos de Bruno que dependen de la
 * fecha. Una prueba comprueba que fuera de ese perfil la ruta no existe. Contrato: contratos/openapi/dev.yaml.
 */
@RestController
@Profile("local")
@RequestMapping(path = "/v1/dev/reloj", produces = "application/json")
class RelojController {

    record Ahora(Instant ahora) {
    }

    private final RelojAjustable reloj;

    RelojController(Clock reloj) {
        this.reloj = (RelojAjustable) reloj;
    }

    @GetMapping
    Map<String, Object> ver() {
        return Map.of("ahora", reloj.instant().toString(), "desfaseSegundos", reloj.desfase().toSeconds());
    }

    @PutMapping(consumes = "application/json")
    Map<String, Object> fijar(@RequestBody Ahora cuerpo) {
        reloj.fijar(cuerpo.ahora());
        return ver();
    }

    @DeleteMapping
    Map<String, Object> restablecer() {
        reloj.restablecer();
        return ver();
    }
}
