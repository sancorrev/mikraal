package app.mikraal.app.bff.kraal;

import app.mikraal.groups.api.Rounds;
import app.mikraal.groups.api.Withdrawals;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Package 10, third part. The secretary or the group coordination handles a member's withdrawal. */
@RestController
class WithdrawalsController {

    record Section(UUID id, String name, String type) {
    }

    record PersonName(UUID personId, String name, String surnames) {
    }

    record NewWithdrawal(UUID id, LocalDate lastDay) {
    }

    record MemberWithdrawal(UUID id, UUID memberId, LocalDate lastDay, boolean effective, Section section, Instant registeredAt,
                            PersonName registeredBy) {
    }

    private final Withdrawals withdrawals;

    WithdrawalsController(Withdrawals withdrawals) {
        this.withdrawals = withdrawals;
    }

    @PostMapping(path = "/v1/kraal/members/{id}/withdrawal", consumes = "application/json", produces = "application/json")
    MemberWithdrawal withdraw(@PathVariable UUID id, @RequestBody NewWithdrawal body) {
        Withdrawals.Withdrawal w = withdrawals.withdraw(id,
                body == null ? null : new Withdrawals.NewWithdrawal(body.id(), body.lastDay()));
        Rounds.Person by = w.registeredBy();
        return new MemberWithdrawal(w.id(), w.memberId(), w.lastDay(), w.effective(),
                new Section(w.section().id(), w.section().name(), w.section().type()), w.registeredAt(),
                by == null ? null : new PersonName(by.personId(), by.name(), by.surnames()));
    }
}
