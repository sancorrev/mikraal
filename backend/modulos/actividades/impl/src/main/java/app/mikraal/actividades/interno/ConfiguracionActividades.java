package app.mikraal.actividades.interno;

import app.mikraal.plataforma.bd.FabricaModuloBd;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.outbox.ErroresDeEventos;
import app.mikraal.plataforma.outbox.Outbox;
import app.mikraal.plataforma.outbox.RegistroDeEsquemas;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

/** Módulo actividades. En el paquete 00 solo tiene su esquema, sus roles, su outbox y sus eventos procesados. */
@Configuration(proxyBeanMethods = false)
class ConfiguracionActividades {

    @Bean(destroyMethod = "close")
    ModuloBd actividadesBd(FabricaModuloBd fabrica) {
        return fabrica.crearModulo("actividades");
    }

    @Bean
    Outbox actividadesOutbox(@Qualifier("actividadesBd") ModuloBd bd, RegistroDeEsquemas esquemas, ErroresDeEventos errores,
                       JsonMapper json, Clock reloj) {
        return new Outbox(bd, esquemas, errores, json, reloj);
    }
}
