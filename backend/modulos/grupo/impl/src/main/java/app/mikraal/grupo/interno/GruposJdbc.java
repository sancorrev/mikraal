package app.mikraal.grupo.interno;

import app.mikraal.acceso.api.Cuentas;
import app.mikraal.acceso.api.SinVinculoEnElGrupo;
import app.mikraal.grupo.api.Grupos;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.outbox.FuenteDeGrupos;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;

/** Lectura de la tabla sin grupo {@code grupo.grupo}. También es la fuente del repartidor de eventos. */
@Component
class GruposJdbc implements Grupos, FuenteDeGrupos {

    private final ModuloBd bd;
    private final Cuentas cuentas;
    private final Clock reloj;

    GruposJdbc(@Qualifier("grupoBd") ModuloBd bd, Cuentas cuentas, Clock reloj) {
        this.bd = bd;
        this.cuentas = cuentas;
        this.reloj = reloj;
    }

    @Override
    public ResumenDeVinculo resumenDeVinculo(UUID tenantId, UUID personaId) {
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinVinculoEnElGrupo::new);
        // El permiso lo decide acceso: el vínculo cuenta-persona es suyo.
        if (!cuentas.tengoVinculo(tenantId, personaId)) {
            throw new SinVinculoEnElGrupo();
        }
        Timestamp ahora = Timestamp.from(reloj.instant());
        return ContextoActual.con(Contexto.deCuenta(cuenta, tenantId), () -> bd.tx().enGrupoNueva(() -> {
            record Grupo(String nombre, String zona) {
            }
            Grupo g = bd.jdbc().sql("select nombre, zona_horaria from grupo where id = ?").param(tenantId)
                    .query((rs, n) -> new Grupo(rs.getString(1), rs.getString(2))).single();
            LocalDate hoy = LocalDate.ofInstant(reloj.instant(), ZoneId.of(g.zona()));
            boolean tutor = bd.jdbc().sql("""
                    select exists (select 1 from tutela where tutor_id = ? and desde <= ? and (hasta is null or hasta > ?))""")
                    .params(personaId, ahora, ahora).query(Boolean.class).single();
            boolean titular = bd.jdbc().sql("""
                    select exists (select 1 from pertenencia pe join persona p on p.tenant_id = pe.tenant_id and p.id = pe.persona_id
                                   where pe.persona_id = ? and pe.rol = 'educando' and pe.desde <= ? and (pe.hasta is null or pe.hasta > ?)
                                   and p.borrado_en is null and p.fecha_nacimiento <= ?)""")
                    .params(personaId, ahora, ahora, java.sql.Date.valueOf(hoy.minusYears(18))).query(Boolean.class).single();
            boolean cargo = bd.jdbc().sql("""
                    select exists (select 1 from cargo where persona_id = ? and desde <= ? and (hasta is null or hasta > ?))""")
                    .params(personaId, ahora, ahora).query(Boolean.class).single();
            return new ResumenDeVinculo(tenantId, g.nombre(), tutor || titular, cargo);
        }));
    }

    @Override
    public List<UUID> ids() {
        return bd.tx().sinGrupo(() -> bd.jdbc().sql("select id from grupo order by id").query(UUID.class).list());
    }

    @Override
    public List<UUID> idsDeGrupos() {
        return ids();
    }

    @Override
    public Optional<ZoneId> zonaHoraria(UUID grupoId) {
        return bd.tx().sinGrupo(() -> bd.jdbc().sql("select zona_horaria from grupo where id = ?").param(grupoId)
                .query(String.class).optional().map(ZoneId::of));
    }
}
