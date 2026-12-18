package app.mikraal.app.idioma;

import app.mikraal.plataforma.idioma.Idioma;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Locale;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.DispatcherServlet;
import org.springframework.web.servlet.LocaleResolver;

/**
 * El idioma de cada petición sale de Accept-Language y siempre es uno de los cuatro de mikraal (ver
 * {@link Idioma}). Se lee con {@link Idioma#actual()}. No se guarda nada: el idioma preferido de la persona,
 * para lo que se envía fuera de una petición, llega con sus datos en el paquete 02.
 */
@Configuration(proxyBeanMethods = false)
public class ConfiguracionIdioma {

    @Bean(name = DispatcherServlet.LOCALE_RESOLVER_BEAN_NAME)
    LocaleResolver localeResolver() {
        return new LocaleResolver() {
            @Override
            public Locale resolveLocale(HttpServletRequest peticion) {
                return Idioma.deAcceptLanguage(peticion.getHeader("Accept-Language")).locale();
            }

            @Override
            public void setLocale(HttpServletRequest peticion, HttpServletResponse respuesta, Locale locale) {
                throw new UnsupportedOperationException("El idioma sale de Accept-Language");
            }
        };
    }
}
