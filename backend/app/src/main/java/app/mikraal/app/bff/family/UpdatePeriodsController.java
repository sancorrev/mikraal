package app.mikraal.app.bff.family;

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
 * Package 08. The update periods the group opened, from the app: review each child block by block and answer.
 * Family types of its own: nothing of who in the kraal opened the period nor of the other families. The rules and the
 * permissions are in the groups module.
 */
@RestController("familyUpdatePeriodsController")
class UpdatePeriodsController {

    record Section(UUID id, String name, String type) {
    }

    record UpdatePeriodMember(UUID id, String name, String surnames, Section section) {
    }

    record UpdateBlocks(String data, String guardians, String documents, String health) {
    }

    record FamilySubmitter(String name, boolean isMe) {
    }

    /** The answer given; the health block only for whoever can view the member's health record. */
    record AnsweredBlocks(String data, String guardians, String documents, String health) {
    }

    record FamilyConfirmation(AnsweredBlocks blocks, Instant confirmedAt, FamilySubmitter confirmedBy) {
    }

    record FamilyUpdateMember(UpdatePeriodMember member, boolean isMe, boolean canConfirm, boolean healthOpened,
                              FamilyConfirmation confirmation) {
    }

    record FamilyUpdatePeriod(UUID id, String message, LocalDate deadline, Instant openedAt, List<FamilyUpdateMember> members) {
    }

    record FamilyUpdatePeriods(List<FamilyUpdatePeriod> updatePeriods) {
    }

    record MemberAnswer(UUID memberId, UpdateBlocks blocks) {
    }

    record UpdateConfirmation(UUID id, List<MemberAnswer> confirmations) {
    }

    private final UpdatePeriods periods;

    UpdatePeriodsController(UpdatePeriods periods) {
        this.periods = periods;
    }

    @GetMapping(path = "/v1/family/update-periods", produces = "application/json")
    FamilyUpdatePeriods list() {
        return new FamilyUpdatePeriods(periods.myPeriods().stream().map(UpdatePeriodsController::view).toList());
    }

    @PostMapping(path = "/v1/family/update-periods/{id}/confirm", consumes = "application/json", produces = "application/json")
    FamilyUpdatePeriod confirm(@PathVariable UUID id, @RequestBody UpdateConfirmation body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return view(periods.confirm(id, new UpdatePeriods.NewConfirmation(body.id(), body.confirmations() == null ? null
                : body.confirmations().stream().map(a -> a == null ? null : new UpdatePeriods.MemberAnswer(a.memberId(),
                        a.blocks() == null ? null : new UpdatePeriods.Blocks(a.blocks().data(), a.blocks().guardians(),
                                a.blocks().documents(), a.blocks().health()))).toList())));
    }

    private static FamilyUpdatePeriod view(UpdatePeriods.FamilyPeriod p) {
        return new FamilyUpdatePeriod(p.id(), p.message(), p.deadline(), p.openedAt(), p.members().stream().map(m -> {
            UpdatePeriods.Member x = m.member();
            UpdatePeriods.Confirmation c = m.confirmation();
            return new FamilyUpdateMember(new UpdatePeriodMember(x.id(), x.name(), x.surnames(), x.section() == null ? null
                    : new Section(x.section().id(), x.section().name(), x.section().type())), m.isMe(), m.canConfirm(),
                    m.healthOpened(), c == null ? null : new FamilyConfirmation(blocks(c.blocks()), c.confirmedAt(),
                            new FamilySubmitter(c.confirmedBy().name(), c.confirmedBy().isMe())));
        }).toList());
    }

    private static AnsweredBlocks blocks(UpdatePeriods.Blocks b) {
        return new AnsweredBlocks(b.data(), b.guardians(), b.documents(), b.health());
    }
}
