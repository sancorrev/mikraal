package app.mikraal.app.semilla;

import app.mikraal.plataforma.semilla.Sembrador;
import app.mikraal.plataforma.semilla.Semilla;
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
 * {@code make semilla}: arranca el backend en perfil local con {@code mikraal.semilla.activa=true}, carga los
 * datos sintéticos de cada módulo en orden y, si {@code mikraal.semilla.salir=true}, termina.
 */
@Component
@Profile("local")
@ConditionalOnProperty(name = "mikraal.semilla.activa", havingValue = "true")
class EjecutorDeSemilla implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(EjecutorDeSemilla.class);

    private final List<Sembrador> sembradores;
    private final ConfigurableApplicationContext contexto;
    private final boolean salir;

    EjecutorDeSemilla(List<Sembrador> sembradores, ConfigurableApplicationContext contexto,
                      @org.springframework.beans.factory.annotation.Value("${mikraal.semilla.salir:false}") boolean salir) {
        this.sembradores = sembradores.stream().sorted(Comparator.comparingInt(Sembrador::orden)).toList();
        this.contexto = contexto;
        this.salir = salir;
    }

    @Override
    public void run(ApplicationArguments args) {
        Semilla semilla = Semilla.desdeClasspath();
        for (Sembrador s : sembradores) {
            LOG.info("Semilla: {}", s.getClass().getSimpleName());
            s.sembrar(semilla);
        }
        LOG.info("Semilla cargada");
        if (salir) {
            System.exit(org.springframework.boot.SpringApplication.exit(contexto, () -> 0));
        }
    }
}
