package app.mikraal.acceso.interno;

import app.mikraal.acceso.api.Sesiones;
import app.mikraal.acceso.api.SinVinculoEnElGrupo;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.Optional;
import java.util.UUID;

/**
 * Sesiones en {@code acceso.sesion}. Se leen sin grupo, con la cuenta fijada: la política por
 * {@code app.cuenta_id} solo deja ver las de esa cuenta.
 */
class SesionesJdbc implements Sesiones {

    private final ModuloBd bd;
    private final Clock reloj;

    SesionesJdbc(ModuloBd bd, Clock reloj) {
        this.bd = bd;
        this.reloj = reloj;
    }

    @Override
    public SesionResuelta resolver(String idpSujeto, String sid) {
        Optional<UUID> cuenta = bd.tx().sinGrupo(() -> bd.jdbc()
                .sql("select id from cuenta where idp_sujeto = ? and borrada_en is null")
                .param(idpSujeto).query(UUID.class).optional());
        if (cuenta.isEmpty() || sid == null || sid.isBlank()) {
            return new SesionResuelta(cuenta, Optional.empty());
        }
        record Estado(Optional<UUID> tenant, boolean cerrada) {
        }
        Estado estado = ContextoActual.con(Contexto.deCuenta(cuenta.get(), null), () -> bd.tx().sinGrupo(() -> {
            Timestamp ahora = Timestamp.from(reloj.instant());
            bd.jdbc().sql("""
                          insert into sesion (sid, cuenta_id, creada_en, cambiada_en) values (?, ?, ?, ?)
                          on conflict (sid) do nothing""")
                    .params(sid, cuenta.get(), ahora, ahora).update();
            return bd.jdbc().sql("select tenant_id, cerrada_en is not null from sesion where sid = ? and cuenta_id = ?")
                    .params(sid, cuenta.get())
                    .query((rs, n) -> new Estado(Optional.ofNullable(rs.getObject(1, UUID.class)), rs.getBoolean(2)))
                    .optional().orElse(new Estado(Optional.empty(), false));
        }));
        if (estado.cerrada()) {
            return new SesionResuelta(cuenta, Optional.empty(), true);
        }
        return new SesionResuelta(cuenta, estado.tenant());
    }

    @Override
    public void fijarGrupo(UUID cuentaId, String sid, UUID tenantId) {
        ContextoActual.con(Contexto.deCuenta(cuentaId, null), () -> bd.tx().sinGrupo(() -> {
            boolean vinculada = bd.jdbc().sql("""
                                              select exists (select 1 from cuenta_persona
                                              where cuenta_id = ? and tenant_id = ? and hasta is null)""")
                    .params(cuentaId, tenantId).query(Boolean.class).single();
            if (!vinculada) {
                throw new SinVinculoEnElGrupo();
            }
            int n = bd.jdbc().sql("update sesion set tenant_id = ?, cambiada_en = ? where sid = ? and cuenta_id = ? "
                                  + "and cerrada_en is null")
                    .params(tenantId, Timestamp.from(reloj.instant()), sid, cuentaId).update();
            if (n == 0) {
                throw new SinVinculoEnElGrupo();
            }
            return null;
        }));
    }
}
