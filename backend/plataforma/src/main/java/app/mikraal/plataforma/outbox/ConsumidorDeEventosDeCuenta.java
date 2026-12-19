package app.mikraal.plataforma.outbox;

import app.mikraal.plataforma.bd.ModuloBd;
import java.util.Set;

/**
 * Consumidor de eventos de cuenta (sin grupo). El repartidor llama a {@link #procesar} en una transacción nueva
 * y sin grupo del módulo del consumidor, y anota el evento en {@code eventos_cuenta_procesados} en esa misma
 * transacción: si llega dos veces, se actúa una sola.
 */
public interface ConsumidorDeEventosDeCuenta {

    String nombre();

    Set<String> tipos();

    ModuloBd modulo();

    void procesar(EventoDeCuentaRecibido evento);
}
