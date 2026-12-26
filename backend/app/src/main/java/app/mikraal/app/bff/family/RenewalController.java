package app.mikraal.app.bff.family;

import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Renewals;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.language.Language;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 10. Renewing the children for the next round from the app, step by step. Family types of its own: nothing
 * of how the section was worked out («stays this year») nor of who in the kraal opened the renewal. The rules and the
 * permissions are in the groups module.
 */
@RestController
class RenewalController {

    record Section(UUID id, String name, String type) {
    }

    record RenewalPerson(UUID id, String name, String surnames) {
    }

    record RenewalActor(String name, boolean isMe, String capacity, Instant at) {
    }

    record RenewalStep(String answer, UUID changeRequestId, RenewalActor by) {
    }

    record RenewalSteps(RenewalStep decision, RenewalStep data, RenewalStep health, RenewalStep documents) {
    }

    record RenewalConsent(UUID documentTypeId, String name, String answerKind, boolean mandatory, UUID versionId,
                          String wording, String answer, RenewalActor by) {
    }

    record RenewalText(UUID versionId, String wording, String language, String text, String sha256) {
    }

    record RenewalMember(RenewalPerson member, boolean isMe, Section from, Section to, String status, String currentStep,
                         long version, RenewalSteps steps, List<RenewalConsent> consents, List<String> missing,
                         boolean canAct, boolean canSign, boolean canAnswerHealth, boolean healthOpened,
                         List<String> whoCanSign, List<UUID> sharedWith, Instant completedAt, RenewalActor completedBy, boolean withdrawn) {
    }

    record FamilyRenewal(UUID roundId, String roundName, LocalDate validFrom, LocalDate validTo, LocalDate deadline,
                         boolean open, List<RenewalMember> members, List<RenewalText> texts) {
    }

    record MyRenewal(FamilyRenewal renewal) {
    }

    record RenewalSignature(UUID id, UUID versionId, String language, String wording, String sha256, String answer) {
    }

    record RenewalStepAnswer(Long version, String step, String answer, UUID changeRequestId,
                             List<RenewalSignature> signatures) {
    }

    private final Renewals renewals;

    RenewalController(Renewals renewals) {
        this.renewals = renewals;
    }

    @GetMapping(path = "/v1/family/renewal", produces = "application/json")
    MyRenewal mine() {
        Renewals.Renewal r = renewals.mine(Language.current());
        return new MyRenewal(r == null ? null : new FamilyRenewal(r.roundId(), r.roundName(), r.validFrom(), r.validTo(),
                r.deadline(), r.open(), r.members().stream().map(RenewalController::view).toList(),
                r.texts().stream().map(t -> new RenewalText(t.versionId(), t.wording(), t.language(), t.text(), t.sha256()))
                        .toList()));
    }

    @PutMapping(path = "/v1/family/renewal/members/{id}", consumes = "application/json", produces = "application/json")
    RenewalMember save(@PathVariable UUID id, @RequestBody RenewalStepAnswer body,
                       @RequestHeader(VersionFilter.HEADER) String app) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return view(renewals.save(id, new Renewals.StepAnswer(body.version(), body.step(), body.answer(), body.changeRequestId(),
                body.signatures() == null ? null : body.signatures().stream().map(s -> s == null ? null
                        : new Renewals.NewSignature(s.id(), s.versionId(), s.language(), s.wording(), s.sha256(), s.answer()))
                        .toList(), app)));
    }

    @PostMapping(path = "/v1/family/renewal/members/{id}/complete", produces = "application/json")
    RenewalMember complete(@PathVariable UUID id) {
        return view(renewals.complete(id));
    }

    private static Section section(Families.Section s) {
        return s == null ? null : new Section(s.id(), s.name(), s.type());
    }

    private static RenewalActor actor(Renewals.Actor a) {
        return a == null ? null : new RenewalActor(a.name(), a.isMe(), a.capacity(), a.at());
    }

    private static RenewalStep step(Renewals.Step s) {
        return s == null ? null : new RenewalStep(s.answer(), s.changeRequestId(), actor(s.by()));
    }

    private static RenewalMember view(Renewals.Member m) {
        Renewals.Steps s = m.steps();
        return new RenewalMember(new RenewalPerson(m.member().id(), m.member().name(), m.member().surnames()), m.isMe(),
                section(m.from()), section(m.to()), m.status(), m.currentStep(), m.version(),
                new RenewalSteps(step(s.decision()), step(s.data()), step(s.health()), step(s.documents())),
                m.consents().stream().map(c -> new RenewalConsent(c.documentTypeId(), c.name(), c.answerKind(), c.mandatory(),
                        c.versionId(), c.wording(), c.answer(), actor(c.by()))).toList(),
                m.missing(), m.canAct(), m.canSign(), m.canAnswerHealth(), m.healthOpened(), m.whoCanSign(), m.sharedWith(),
                m.completedAt(), actor(m.completedBy()), m.withdrawn());
    }
}
