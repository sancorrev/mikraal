package app.mikraal.app.seed;

import app.mikraal.platform.seed.Seeder;
import app.mikraal.platform.seed.Seed;
import java.util.Comparator;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * {@code make seed}: starts the backend in the local profile with {@code mikraal.seed.enabled=true}, loads each
 * module's synthetic data in order and, if {@code mikraal.seed.exit=true}, exits.
 */
@Component
@Profile("local")
@ConditionalOnProperty(name = "mikraal.seed.enabled", havingValue = "true")
class SeedRunner implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(SeedRunner.class);

    private final List<Seeder> seeders;
    private final ConfigurableApplicationContext context;
    private final boolean exit;

    SeedRunner(List<Seeder> seeders, ConfigurableApplicationContext context,
                      @org.springframework.beans.factory.annotation.Value("${mikraal.seed.exit:false}") boolean exit) {
        this.seeders = seeders.stream().sorted(Comparator.comparingInt(Seeder::order)).toList();
        this.context = context;
        this.exit = exit;
    }

    @Override
    public void run(ApplicationArguments args) {
        Seed seed = Seed.fromClasspath();
        for (Seeder s : seeders) {
            LOG.info("Seed: {}", s.getClass().getSimpleName());
            s.seed(seed);
        }
        LOG.info("Seed loaded");
        if (exit) {
            System.exit(org.springframework.boot.SpringApplication.exit(context, () -> 0));
        }
    }
}
