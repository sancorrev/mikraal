package app.mikraal.plataforma;

import app.mikraal.plataforma.bd.FabricaModuloBd;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.bd.PropiedadesBd;
import app.mikraal.plataforma.outbox.ErroresDeEventos;
import app.mikraal.plataforma.outbox.Outbox;
import app.mikraal.plataforma.outbox.RegistroDeEsquemas;
import app.mikraal.plataforma.reloj.RelojAjustable;
import java.time.Clock;
import tools.jackson.databind.json.JsonMapper;

/**
 * Plataforma y dos esquemas de módulo (grupo y acceso) con solo las migraciones comunes, sobre una base de
 * datos real.
 */
final class EntornoPlataforma implements AutoCloseable {

    final String url;
    final PropiedadesBd propiedades;
    final ModuloBd plataforma;
    final ModuloBd grupo;
    final ModuloBd acceso;
    final RelojAjustable reloj = new RelojAjustable(Clock.systemUTC());
    final JsonMapper json = JsonMapper.builder().build();
    final RegistroDeEsquemas esquemas = new RegistroDeEsquemas();
    final ErroresDeEventos errores;
    final Outbox outboxGrupo;

    EntornoPlataforma(String url, int pool) {
        this.url = url;
        this.propiedades = PropiedadesBd.local(url, pool);
        FabricaModuloBd fabrica = new FabricaModuloBd(propiedades);
        this.plataforma = fabrica.crear("plataforma", false);
        this.grupo = fabrica.crearModulo("grupo");
        this.acceso = fabrica.crearModulo("acceso");
        this.errores = new ErroresDeEventos(plataforma, reloj);
        this.outboxGrupo = new Outbox(grupo, esquemas, errores, json, reloj);
    }

    @Override
    public void close() {
        plataforma.close();
        grupo.close();
        acceso.close();
    }
}
