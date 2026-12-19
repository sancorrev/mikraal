package app.mikraal.grupo.interno;

import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Paquete 04. La única excepción a «el grupo sale de la sesión»: quien pide plaza aún no pertenece al grupo. Aquí,
 * y solo aquí, se decide en qué grupo trabaja una cuenta que no es suya:
 * <ul>
 *   <li>para pedir plaza o avisar de que ya se está: el grupo de la ficha pública (buscable) o el de un enlace
 *   vigente, siempre verificado;</li>
 *   <li>para una solicitud ya creada: el grupo que guarda el índice {@code buzon_solicitudes} para esa cuenta.</li>
 * </ul>
 * Dentro, RLS deja ver solo ese grupo y las consultas filtran además por la cuenta. Lo prueba
 * {@code InscripcionNuevaTest}.
 */
class AccesoDelSolicitante {

    private final ModuloBd bd;

    AccesoDelSolicitante(ModuloBd bd) {
        this.bd = bd;
    }

    /** Grupo al que se puede pedir plaza: verificado y, o buscable, o con ese enlace vigente. 404 si no. */
    UUID grupoParaPedir(UUID grupoId, String codigoEnlace) {
        if (grupoId == null) {
            throw Lecturas.noEncontrado();
        }
        boolean ok = bd.tx().sinGrupo(() -> bd.jdbc().sql("""
                select count(*) from ficha_publica f
                where f.grupo_id = ? and f.verificado
                  and (f.buscable or exists (select 1 from enlace_grupo e
                       where e.grupo_id = f.grupo_id and e.codigo = ? and e.revocado_en is null))""")
                .params(grupoId, codigoEnlace == null ? "" : codigoEnlace).query(Integer.class).single() > 0);
        if (!ok) {
            throw Lecturas.noEncontrado();
        }
        return grupoId;
    }

    /** Grupo de una solicitud de esta cuenta. La de otra cuenta, o una que no existe, da 404. */
    UUID grupoDeSolicitud(UUID cuenta, UUID solicitudId) {
        return bd.tx().sinGrupo(() -> bd.jdbc().sql("select tenant_id from buzon_solicitudes where solicitud_id = ? and cuenta_id = ?")
                .params(solicitudId, cuenta).query(UUID.class).optional()).orElseThrow(Lecturas::noEncontrado);
    }

    /** Transacción nueva en ese grupo, con la cuenta como actor «solicitante». */
    <T> T enGrupo(UUID cuenta, UUID tenant, Supplier<T> accion) {
        return ContextoActual.con(Contexto.deCuenta(cuenta, tenant).enNombreDe("solicitante"), () -> bd.tx().enGrupoNueva(accion));
    }
}
