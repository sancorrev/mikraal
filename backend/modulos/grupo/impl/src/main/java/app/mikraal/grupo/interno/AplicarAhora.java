package app.mikraal.grupo.interno;

import app.mikraal.plataforma.errores.ErrorDeNegocio;
import app.mikraal.plataforma.outbox.Repartidor;
import java.util.function.BooleanSupplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;

/**
 * Paquete 03. Los permisos cambian mediante eventos, pero retirar un derecho no puede dejar una ventana abierta:
 * tras confirmar el cambio se reparten los eventos pendientes en este mismo hilo y se comprueba el resultado.
 * Si no se confirma a tiempo, 503 {@code permisos-no-disponibles}: el cambio ya está guardado y el evento se
 * seguirá entregando, pero quien lo pidió sabe que aún no se ha aplicado.
 */
class AplicarAhora {

    private static final Logger LOG = LoggerFactory.getLogger(AplicarAhora.class);
    private static final int INTENTOS = 20;

    private final ObjectProvider<Repartidor> repartidor;

    AplicarAhora(ObjectProvider<Repartidor> repartidor) {
        this.repartidor = repartidor;
    }

    void hasta(BooleanSupplier aplicado) {
        for (int i = 0; i < INTENTOS; i++) {
            repartidor.getObject().repartir();
            if (aplicado.getAsBoolean()) {
                return;
            }
            try {
                Thread.sleep(50L * (i + 1));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        LOG.error("ALERTA un cambio de permisos no se ha confirmado a tiempo");
        throw new ErrorDeNegocio("permisos-no-disponibles", 503);
    }

    void repartir() {
        repartidor.getObject().repartir();
    }
}
