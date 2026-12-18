package app.mikraal.acceso.interno;

import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Sesiones;
import app.mikraal.plataforma.bd.FabricaModuloBd;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.outbox.ErroresDeEventos;
import app.mikraal.plataforma.outbox.Outbox;
import app.mikraal.plataforma.outbox.RegistroDeEsquemas;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
class ConfiguracionAcceso {

    @Bean(destroyMethod = "close")
    ModuloBd accesoBd(FabricaModuloBd fabrica) {
        return fabrica.crearModulo("acceso");
    }

    @Bean
    Outbox accesoOutbox(@Qualifier("accesoBd") ModuloBd bd, RegistroDeEsquemas esquemas, ErroresDeEventos errores,
                        JsonMapper json, Clock reloj) {
        return new Outbox(bd, esquemas, errores, json, reloj);
    }

    @Bean
    OpenFgaCliente openFgaCliente(Environment env, JsonMapper json) {
        OpenFgaCliente c = new OpenFgaCliente(env.getRequiredProperty("mikraal.permisos.openfga.url"),
                env.getProperty("mikraal.permisos.openfga.almacen", "mikraal"), json);
        c.preparar();
        return c;
    }

    @Bean
    Permisos permisos(OpenFgaCliente fga) {
        return new PermisosOpenFga(fga);
    }

    @Bean
    Sesiones sesiones(@Qualifier("accesoBd") ModuloBd bd, Clock reloj) {
        return new SesionesJdbc(bd, reloj);
    }
}
