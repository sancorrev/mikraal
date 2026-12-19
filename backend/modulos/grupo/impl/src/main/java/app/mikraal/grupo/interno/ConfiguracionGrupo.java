package app.mikraal.grupo.interno;

import app.mikraal.plataforma.bd.FabricaModuloBd;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.outbox.ErroresDeEventos;
import app.mikraal.plataforma.outbox.Outbox;
import app.mikraal.plataforma.outbox.RegistroDeEsquemas;
import app.mikraal.acceso.api.Cuentas;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.grupo.api.Censo;
import app.mikraal.grupo.api.Familias;
import app.mikraal.grupo.api.Invitaciones;
import app.mikraal.plataforma.correo.CanalCorreo;
import app.mikraal.plataforma.outbox.FuenteDeGrupos;
import app.mikraal.plataforma.outbox.Repartidor;
import java.time.Clock;
import java.time.Duration;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.env.Environment;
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

    // --- Paquete 03 ---

    @Bean
    Lecturas grupoLecturas(@Qualifier("grupoBd") ModuloBd bd, Clock reloj) {
        return new Lecturas(bd, reloj);
    }

    @Bean
    AplicarAhora grupoAplicarAhora(ObjectProvider<Repartidor> repartidor) {
        return new AplicarAhora(repartidor);
    }

    @Bean
    DerechosTutor grupoDerechosTutor(@Qualifier("grupoBd") ModuloBd bd, @Qualifier("grupoOutbox") Outbox outbox,
                                     Lecturas lecturas, Cuentas cuentas, Permisos permisos, AplicarAhora aplicar) {
        return new DerechosTutor(bd, outbox, lecturas, cuentas, permisos, aplicar);
    }

    @Bean
    Familias familias(@Qualifier("grupoBd") ModuloBd bd, Lecturas lecturas, Cuentas cuentas, Permisos permisos,
                      DerechosTutor derechos) {
        return new FamiliasJdbc(bd, lecturas, cuentas, permisos, derechos);
    }

    @Bean
    InvitacionesJdbc invitaciones(@Qualifier("grupoBd") ModuloBd bd, @Qualifier("grupoOutbox") Outbox outbox,
                                  Lecturas lecturas, Cuentas cuentas, Permisos permisos, CanalCorreo correo,
                                  AplicarAhora aplicar) {
        return new InvitacionesJdbc(bd, outbox, lecturas, cuentas, permisos, correo, aplicar);
    }

    @Bean
    Censo censo(@Qualifier("grupoBd") ModuloBd bd, @Qualifier("grupoOutbox") Outbox outbox, Lecturas lecturas,
                Cuentas cuentas, Permisos permisos, DerechosTutor derechos, InvitacionesJdbc invitaciones) {
        return new CensoJdbc(bd, outbox, lecturas, cuentas, permisos, derechos, invitaciones);
    }

    // --- Paquete 04 ---

    @Bean
    AccesoDelSolicitante grupoAccesoDelSolicitante(@Qualifier("grupoBd") ModuloBd bd) {
        return new AccesoDelSolicitante(bd);
    }

    @Bean
    Solicitudes grupoSolicitudes(@Qualifier("grupoBd") ModuloBd bd, JsonMapper json) {
        return new Solicitudes(bd, json);
    }

    @Bean
    FichasPublicas gruposPublicos(@Qualifier("grupoBd") ModuloBd bd, Lecturas lecturas, AccesoDelSolicitante acceso,
                                  JsonMapper json, Clock reloj) {
        return new FichasPublicas(bd, lecturas, acceso, new Limites(reloj), json);
    }

    @Bean
    app.mikraal.grupo.api.Inscripciones inscripciones(@Qualifier("grupoBd") ModuloBd bd, @Qualifier("grupoOutbox") Outbox outbox,
                                                      Lecturas lecturas, Solicitudes solicitudes, AccesoDelSolicitante acceso,
                                                      InvitacionesJdbc invitaciones) {
        return new InscripcionesJdbc(bd, outbox, lecturas, solicitudes, acceso, invitaciones);
    }

    @Bean
    app.mikraal.grupo.api.GestionDeInscripciones gestionDeInscripciones(@Qualifier("grupoBd") ModuloBd bd,
            @Qualifier("grupoOutbox") Outbox outbox, Lecturas lecturas, Solicitudes solicitudes, Cuentas cuentas,
            Permisos permisos, InvitacionesJdbc invitaciones, AplicarAhora aplicar) {
        return new GestionDeInscripcionesJdbc(bd, outbox, lecturas, solicitudes, cuentas, permisos, invitaciones, aplicar);
    }

    @Bean
    app.mikraal.grupo.api.AjustesDeInscripcion ajustesDeInscripcion(@Qualifier("grupoBd") ModuloBd bd, Lecturas lecturas,
                                                                    Permisos permisos, FichasPublicas fichas) {
        return new AjustesJdbc(bd, lecturas, permisos, fichas);
    }

    @Bean(destroyMethod = "close")
    MayoriasDeEdad mayoriasDeEdad(@Qualifier("grupoBd") ModuloBd bd, @Qualifier("grupoOutbox") Outbox outbox,
                                  Lecturas lecturas, FuenteDeGrupos grupos, Environment env) {
        MayoriasDeEdad m = new MayoriasDeEdad(bd, outbox, lecturas, grupos);
        long ms = env.getProperty("mikraal.grupo.mayorias.intervalo-ms", Long.class, Duration.ofHours(1).toMillis());
        if (ms > 0) {
            m.arrancar(Duration.ofMillis(ms));
        }
        return m;
    }
}
