package app.mikraal.app.bff.kraal;

import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Renewals;
import app.mikraal.groups.api.Rounds;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 10. The next round in the kraal web: plan it, review the section each member goes to (with "stays this
 * year"), see how many families it touches and which sections would be over their cap, and open the renewal. Kraal
 * types of its own. The rules and the permissions are in the groups module.
 */
@RestController
class RoundsController {

    record Section(UUID id, String name, String type) {
    }

    record PersonName(UUID personId, String name, String surnames) {
    }

    record SectionCapacity(UUID sectionId, Integer capacity) {
    }

    record NewRound(UUID id, String name, LocalDate validFrom, LocalDate validTo, LocalDate renewalDeadline,
                    List<SectionCapacity> sections) {
    }

    record RoundChange(Long version, String name, LocalDate validFrom, LocalDate validTo, LocalDate renewalDeadline,
                       List<SectionCapacity> sections) {
    }

    record RoundStay(Boolean stays) {
    }

    record RenewalOpening(Long version, Boolean acceptOverCapacity) {
    }

    record RoundCapacity(Section section, Integer capacity) {
    }

    record PreviewSection(Section section, Integer capacity, int expected, int staying, boolean overCapacity) {
    }

    record PreviewMember(UUID id, String name, String surnames, int roundAge, Section from, Section to, boolean stays,
                         String outcome) {
    }

    record RenewalPreview(List<PreviewSection> sections, List<PreviewMember> members, int renewingMembers, int families,
                          int toResolve, boolean overCapacity) {
    }

    record KraalRound(UUID id, long version, String name, LocalDate validFrom, LocalDate validTo, String status, LocalDate renewalDeadline,
                      Instant renewalOpenedAt, PersonName renewalOpenedBy, List<RoundCapacity> capacities,
                      RenewalPreview preview) {
    }

    record KraalRounds(List<KraalRound> rounds) {
    }

    record RenewalCounts(int renewed, int inProgress, int notStarted, int notContinuing, int withdrawn) {
    }

    record TrackedMember(UUID id, String name, String surnames, Section from, String status, Instant updatedAt,
                         Instant completedAt, Instant decidedAt, LocalDate lastDay, Instant lastRemindedAt) {
    }

    record TrackedSection(Section section, RenewalCounts counts, List<TrackedMember> members) {
    }

    record RenewalTracking(UUID roundId, String roundName, LocalDate renewalDeadline, Instant renewalOpenedAt,
                           boolean fullView, RenewalCounts totals, Integer remindableAccounts, List<TrackedSection> sections) {
    }

    record RenewalDeadline(LocalDate renewalDeadline) {
    }

    record RenewalReminder(List<UUID> memberIds) {
    }

    record RenewalReminderResult(int reminded, int alreadyRemindedToday) {
    }

    private final Rounds rounds;
    private final Renewals renewals;

    RoundsController(Rounds rounds, Renewals renewals) {
        this.rounds = rounds;
        this.renewals = renewals;
    }

    /** Package 10, second part: how the renewal is going, by section of the new round. */
    @GetMapping(path = "/v1/kraal/rounds/{id}/tracking", produces = "application/json")
    RenewalTracking tracking(@PathVariable UUID id, @RequestParam(required = false) String status) {
        Renewals.Tracking t = renewals.tracking(id, status);
        return new RenewalTracking(t.roundId(), t.roundName(), t.renewalDeadline(), t.renewalOpenedAt(), t.fullView(),
                counts(t.totals()), t.remindableAccounts(), t.sections().stream().map(s -> new TrackedSection(section(s.section()), counts(s.counts()),
                        s.members().stream().map(m -> new TrackedMember(m.id(), m.name(), m.surnames(), section(m.from()),
                                m.status(), m.updatedAt(), m.completedAt(), m.decidedAt(), m.lastDay(), m.lastRemindedAt())).toList())).toList());
    }

    private static RenewalCounts counts(Renewals.Counts c) {
        return new RenewalCounts(c.renewed(), c.inProgress(), c.notStarted(), c.notContinuing(), c.withdrawn());
    }

    /** Package 10, third part. */
    @PostMapping(path = "/v1/kraal/rounds/{id}/remind", consumes = "application/json", produces = "application/json")
    RenewalReminderResult remind(@PathVariable UUID id, @RequestBody RenewalReminder body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        Renewals.ReminderResult r = renewals.remind(id, body.memberIds());
        return new RenewalReminderResult(r.reminded(), r.alreadyRemindedToday());
    }

    /** Package 10, third part: the only thing that changes with the renewal open. */
    @PutMapping(path = "/v1/kraal/rounds/{id}/renewal-deadline", consumes = "application/json", produces = "application/json")
    KraalRound extendRenewal(@PathVariable UUID id, @RequestBody RenewalDeadline body) {
        return view(rounds.extendRenewal(id, body == null ? null : body.renewalDeadline()));
    }

    @GetMapping(path = "/v1/kraal/rounds", produces = "application/json")
    KraalRounds list() {
        return new KraalRounds(rounds.rounds().stream().map(RoundsController::view).toList());
    }

    @PostMapping(path = "/v1/kraal/rounds", consumes = "application/json", produces = "application/json")
    KraalRound create(@RequestBody NewRound body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return view(rounds.create(new Rounds.NewRound(body.id(), body.name(), body.validFrom(), body.validTo(),
                body.renewalDeadline(), capacities(body.sections()))));
    }

    @GetMapping(path = "/v1/kraal/rounds/{id}", produces = "application/json")
    KraalRound view(@PathVariable UUID id) {
        return view(rounds.round(id));
    }

    @PutMapping(path = "/v1/kraal/rounds/{id}", consumes = "application/json", produces = "application/json")
    KraalRound change(@PathVariable UUID id, @RequestBody RoundChange body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return view(rounds.change(id, new Rounds.RoundChange(body.version(), body.name(), body.validFrom(), body.validTo(),
                body.renewalDeadline(), capacities(body.sections()))));
    }

    @PutMapping(path = "/v1/kraal/rounds/{id}/members/{memberId}/stay", consumes = "application/json",
            produces = "application/json")
    KraalRound stay(@PathVariable UUID id, @PathVariable UUID memberId, @RequestBody RoundStay body) {
        if (body == null || body.stays() == null) {
            throw new BusinessError("invalid-request", 400, java.util.Map.of("fields", List.of("stays")));
        }
        return view(rounds.stay(id, memberId, body.stays()));
    }

    @PostMapping(path = "/v1/kraal/rounds/{id}/open-renewal", consumes = "application/json", produces = "application/json")
    KraalRound openRenewal(@PathVariable UUID id, @RequestBody RenewalOpening body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return view(rounds.openRenewal(id, body.version(), Boolean.TRUE.equals(body.acceptOverCapacity())));
    }

    @PostMapping(path = "/v1/kraal/rounds/{id}/cancel", produces = "application/json")
    KraalRound cancel(@PathVariable UUID id) {
        return view(rounds.cancel(id));
    }

    private static List<Rounds.SectionCapacity> capacities(List<SectionCapacity> sections) {
        return sections == null ? null : sections.stream()
                .map(s -> s == null ? null : new Rounds.SectionCapacity(s.sectionId(), s.capacity())).toList();
    }

    private static Section section(Families.Section s) {
        return s == null ? null : new Section(s.id(), s.name(), s.type());
    }

    private static KraalRound view(Rounds.Round r) {
        Rounds.Preview p = r.preview();
        RenewalPreview preview = p == null ? null : new RenewalPreview(
                p.sections().stream().map(s -> new PreviewSection(section(s.section()), s.capacity(), s.expected(), s.staying(),
                        s.overCapacity())).toList(),
                p.members().stream().map(m -> new PreviewMember(m.id(), m.name(), m.surnames(), m.roundAge(), section(m.from()),
                        section(m.to()), m.stays(), m.outcome())).toList(),
                p.renewingMembers(), p.families(), p.toResolve(), p.overCapacity());
        Rounds.Person by = r.renewalOpenedBy();
        return new KraalRound(r.id(), r.version(), r.name(), r.validFrom(), r.validTo(), r.status(), r.renewalDeadline(),
                r.renewalOpenedAt(), by == null ? null : new PersonName(by.personId(), by.name(), by.surnames()),
                r.capacities().stream().map(c -> new RoundCapacity(section(c.section()), c.capacity())).toList(), preview);
    }
}
