package app.mikraal.plataforma.outbox;

import java.util.List;
import java.util.UUID;

/** Lista de grupos que el repartidor de eventos recorre de uno en uno. La implementa el módulo grupo. */
public interface FuenteDeGrupos {

    List<UUID> idsDeGrupos();
}
