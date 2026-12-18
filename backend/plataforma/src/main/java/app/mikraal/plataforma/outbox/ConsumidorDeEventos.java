package app.mikraal.plataforma.outbox;

import app.mikraal.plataforma.bd.ModuloBd;
import java.util.Set;

/**
 * Consumidor de eventos dentro del proceso. El repartidor llama a {@link #procesar} dentro de una transacción
 * nueva del módulo del consumidor, con el grupo del evento fijado, y anota el evento como procesado en esa
 * misma transacción: si el evento llega dos veces, se actúa una sola.
 */
public interface ConsumidorDeEventos {

    /** Nombre estable. Cambiarlo hace que se vuelvan a procesar los eventos pendientes. */
    String nombre();

    Set<String> tipos();

    /** Módulo al que pertenece el consumidor: en su esquema se anota lo procesado. */
    ModuloBd modulo();

    void procesar(EventoRecibido evento);
}
