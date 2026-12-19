package app.mikraal.app.bff.family;

import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
class FamilyBffConfiguration {

    /** Before the Spring Security chain (order -100). */
    static final int ORDER = -200;

    @Bean
    FilterRegistrationBean<VersionFilter> versionFilter(
            @Value("${mikraal.app.min-version.android}") String android,
            @Value("${mikraal.app.min-version.ios}") String ios,
            JsonMapper json) {
        VersionFilter filter = new VersionFilter(
                Map.of("android", VersionFilter.Version.of(android), "ios", VersionFilter.Version.of(ios)), json);
        FilterRegistrationBean<VersionFilter> r = new FilterRegistrationBean<>(filter);
        r.setOrder(ORDER);
        r.addUrlPatterns("/*");
        return r;
    }
}
