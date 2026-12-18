package app.mikraal.plataforma.reloj;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Reloj que se puede adelantar. Solo se crea en el perfil local, para los recorridos de Bruno que dependen de
 * la fecha (cumplir 18, caducar, vencer). En producción se usa el reloj del sistema.
 */
public final class RelojAjustable extends Clock {

    private final Clock base;
    private final AtomicReference<Duration> desfase = new AtomicReference<>(Duration.ZERO);

    public RelojAjustable(Clock base) {
        this.base = base;
    }

    public void fijar(Instant ahora) {
        desfase.set(Duration.between(base.instant(), ahora));
    }

    public void restablecer() {
        desfase.set(Duration.ZERO);
    }

    public Duration desfase() {
        return desfase.get();
    }

    @Override
    public ZoneId getZone() {
        return ZoneOffset.UTC;
    }

    @Override
    public Clock withZone(ZoneId zone) {
        throw new UnsupportedOperationException("Las fechas se guardan en UTC");
    }

    @Override
    public Instant instant() {
        return base.instant().plus(desfase.get());
    }
}
