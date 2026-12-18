package app.mikraal.plataforma.id;

import com.fasterxml.uuid.Generators;
import com.fasterxml.uuid.impl.TimeBasedEpochGenerator;
import java.util.UUID;

/** Identificadores UUIDv7. El cliente también puede generarlos: los POST son idempotentes por ese id. */
public final class Ids {

    private static final TimeBasedEpochGenerator GENERADOR = Generators.timeBasedEpochGenerator();

    private Ids() {
    }

    public static UUID nuevo() {
        return GENERADOR.generate();
    }

    public static boolean esV7(UUID id) {
        return id != null && id.version() == 7 && id.variant() == 2;
    }
}
