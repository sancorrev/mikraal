package app.mikraal.groups.internal;

import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Enrollments;
import app.mikraal.groups.api.UpdatePeriods;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.pending.PendingProvider;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Package 09. The family's pending items of the groups module, by area, so that one area failing does not hide the
 * others. Everything is computed from the real state each time; permissions are checked here (S99). An area that first
 * looks whether there is anything at all also says so with {@link HomeFirstRead}.
 */
final class PendingProviders {

    static final String DOCUMENT = "document";
    static final String SIGNATURE = "signature";
    static final String ENROLLMENT = "enrollment";
    static final String HEALTH = "health";
    static final String DATA_CHANGE = "data-change";
    static final String UPDATE_PERIOD = "update-period";
    static final String RENEWAL = "renewal";

    private PendingProviders() {
    }

    static UUID account() {
        return CurrentContext.accountId().orElseThrow(Forbidden::new);
    }

    /**
     * Documents to deliver (missing, expired or rejected: the {@code documents} right), texts to sign (the {@code sign}
     * right) and deliveries under review (seen with {@code view} or {@code documents}).
     */
    static final class DocumentsProvider implements PendingProvider {

        private final ModuleDb db;
        private final Reads reads;
        private final DocumentData data;
        private final DocumentAccess access;
        private final Permissions permissions;

        DocumentsProvider(ModuleDb db, Reads reads, DocumentData data, DocumentAccess access, Permissions permissions) {
            this.db = db;
            this.reads = reads;
            this.data = data;
            this.access = access;
            this.permissions = permissions;
        }

        @Override
        public String key() {
            return "documents";
        }

        @Override
        public Snapshot snapshot() {
            UUID account = account();
            if (CurrentContext.tenantId().isEmpty()) {
                return Snapshot.empty();
            }
            Set<UUID> me = access.myPeople();
            record Read(PendingScope scope, Map<UUID, List<DocumentData.Item>> items, ZoneId zone) {
            }
            Read read = db.tx().readOnly(() -> {
                PendingScope of = PendingScope.of(account, me, reads, permissions);
                return new Read(of, data.items(data.memberships(of.people().keySet())), reads.zone());
            });
            // Asked without holding a connection, and only if there is something to show.
            PendingScope scope = read.scope();
            List<DocumentData.Item> all = read.items().values().stream().flatMap(List::stream).toList();
            if (all.stream().anyMatch(i -> i.open() != null)) {
                scope.asking(Relations.CAN_SIGN, Relations.CAN_SUBMIT_DOCUMENTS, Relations.CAN_VIEW);
            } else if (all.stream().anyMatch(i -> DocumentStates.actionNeeded(i.status(), i.counts()))) {
                scope.asking(Relations.CAN_SIGN, Relations.CAN_SUBMIT_DOCUMENTS);
            }
            List<Pending> pending = new ArrayList<>();
            List<InReview> inReview = new ArrayList<>();
            for (Map.Entry<UUID, List<DocumentData.Item>> e : read.items().entrySet()) {
                UUID member = e.getKey();
                Member who = scope.people().get(member);
                for (DocumentData.Item i : e.getValue()) {
                    Reference ref = new Reference(i.type().id(), i.type().name());
                    if (DocumentData.READ_AND_SIGN.equals(i.type().documentClass())) {
                        if (i.counts() && i.signature() == null && scope.can(member, Relations.CAN_SIGN)) {
                            pending.add(new Pending("signature-pending", who, ref, null, false, i.type().mandatory(), null,
                                    SIGN, new Target(SIGNATURE, i.type().id())));
                        }
                        continue;
                    }
                    if (i.open() != null) {
                        String right = scope.seeRight(member);
                        if (right != null) {
                            inReview.add(new InReview("document-in-review", who, ref, i.open().submittedAt(), right,
                                    new Target(DOCUMENT, i.type().id())));
                        }
                        continue;
                    }
                    if (!DocumentStates.actionNeeded(i.status(), i.counts()) || !scope.can(member, Relations.CAN_SUBMIT_DOCUMENTS)) {
                        continue;
                    }
                    boolean expired = app.mikraal.groups.api.Documents.EXPIRED.equals(i.status());
                    LocalDate deadline = expired && i.current() != null ? i.current().expiresOn() : null;
                    boolean rejected = i.last() != null && ChangeRequestStateMachine.REJECTED.equals(i.last().status());
                    String kind = rejected ? "document-rejected" : expired ? "document-expired" : "document-missing";
                    Instant since = rejected ? i.last().resolvedAt()
                            : deadline != null ? deadline.atStartOfDay(read.zone()).toInstant() : null;
                    pending.add(new Pending(kind, who, ref, deadline, expired, i.type().mandatory(), since, DOCUMENTS,
                            new Target(DOCUMENT, i.type().id())));
                }
            }
            return new Snapshot(pending, inReview);
        }
    }

    /** Health record changes sent and not reviewed. Never any content: only who and since when (view_health). */
    static final class HealthProvider implements PendingProvider, HomeFirstRead {

        private final ModuleDb db;
        private final Reads reads;
        private final DocumentAccess access;
        private final Permissions permissions;

        HealthProvider(ModuleDb db, Reads reads, DocumentAccess access, Permissions permissions) {
            this.db = db;
            this.reads = reads;
            this.access = access;
            this.permissions = permissions;
        }

        @Override
        public String key() {
            return "health";
        }

        @Override
        public Snapshot snapshot() {
            UUID account = account();
            if (CurrentContext.tenantId().isEmpty()) {
                return Snapshot.empty();
            }
            Set<UUID> me = access.myPeople();
            if (!reads.anySent(Reads.SentRequests.HEALTH, account, me)) {
                return Snapshot.empty();
            }
            return db.tx().readOnly(() -> {
                PendingScope scope = PendingScope.of(account, me, reads, permissions);
                List<InReview> inReview = new ArrayList<>();
                db.jdbc().sql("select member_id, submitted_at from health_change_request where status = 'submitted' and member_id = any(?)")
                        .param(scope.people().keySet().toArray(UUID[]::new))
                        .query((rs, n) -> new Object[] {rs.getObject(1, UUID.class), rs.getTimestamp(2).toInstant()}).list()
                        .forEach(r -> {
                            UUID member = (UUID) r[0];
                            if (scope.can(member, Relations.VIEW_HEALTH)) {
                                inReview.add(new InReview("health-in-review", scope.people().get(member), null, (Instant) r[1],
                                        VIEW, new Target(HEALTH, null)));
                            }
                        });
                return new Snapshot(List.of(), inReview);
            });
        }

        @Override
        public void firstRead(UUID account, Set<UUID> me) {
            reads.anySent(Reads.SentRequests.HEALTH, account, me);
        }
    }

    /** Member data change requests sent and not resolved (package 08), seen with view or documents. */
    static final class DataChangesProvider implements PendingProvider, HomeFirstRead {

        private final ModuleDb db;
        private final Reads reads;
        private final DocumentAccess access;
        private final Permissions permissions;

        DataChangesProvider(ModuleDb db, Reads reads, DocumentAccess access, Permissions permissions) {
            this.db = db;
            this.reads = reads;
            this.access = access;
            this.permissions = permissions;
        }

        @Override
        public String key() {
            return "data-changes";
        }

        @Override
        public Snapshot snapshot() {
            UUID account = account();
            if (CurrentContext.tenantId().isEmpty()) {
                return Snapshot.empty();
            }
            Set<UUID> me = access.myPeople();
            if (!reads.anySent(Reads.SentRequests.DATA, account, me)) {
                return Snapshot.empty();
            }
            return db.tx().readOnly(() -> {
                PendingScope scope = PendingScope.of(account, me, reads, permissions);
                List<InReview> inReview = new ArrayList<>();
                db.jdbc().sql("""
                                select id, member_id, submitted_at from member_data_change_request
                                where status = 'submitted' and member_id = any(?)""")
                        .param(scope.people().keySet().toArray(UUID[]::new))
                        .query((rs, n) -> new Object[] {rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                                rs.getTimestamp(3).toInstant()}).list()
                        .forEach(r -> {
                            UUID member = (UUID) r[1];
                            String right = scope.seeRight(member);
                            if (right != null) {
                                inReview.add(new InReview("data-change-in-review", scope.people().get(member), null, (Instant) r[2],
                                        right, new Target(DATA_CHANGE, (UUID) r[0])));
                            }
                        });
                return new Snapshot(List.of(), inReview);
            });
        }

        @Override
        public void firstRead(UUID account, Set<UUID> me) {
            reads.anySent(Reads.SentRequests.DATA, account, me);
        }
    }

    /**
     * The account's enrollment applications, in any group (the family may not belong to one yet): a draft is pending
     * only for the account that started it; one submitted or on the waiting list is in the group's hands.
     */
    static final class EnrollmentsProvider implements PendingProvider, HomeFirstRead {

        private final EnrollmentsJdbc enrollments;

        EnrollmentsProvider(EnrollmentsJdbc enrollments) {
            this.enrollments = enrollments;
        }

        @Override
        public String key() {
            return "enrollments";
        }

        @Override
        public Snapshot snapshot() {
            List<Pending> pending = new ArrayList<>();
            List<InReview> inReview = new ArrayList<>();
            for (Enrollments.Application a : enrollments.mine()) {
                Member who = new Member(null, a.member() == null ? null : a.member().name(), "self".equals(a.forWhom()));
                Reference ref = new Reference(a.id(), a.groupName());
                Target target = new Target(ENROLLMENT, a.id());
                switch (a.status()) {
                    case "draft" -> pending.add(new Pending("enrollment-draft", who, ref, null, false, false,
                            null, OWNER, target));
                    case "submitted", "waitlisted" -> inReview.add(new InReview(
                            "enrollment-in-review", who, ref, a.submittedAt(), OWNER, target));
                    default -> {
                    }
                }
            }
            return new Snapshot(pending, inReview);
        }

        @Override
        public void firstRead(UUID account, Set<UUID> me) {
            enrollments.inbox(account);
        }
    }

    /**
     * Data to confirm in an open update period (package 08): one item per member the account can answer for and nobody
     * has answered yet (S92: the {@code documents} right and the right to see the health record, or the holder). Its
     * deadline is the period's; an answer by any guardian removes it for all of them (S93).
     */
    static final class UpdatePeriodsProvider implements PendingProvider, HomeFirstRead {

        private final UpdatePeriodsJdbc periods;

        UpdatePeriodsProvider(UpdatePeriodsJdbc periods) {
            this.periods = periods;
        }

        @Override
        public String key() {
            return "update-periods";
        }

        @Override
        public Snapshot snapshot() {
            account();
            if (CurrentContext.tenantId().isEmpty()) {
                return Snapshot.empty();
            }
            List<Pending> pending = new ArrayList<>();
            for (UpdatePeriods.FamilyPeriod p : periods.myPeriods()) {
                for (UpdatePeriods.FamilyMember m : p.members()) {
                    if (!m.canConfirm()) {
                        continue;
                    }
                    // A period whose deadline has passed is closed and no longer listed: never overdue here.
                    pending.add(new Pending("update-confirmation", new Member(m.member().id(), m.member().name(), m.isMe()),
                            null, p.deadline(), false, true, p.openedAt(), DOCUMENTS, new Target(UPDATE_PERIOD, p.id())));
                }
            }
            return new Snapshot(pending, List.of());
        }

        @Override
        public void firstRead(UUID account, Set<UUID> me) {
            periods.toAnswer();
        }
    }

    /**
     * Renewing for the next round (package 10): one item per member the account can renew (the {@code documents} right
     * or the holder) whose renewal is neither completed nor declined, while the renewal is open. Its deadline is the
     * renewal's; several children of the same round make one row in the home. A guardian without the sign right still
     * sees it: they go as far as they can and the renewal says who has to finish it.
     */
    static final class RenewalProvider implements PendingProvider, HomeFirstRead {

        private final RenewalsJdbc renewals;
        private final RoundsJdbc rounds;

        RenewalProvider(RenewalsJdbc renewals, RoundsJdbc rounds) {
            this.renewals = renewals;
            this.rounds = rounds;
        }

        @Override
        public String key() {
            return "renewal";
        }

        @Override
        public Snapshot snapshot() {
            account();
            if (CurrentContext.tenantId().isEmpty()) {
                return Snapshot.empty();
            }
            return renewals.toRenew().map(r -> new Snapshot(r.members().stream().map(p -> new Pending("renewal",
                    new Member(p.member().id(), p.member().name(), r.own().contains(p.member().id())), null,
                    r.round().renewalDeadline(), false, true, r.round().renewalOpenedAt(), DOCUMENTS,
                    new Target(RENEWAL, r.round().id()))).toList(), List.of())).orElse(Snapshot.empty());
        }

        @Override
        public void firstRead(UUID account, Set<UUID> me) {
            rounds.renewalToAnswer();
        }
    }
}
