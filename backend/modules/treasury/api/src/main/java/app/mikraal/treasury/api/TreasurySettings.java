package app.mikraal.treasury.api;

import java.time.Instant;
import java.util.UUID;

/** Package 13. The group's bank account and what it takes off for siblings. Only for whoever handles the group's money. */
public interface TreasurySettings {

    record Account(UUID id, String holder, String iban, Instant since) {
    }

    /** Percentages for each one of the siblings. */
    record SiblingDiscount(int twoPercent, int threeOrMorePercent) {
    }

    /** @param account null while the group has none: then nobody can pay */
    record Settings(Account account, SiblingDiscount siblingDiscount) {
    }

    Settings view();

    /**
     * Replaces the account; the previous one is kept. Idempotent by its id. The person has to have signed in a few minutes
     * ago ({@code sign-in-again-required}), and the whole group coordination is told.
     */
    Settings changeAccount(UUID id, String holder, String iban);

    /** For what is asked from now on, and for the instalments still to come the next time somebody comes in. */
    Settings changeSiblingDiscount(int twoPercent, int threeOrMorePercent);
}
