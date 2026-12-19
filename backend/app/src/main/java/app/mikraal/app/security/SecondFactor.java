package app.mikraal.app.security;

import java.util.List;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/**
 * Whether the session signed in with a second factor, according to the token's standard {@code amr} claim (RFC 8176). The
 * values that count are configured ({@code mikraal.security.second-factor.amr}): it does not depend on the provider.
 */
@Component
public class SecondFactor {

    private final Set<String> values;

    SecondFactor(@Value("${mikraal.security.second-factor.amr:otp,mfa,hwk}") List<String> values) {
        this.values = Set.copyOf(values);
    }

    public boolean active(Jwt jwt) {
        List<String> amr = jwt == null ? null : jwt.getClaimAsStringList("amr");
        return amr != null && amr.stream().anyMatch(values::contains);
    }
}
