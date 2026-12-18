package app.mikraal.plataforma.outbox;

/** Se ha intentado publicar un evento sin grupo. Se registra en eventos_error y se deshace la transacción. */
public class EventoSinGrupo extends IllegalStateException {

    public EventoSinGrupo(String tipo) {
        super("Evento sin grupo: " + tipo);
    }
}
