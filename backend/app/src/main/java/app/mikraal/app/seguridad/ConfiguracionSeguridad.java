package app.mikraal.app.seguridad;

import app.mikraal.acceso.api.Sesiones;
import app.mikraal.app.errores.Problemas;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import tools.jackson.databind.json.JsonMapper;

/**
 * El backend es un servidor de recursos OpenID Connect estándar (D4): valida el token del proveedor (Keycloak
 * en local) por su emisor, su audiencia y su firma. No sabe qué proveedor es.
 */
@Configuration(proxyBeanMethods = false)
public class ConfiguracionSeguridad {

    @Bean
    SecurityFilterChain cadena(HttpSecurity http, Sesiones sesiones, SegundoPaso segundoPaso, JsonMapper json,
                               org.springframework.core.env.Environment env) throws Exception {
        // Las rutas de desarrollo (reloj) solo existen y solo se abren en el perfil local.
        boolean local = env.acceptsProfiles(org.springframework.core.env.Profiles.of("local"));
        http.csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/salud", "/error", "/v1/condiciones/vigentes").permitAll()
                        .requestMatchers("/v1/dev/**").access((auth, ctx) ->
                                new org.springframework.security.authorization.AuthorizationDecision(local))
                        .anyRequest().authenticated())
                .oauth2ResourceServer(o -> o.jwt(j -> { })
                        .authenticationEntryPoint((req, res, e) -> escribir(res, json, HttpStatus.UNAUTHORIZED))
                        .accessDeniedHandler((req, res, e) -> escribir(res, json, HttpStatus.FORBIDDEN)))
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((req, res, ex) -> escribir(res, json, HttpStatus.UNAUTHORIZED))
                        .accessDeniedHandler((req, res, ex) -> escribir(res, json, HttpStatus.FORBIDDEN)))
                .addFilterAfter(new FiltroDeContexto(sesiones, segundoPaso, json), BearerTokenAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    JwtDecoder jwtDecoder(@Value("${mikraal.seguridad.jwks}") String jwks,
                          @Value("${mikraal.seguridad.emisor}") String emisor,
                          @Value("${mikraal.seguridad.audiencia}") String audiencia) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwks).build();
        decoder.setJwtValidator(validador(emisor, audiencia));
        return decoder;
    }

    /** Emisor, caducidad y audiencia. Público para que las pruebas usen la misma validación. */
    public static OAuth2TokenValidator<Jwt> validador(String emisor, String audiencia) {
        return new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(emisor),
                new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains(audiencia)));
    }

    private static void escribir(HttpServletResponse res, JsonMapper json, HttpStatus estado) throws IOException {
        res.setStatus(estado.value());
        res.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        res.getOutputStream().write(json.writeValueAsBytes(Problemas.de(estado, Problemas.codigoDeEstado(estado.value()))));
    }
}
