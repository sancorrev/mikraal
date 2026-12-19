package app.mikraal.app.seguridad;

import java.util.List;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/**
 * Si la sesión entró con segundo paso, según la reclamación estándar {@code amr} (RFC 8176) del token. Los
 * valores que cuentan se configuran ({@code mikraal.seguridad.segundo-paso.amr}): no depende del proveedor.
 */
@Component
public class SegundoPaso {

    private final Set<String> valores;

    SegundoPaso(@Value("${mikraal.seguridad.segundo-paso.amr:otp,mfa,hwk}") List<String> valores) {
        this.valores = Set.copyOf(valores);
    }

    public boolean activo(Jwt jwt) {
        List<String> amr = jwt == null ? null : jwt.getClaimAsStringList("amr");
        return amr != null && amr.stream().anyMatch(valores::contains);
    }
}
