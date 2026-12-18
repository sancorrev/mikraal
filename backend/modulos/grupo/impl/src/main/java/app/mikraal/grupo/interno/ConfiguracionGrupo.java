package app.mikraal.grupo.interno;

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

@Configuration(proxyBeanMethods = false)
class ConfiguracionGrupo {

    @Bean(destroyMethod = "close")
    ModuloBd grupoBd(FabricaModuloBd fabrica) {
        return fabrica.crearModulo("grupo");
    }

    @Bean
    Outbox grupoOutbox(@Qualifier("grupoBd") ModuloBd bd, RegistroDeEsquemas esquemas, ErroresDeEventos errores,
                       JsonMapper json, Clock reloj) {
        return new Outbox(bd, esquemas, errores, json, reloj);
    }
}
