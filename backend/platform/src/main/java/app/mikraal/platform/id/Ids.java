package app.mikraal.platform.id;

import com.fasterxml.uuid.Generators;
import com.fasterxml.uuid.impl.TimeBasedEpochGenerator;
import java.util.UUID;

/** UUIDv7 identifiers. The client can generate them too: POSTs are idempotent by that id. */
public final class Ids {

    private static final TimeBasedEpochGenerator GENERATOR = Generators.timeBasedEpochGenerator();

    private Ids() {
    }

    public static UUID newId() {
        return GENERATOR.generate();
    }

    public static boolean esV7(UUID id) {
        return id != null && id.version() == 7 && id.variant() == 2;
    }
}
