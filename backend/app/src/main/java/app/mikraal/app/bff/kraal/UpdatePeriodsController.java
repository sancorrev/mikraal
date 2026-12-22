package app.mikraal.app.bff.kraal;

import app.mikraal.groups.api.UpdatePeriods;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 08. Update periods in the kraal web: open one, follow who answered and remind the rest. Kraal types of its
 * own. The rules and the permissions are in the groups module.
 */
@RestController("kraalUpdatePeriodsController")
class UpdatePeriodsController {

    record Section(UUID id, String name, String type) {
    }

    record Member(UUID id, String name, String surnames, Section section) {
    }

    record PersonName(UUID personId, String name, String surnames) {
    }

    record NewUpdatePeriod(UUID id, List<UUID> sectionIds, LocalDate deadline, String message) {
    }

    record KraalUpdatePeriod(UUID id, List<Section> sections, LocalDate deadline, String message, Instant openedAt,
                             PersonName openedBy, boolean open, Instant closedAt, int responded, int pending) {
    }

    record KraalUpdatePeriods(List<KraalUpdatePeriod> updatePeriods) {
    }

    record AnsweredBlocks(String data, String guardians, String documents, String health) {
    }

    record TrackedConfirmation(Member member, AnsweredBlocks blocks, Instant confirmedAt, PersonName confirmedBy,
                               String capacity) {
    }

    record PendingMember(Member member, Instant lastRemindedAt) {
    }

    record UpdateTracking(KraalUpdatePeriod updatePeriod, List<TrackedConfirmation> responded, List<PendingMember> pending,
                          int remindableFamilies) {
    }

    record UpdateReminder(List<UUID> memberIds) {
    }

    record UpdateReminderResult(int reminded, int alreadyRemindedToday) {
    }

    private final UpdatePeriods periods;

    UpdatePeriodsController(UpdatePeriods periods) {
        this.periods = periods;
    }

    @PostMapping(path = "/v1/kraal/update-periods", consumes = "application/json", produces = "application/json")
    KraalUpdatePeriod open(@RequestBody NewUpdatePeriod body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return view(periods.open(new UpdatePeriods.NewPeriod(body.id(), body.sectionIds(), body.deadline(), body.message())));
    }

    @GetMapping(path = "/v1/kraal/update-periods", produces = "application/json")
    KraalUpdatePeriods list() {
        return new KraalUpdatePeriods(periods.periods().stream().map(UpdatePeriodsController::view).toList());
    }

    @GetMapping(path = "/v1/kraal/update-periods/{id}/tracking", produces = "application/json")
    UpdateTracking tracking(@PathVariable UUID id) {
        UpdatePeriods.Tracking t = periods.tracking(id);
        return new UpdateTracking(view(t.period()),
                t.responded().stream().map(r -> {
                    UpdatePeriods.Confirmation c = r.confirmation();
                    UpdatePeriods.Blocks b = c.blocks();
                    return new TrackedConfirmation(member(r.member()),
                            new AnsweredBlocks(b.data(), b.guardians(), b.documents(), b.health()), c.confirmedAt(),
                            person(c.confirmedBy()), c.capacity());
                }).toList(),
                t.pending().stream().map(p -> new PendingMember(member(p.member()), p.lastRemindedAt())).toList(),
                t.remindableFamilies());
    }

    @PostMapping(path = "/v1/kraal/update-periods/{id}/remind", consumes = "application/json", produces = "application/json")
    UpdateReminderResult remind(@PathVariable UUID id, @RequestBody UpdateReminder body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        UpdatePeriods.ReminderResult r = periods.remind(id, body.memberIds());
        return new UpdateReminderResult(r.reminded(), r.alreadyRemindedToday());
    }

    @PostMapping(path = "/v1/kraal/update-periods/{id}/close", produces = "application/json")
    KraalUpdatePeriod close(@PathVariable UUID id) {
        return view(periods.close(id));
    }

    private static Member member(UpdatePeriods.Member m) {
        return new Member(m.id(), m.name(), m.surnames(),
                m.section() == null ? null : new Section(m.section().id(), m.section().name(), m.section().type()));
    }

    private static PersonName person(UpdatePeriods.Person p) {
        return p == null ? null : new PersonName(p.personId(), p.name(), p.surnames());
    }

    private static KraalUpdatePeriod view(UpdatePeriods.Period p) {
        return new KraalUpdatePeriod(p.id(), p.sections().stream().map(s -> new Section(s.id(), s.name(), s.type())).toList(),
                p.deadline(), p.message(), p.openedAt(), person(p.openedBy()), p.open(), p.closedAt(), p.responded(), p.pending());
    }
}
