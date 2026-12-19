package app.mikraal.app;

import app.mikraal.platform.clock.AdjustableClock;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/** System clock in UTC. Only the local profile can move it (Bruno journeys). */
@Configuration(proxyBeanMethods = false)
class ClockConfiguration {

    @Bean
    @Profile("local")
    Clock adjustableClock() {
        return new AdjustableClock(Clock.systemUTC());
    }

    @Bean
    @Profile("!local")
    Clock clock() {
        return Clock.systemUTC();
    }
}
