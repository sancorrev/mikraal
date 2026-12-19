package app.mikraal.app.pruebas;

import app.mikraal.app.seguridad.ConfiguracionSeguridad;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.outbox.ConsumidorDeEventos;
import app.mikraal.plataforma.outbox.EventoRecibido;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Piezas solo de prueba: decodificador de tokens, consumidores por módulo y controladores de prueba. */
@TestConfiguration(proxyBeanMethods = false)
public class ConfiguracionDePrueba {

    @Bean
    @Primary
    JwtDecoder decodificadorDePrueba() throws Exception {
        NimbusJwtDecoder d = NimbusJwtDecoder.withPublicKey(Tokens.CLAVE.toRSAPublicKey()).build();
        d.setJwtValidator(ConfiguracionSeguridad.validador(Tokens.EMISOR, Tokens.AUDIENCIA));
        return d;
    }

    static ConsumidorDeEventos consumidor(String modulo, ModuloBd bd) {
        return new ConsumidorDeEventos() {
            public String nombre() {
                return modulo + ".prueba";
            }

            public Set<String> tipos() {
                return Set.of("acceso.prueba-hecha.v1", "grupo.prueba-hecha.v1", "tesoreria.prueba-hecha.v1",
                        "actividades.prueba-hecha.v1");
            }

            public ModuloBd modulo() {
                return bd;
            }

            public void procesar(EventoRecibido evento) {
            }
        };
    }

    @Bean
    ConsumidorDeEventos consumidorAcceso(@Qualifier("accesoBd") ModuloBd bd) {
        return consumidor("acceso", bd);
    }

    @Bean
    ConsumidorDeEventos consumidorGrupo(@Qualifier("grupoBd") ModuloBd bd) {
        return consumidor("grupo", bd);
    }

    @Bean
    ConsumidorDeEventos consumidorTesoreria(@Qualifier("tesoreriaBd") ModuloBd bd) {
        return consumidor("tesoreria", bd);
    }

    @Bean
    ConsumidorDeEventos consumidorActividades(@Qualifier("actividadesBd") ModuloBd bd) {
        return consumidor("actividades", bd);
    }

    /** Proveedor de identidad falso: anota a quién se le cierran las sesiones y puede fallar a propósito. */
    public static final class ProveedorFalso implements app.mikraal.acceso.api.ProveedorDeIdentidad {
        public final java.util.List<String> cerradas = new java.util.concurrent.CopyOnWriteArrayList<>();
        public volatile boolean fallar;

        @Override
        public void cerrarSesiones(String idpSujeto) {
            if (fallar) {
                throw new IllegalStateException("fallo provocado");
            }
            cerradas.add(idpSujeto);
        }
    }

    @Bean
    @org.springframework.context.annotation.Primary
    ProveedorFalso proveedorFalso() {
        return new ProveedorFalso();
    }

    /** Devuelve el contexto con el que se atiende la petición, y falla a propósito. Solo en pruebas. */
    @RestController
    static class ControladorDePrueba {

        @GetMapping("/v1/pruebas/contexto")
        Map<String, Object> contexto() {
            Map<String, Object> r = new HashMap<>();
            ContextoActual.get().ifPresent(c -> {
                c.cuenta().ifPresent(v -> r.put("cuentaId", v));
                c.tenant().ifPresent(v -> r.put("tenantId", v));
            });
            r.put("idioma", app.mikraal.plataforma.idioma.Idioma.actual().etiqueta());
            return r;
        }

        @GetMapping("/v1/pruebas/fallo")
        List<String> fallo() {
            throw new IllegalStateException("Mensaje interno con dato sensible: Lucía Herrero Campos");
        }
    }
}
