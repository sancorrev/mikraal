package app.mikraal.app;

import app.mikraal.plataforma.reloj.RelojAjustable;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/** Reloj del sistema en UTC. Solo en el perfil local se puede mover (recorridos de Bruno). */
@Configuration(proxyBeanMethods = false)
class ConfiguracionReloj {

    @Bean
    @Profile("local")
    Clock relojAjustable() {
        return new RelojAjustable(Clock.systemUTC());
    }

    @Bean
    @Profile("!local")
    Clock reloj() {
        return Clock.systemUTC();
    }
}
