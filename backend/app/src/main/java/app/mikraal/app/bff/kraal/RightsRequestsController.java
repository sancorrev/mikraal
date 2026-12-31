package app.mikraal.app.bff.kraal;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.RightsRequests;
import app.mikraal.groups.api.Rounds;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Package 14. What the families ask about their data, and what a withdrawal would mean before handling it. */
@RestController
class RightsRequestsController {

    record Section(UUID id, String name, String type) {
    }

    record PersonName(UUID personId, String name, String surnames) {
    }

    record RightsRequest(UUID id, String kind, String status, PersonName member, Section section, Instant submittedAt, PersonName submittedBy,
                         LocalDate answerBy, boolean overdue, Instant resolvedAt) {
    }

    record RightsRequestList(List<RightsRequest> requests, boolean hasMore) {
    }

    record RightsGuardian(PersonName person, String relationship, boolean asked) {
    }

    record RightsRequestStep(String status, Instant at, PersonName by) {
    }

    record RightsRequestDetail(RightsRequest request, boolean inGroup, LocalDate lastDay, String reason, List<RightsGuardian> guardians,
                               List<RightsRequestStep> history) {
    }

    record AcceptRightsRequest(LocalDate lastDay) {
    }

    record RejectRightsRequest(String reason) {
    }

    record Closes(int payments, int signups, int openRequests, int kraalAccess) {
    }

    record KeptData(String category, LocalDate until, String onErasure) {
    }

    record WithdrawalSummary(UUID memberId, Section section, LocalDate lastDay, LocalDate firstPossibleDay, LocalDate lastPossibleDay,
                             boolean alreadyWithdrawn, Closes closes, List<KeptData> keeps, boolean draft) {
    }

    private final RightsRequests rights;

    RightsRequestsController(RightsRequests rights) {
        this.rights = rights;
    }

    @GetMapping(path = "/v1/kraal/rights-requests", produces = "application/json")
    RightsRequestList list(@RequestParam(required = false) String status, @RequestParam(required = false) UUID before) {
        RightsRequests.Page p = rights.list(status, before);
        return new RightsRequestList(p.requests().stream().map(RightsRequestsController::view).toList(), p.hasMore());
    }

    @GetMapping(path = "/v1/kraal/rights-requests/{id}", produces = "application/json")
    RightsRequestDetail detail(@PathVariable UUID id) {
        return view(rights.detail(id));
    }

    @PostMapping(path = "/v1/kraal/rights-requests/{id}/accept", produces = "application/json")
    RightsRequestDetail accept(@PathVariable UUID id, @RequestBody(required = false) AcceptRightsRequest b) {
        return view(rights.accept(id, b == null ? null : b.lastDay()));
    }

    @PostMapping(path = "/v1/kraal/rights-requests/{id}/reject", consumes = "application/json", produces = "application/json")
    RightsRequestDetail reject(@PathVariable UUID id, @RequestBody RejectRightsRequest b) {
        return view(rights.reject(id, b.reason()));
    }

    @GetMapping(path = "/v1/kraal/members/{id}/withdrawal-summary", produces = "application/json")
    WithdrawalSummary summary(@PathVariable UUID id,
                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate lastDay) {
        RightsRequests.WithdrawalSummary s = rights.withdrawalSummary(id, lastDay);
        RightsRequests.Closes c = s.closes();
        return new WithdrawalSummary(s.memberId(), section(s.section()), s.lastDay(), s.firstPossibleDay(), s.lastPossibleDay(), s.alreadyWithdrawn(),
                new Closes(c.payments(), c.signups(), c.openRequests(), c.kraalAccess()),
                s.keeps().stream().map(k -> new KeptData(k.category().key(), k.until(), k.erase() ? "erase" : "keep")).toList(), s.draft());
    }

    private static RightsRequestDetail view(RightsRequests.Detail d) {
        return new RightsRequestDetail(view(d.request()), d.inGroup(), d.lastDay(), d.reason(),
                d.guardians().stream().map(g -> new RightsGuardian(person(g.person()), g.relationship(), g.asked())).toList(),
                d.history().stream().map(s -> new RightsRequestStep(s.status(), s.at(), person(s.by()))).toList());
    }

    private static RightsRequest view(RightsRequests.Request r) {
        return new RightsRequest(r.id(), r.kind(), r.status(), person(r.member()), section(r.section()), r.submittedAt(), person(r.submittedBy()),
                r.answerBy(), r.overdue(), r.resolvedAt());
    }

    private static PersonName person(Rounds.Person p) {
        return p == null ? null : new PersonName(p.personId(), p.name(), p.surnames());
    }

    private static Section section(Families.Section s) {
        return s == null ? null : new Section(s.id(), s.name(), s.type());
    }
}
