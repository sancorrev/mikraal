package app.mikraal.app.bff.familia;

import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
class ConfiguracionBffFamilia {

    /** Antes que la cadena de Spring Security (orden -100). */
    static final int ORDEN = -200;

    @Bean
    FilterRegistrationBean<FiltroDeVersion> filtroDeVersion(
            @Value("${mikraal.app.version-minima.android}") String android,
            @Value("${mikraal.app.version-minima.ios}") String ios,
            JsonMapper json) {
        FiltroDeVersion filtro = new FiltroDeVersion(
                Map.of("android", FiltroDeVersion.Version.de(android), "ios", FiltroDeVersion.Version.de(ios)), json);
        FilterRegistrationBean<FiltroDeVersion> r = new FilterRegistrationBean<>(filtro);
        r.setOrder(ORDEN);
        r.addUrlPatterns("/v1/familia", "/v1/familia/*");
        return r;
    }
}
