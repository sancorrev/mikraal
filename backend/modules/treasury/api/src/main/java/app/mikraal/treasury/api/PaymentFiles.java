package app.mikraal.treasury.api;

import java.util.Optional;

/** Package 13. Opens a proof with the link given by the operations that end in {@code /link}. */
public interface PaymentFiles {

    /** Empty if the link is not of a proof; {@code link-expired} if whoever asked for it can no longer see it. */
    Optional<Payments.File> open(String token);
}
