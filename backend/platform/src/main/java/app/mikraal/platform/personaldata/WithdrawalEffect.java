package app.mikraal.platform.personaldata;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Package 14. What a module would close if a member left the group that day, to tell whoever is going to handle it. Only
 * how many: whoever asks has already been checked, and may not be allowed to see what they are.
 */
public interface WithdrawalEffect {

    String PAYMENTS = "payments";
    String SIGNUPS = "signups";

    String key();

    int count(UUID memberId, LocalDate lastDay);
}
