package app.mikraal.plataforma.config;

import app.mikraal.plataforma.archivos.AlmacenDeArchivos;
import app.mikraal.plataforma.archivos.AlmacenS3;
import app.mikraal.plataforma.auditoria.Auditoria;
import app.mikraal.plataforma.bd.FabricaModuloBd;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.bd.PropiedadesBd;
import app.mikraal.plataforma.cifrado.AlmacenDeClaves;
import app.mikraal.plataforma.cifrado.AlmacenDeClavesLocal;
import app.mikraal.plataforma.cifrado.CifradoDeCampos;
import app.mikraal.plataforma.correo.CanalCorreo;
import app.mikraal.plataforma.correo.CanalCorreoSmtp;
import app.mikraal.plataforma.outbox.ConsumidorDeEventos;
import app.mikraal.plataforma.outbox.ErroresDeEventos;
import app.mikraal.plataforma.outbox.FuenteDeGrupos;
import app.mikraal.plataforma.outbox.Outbox;
import app.mikraal.plataforma.outbox.RegistroDeEsquemas;
import app.mikraal.plataforma.outbox.Repartidor;
import java.time.Clock;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import tools.jackson.databind.json.JsonMapper;

/**
 * Piezas de plataforma. Los adaptadores de terceros se eligen por configuración; los de desarrollo solo se
 * activan con su propiedad, que solo existe en el perfil local.
 */
@Configuration(proxyBeanMethods = false)
public class ConfiguracionPlataforma {

    static final String[] MODULOS = {"plataforma", "acceso", "grupo", "tesoreria", "actividades"};

    @Bean
    FabricaModuloBd fabricaModuloBd(Environment env) {
        String url = env.getRequiredProperty("mikraal.bd.url");
        int pool = env.getProperty("mikraal.bd.pool", Integer.class, 5);
        Map<String, PropiedadesBd.Credenciales> cred = new HashMap<>();
        for (String m : MODULOS) {
            String p = "mikraal.bd." + m + ".";
            cred.put(m, new PropiedadesBd.Credenciales(
                    env.getRequiredProperty(p + "usuario"), env.getRequiredProperty(p + "clave"),
                    env.getRequiredProperty(p + "dueno-usuario"), env.getRequiredProperty(p + "dueno-clave")));
        }
        return new FabricaModuloBd(new PropiedadesBd(url, pool, cred));
    }

    @Bean(destroyMethod = "close")
    ModuloBd plataformaBd(FabricaModuloBd fabrica) {
        return fabrica.crear("plataforma", false);
    }

    @Bean
    AlmacenDeClaves almacenDeClaves(Environment env) {
        String local = env.getProperty("mikraal.cifrado.clave-maestra-local");
        boolean desarrollo = env.acceptsProfiles(org.springframework.core.env.Profiles.of("local | test"));
        if (local == null || local.isBlank() || !desarrollo) {
            throw new IllegalStateException(
                    "No hay AlmacenDeClaves: el adaptador de KMS está pendiente y la clave local solo existe en el perfil local");
        }
        return new AlmacenDeClavesLocal(local);
    }

    @Bean
    CifradoDeCampos cifradoDeCampos(@Qualifier("plataformaBd") ModuloBd bd, AlmacenDeClaves almacen, Clock reloj) {
        return new CifradoDeCampos(bd, almacen, reloj);
    }

    @Bean
    Auditoria auditoria(@Qualifier("plataformaBd") ModuloBd bd, Clock reloj) {
        return new Auditoria(bd, reloj);
    }

    @Bean
    ErroresDeEventos erroresDeEventos(@Qualifier("plataformaBd") ModuloBd bd, Clock reloj) {
        return new ErroresDeEventos(bd, reloj);
    }

    @Bean
    RegistroDeEsquemas registroDeEsquemas() {
        return new RegistroDeEsquemas();
    }

    @Bean(destroyMethod = "close")
    Repartidor repartidor(List<Outbox> outboxes, List<ConsumidorDeEventos> consumidores,
                          List<app.mikraal.plataforma.outbox.ConsumidorDeEventosDeCuenta> consumidoresDeCuenta,
                          FuenteDeGrupos grupos, ErroresDeEventos errores, JsonMapper json, Clock reloj, Environment env) {
        Repartidor r = new Repartidor(outboxes, consumidores, consumidoresDeCuenta, grupos, errores, json, reloj,
                env.getProperty("mikraal.eventos.max-intentos", Integer.class, 10));
        if (env.getProperty("mikraal.eventos.repartidor-activo", Boolean.class, true)) {
            r.arrancar(Duration.ofMillis(env.getProperty("mikraal.eventos.intervalo-ms", Long.class, 500L)));
        }
        return r;
    }

    @Bean(destroyMethod = "close")
    AlmacenDeArchivos almacenDeArchivos(Environment env) {
        String p = "mikraal.archivos.";
        return new AlmacenS3(new AlmacenS3.Config(
                env.getRequiredProperty(p + "endpoint"),
                env.getProperty(p + "endpoint-publico", env.getRequiredProperty(p + "endpoint")),
                env.getProperty(p + "region", "eu-south-2"),
                env.getRequiredProperty(p + "cubo"),
                env.getRequiredProperty(p + "acceso"),
                env.getRequiredProperty(p + "secreto"),
                env.getProperty(p + "crear-cubo", Boolean.class, false)));
    }

    @Bean
    CanalCorreo canalCorreo(Environment env) {
        return new CanalCorreoSmtp(env.getRequiredProperty("mikraal.correo.smtp.host"),
                env.getProperty("mikraal.correo.smtp.puerto", Integer.class, 25),
                env.getRequiredProperty("mikraal.correo.remitente"));
    }

    /** Ayuda para que cada módulo cree su outbox con las mismas piezas. */
    public static Outbox outbox(ModuloBd bd, RegistroDeEsquemas esquemas, ErroresDeEventos errores, JsonMapper json,
                                Clock reloj) {
        return new Outbox(bd, esquemas, errores, json, reloj);
    }

    @Bean
    app.mikraal.plataforma.idioma.CatalogoDeTextos catalogoDeTextos() {
        return new app.mikraal.plataforma.idioma.CatalogoDeTextos();
    }
}
