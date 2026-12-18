package app.mikraal.grupo.interno;

import app.mikraal.grupo.api.Grupos;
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

    GruposJdbc(@Qualifier("grupoBd") ModuloBd bd) {
        this.bd = bd;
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
