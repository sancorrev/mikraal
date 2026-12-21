package app.mikraal.app.security;

import app.mikraal.access.api.Sessions;
import app.mikraal.app.errors.Problems;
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
 * The backend is a standard OpenID Connect resource server (D4): it validates the provider's token (Keycloak
 * locally) by issuer, audience and signature. It does not know which provider it is.
 */
@Configuration(proxyBeanMethods = false)
public class SecurityConfiguration {

    @Bean
    SecurityFilterChain chain(HttpSecurity http, Sessions sessions, SecondFactor secondFactor, JsonMapper json,
                               org.springframework.core.env.Environment env) throws Exception {
        // Development routes (clock) only exist and are only open in the local profile.
        boolean local = env.acceptsProfiles(org.springframework.core.env.Profiles.of("local"));
        http.csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/health", "/error", "/v1/terms/current", "/v1/files/content").permitAll()
                        .requestMatchers("/v1/dev/**").access((auth, ctx) ->
                                new org.springframework.security.authorization.AuthorizationDecision(local))
                        .anyRequest().authenticated())
                .oauth2ResourceServer(or -> or.jwt(j -> { })
                        .authenticationEntryPoint((req, res, e) -> write(res, json, HttpStatus.UNAUTHORIZED))
                        .accessDeniedHandler((req, res, e) -> write(res, json, HttpStatus.FORBIDDEN)))
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((req, res, ex) -> write(res, json, HttpStatus.UNAUTHORIZED))
                        .accessDeniedHandler((req, res, ex) -> write(res, json, HttpStatus.FORBIDDEN)))
                .addFilterAfter(new ContextFilter(sessions, secondFactor, json), BearerTokenAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    JwtDecoder jwtDecoder(@Value("${mikraal.security.jwks}") String jwks,
                          @Value("${mikraal.security.issuer}") String issuer,
                          @Value("${mikraal.security.audience}") String audience) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwks).build();
        decoder.setJwtValidator(validator(issuer, audience));
        return decoder;
    }

    /** Issuer, expiry and audience. Public so that tests use the same validation. */
    public static OAuth2TokenValidator<Jwt> validator(String issuer, String audience) {
        return new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer),
                new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains(audience)));
    }

    private static void write(HttpServletResponse res, JsonMapper json, HttpStatus status) throws IOException {
        res.setStatus(status.value());
        res.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        res.getOutputStream().write(json.writeValueAsBytes(Problems.of(status, Problems.httpStatus(status.value()))));
    }
}
