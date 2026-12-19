package app.mikraal.app.language;

import app.mikraal.platform.language.Language;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Locale;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.DispatcherServlet;
import org.springframework.web.servlet.LocaleResolver;

/**
 * The language of each request comes from Accept-Language and is always one of mikraal's four (see
 * {@link Language}). Read it with {@link Language#current()}. Nothing is stored: the person's preferred language,
 * for what is sent outside a request, comes with their data in package 02.
 */
@Configuration(proxyBeanMethods = false)
public class LanguageConfiguration {

    @Bean(name = DispatcherServlet.LOCALE_RESOLVER_BEAN_NAME)
    LocaleResolver localeResolver() {
        return new LocaleResolver() {
            @Override
            public Locale resolveLocale(HttpServletRequest request) {
                return Language.fromAcceptLanguage(request.getHeader("Accept-Language")).locale();
            }

            @Override
            public void setLocale(HttpServletRequest request, HttpServletResponse response, Locale locale) {
                throw new UnsupportedOperationException("The language comes from Accept-Language");
            }
        };
    }
}
