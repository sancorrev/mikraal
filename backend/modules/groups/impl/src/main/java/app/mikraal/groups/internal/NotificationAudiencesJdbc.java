package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.groups.api.NotificationAudiences;
import app.mikraal.platform.db.ModuleDb;
import java.sql.Timestamp;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** Package 11. Computed from the state of now each time it is asked; nothing is stored. */
class NotificationAudiencesJdbc implements NotificationAudiences {

    private final ModuleDb db;
    private final Reads reads;
    private final Accounts accounts;
    private final DocumentData documents;
    private final RenewalsJdbc renewals;
    private final UpdatePeriodsJdbc periods;

    NotificationAudiencesJdbc(ModuleDb db, Reads reads, Accounts accounts, DocumentData documents, RenewalsJdbc renewals,
                              UpdatePeriodsJdbc periods) {
        this.db = db;
        this.reads = reads;
        this.accounts = accounts;
        this.documents = documents;
        this.renewals = renewals;
        this.periods = periods;
    }

    @Override
    public Optional<Applicant> applicant(UUID enrollmentId) {
        return db.tx().inGroup(() -> db.jdbc().sql("""
                select account_id, applicant_email from enrollment_application
                where id = ? and status not in ('draft', 'withdrawn')""")
                .param(enrollmentId).query((rs, n) -> new Applicant(rs.getObject(1, UUID.class), rs.getString(2))).optional());
    }

    @Override
    public Map<UUID, Set<UUID>> families(Collection<UUID> members) {
        Map<UUID, Set<UUID>> r = new LinkedHashMap<>();
        if (!members.isEmpty()) {
            db.tx().inGroup(() -> NoticeAudiencesJdbc.accountsOf(db, reads, accounts, members))
                    .forEach((member, of) -> of.forEach(a -> r.computeIfAbsent(a, x -> new LinkedHashSet<>()).add(member)));
        }
        return r;
    }

    @Override
    public Optional<ToDo> renewal(UUID roundId, Collection<UUID> members) {
        return db.tx().inGroup(() -> renewals.toDo(roundId, members));
    }

    @Override
    public Optional<ToDo> updatePeriod(UUID periodId, Collection<UUID> members) {
        return db.tx().inGroup(() -> periods.toDo(periodId, members));
    }

    @Override
    public Set<UUID> documentToDo(UUID documentTypeId, Collection<UUID> members) {
        return db.tx().inGroup(() -> {
            Collection<UUID> among = members;
            if (among == null) {
                Timestamp now = reads.now();
                among = db.jdbc().sql("""
                        select distinct person_id from membership
                        where role = 'member' and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                        .params(now, now).query(UUID.class).list();
            }
            Set<UUID> r = new LinkedHashSet<>();
            documents.items(documents.memberships(among)).forEach((member, items) -> items.stream()
                    .filter(i -> i.type().id().equals(documentTypeId) && toDo(i)).findFirst().ifPresent(i -> r.add(member)));
            return r;
        });
    }

    /** Missing, expired or about to, when it is mandatory or was asked for, and with nothing in review. */
    static boolean toDo(DocumentData.Item i) {
        return i.counts() && i.needed();
    }

    static boolean expiring(DocumentData.Item i) {
        return app.mikraal.groups.api.Documents.EXPIRING_SOON.equals(i.status());
    }

    @Override
    public Set<UUID> coordination(UUID memberId) {
        return db.tx().inGroup(() -> {
            if (reads.person(memberId).isEmpty()) {
                return Set.of();
            }
            Set<UUID> section = reads.section(memberId).map(s -> holding("section-coordinator", s.id())).orElse(Set.of());
            return section.isEmpty() ? holding("group-coordinator", null) : section;
        });
    }

    @Override
    public Set<UUID> groupCoordination() {
        return db.tx().inGroup(() -> holding("group-coordinator", null));
    }

    @Override
    public Set<UUID> treasury(UUID memberId) {
        return db.tx().inGroup(() -> {
            if (reads.person(memberId).isEmpty()) {
                return Set.of();
            }
            Set<UUID> r = holding("treasurer", null);
            return r.isEmpty() ? holding("group-coordinator", null) : r;
        });
    }

    @Override
    public Set<UUID> rightsDesk(UUID rightsRequestId) {
        if (!awaitsRightsAnswer(rightsRequestId)) {
            return Set.of();
        }
        return db.tx().inGroup(() -> {
            Set<UUID> r = holding("secretary", null);
            r.addAll(holding("group-coordinator", null));
            return r;
        });
    }

    @Override
    public boolean awaitsRightsAnswer(UUID rightsRequestId) {
        return db.tx().inGroup(() -> db.jdbc().sql("select exists (select 1 from rights_request where id = ? and status = 'submitted')")
                .param(rightsRequestId).query(Boolean.class).single());
    }

    @Override
    public Set<UUID> rightsRequestFamily(UUID rightsRequestId) {
        record Asked(UUID member, UUID account) {
        }
        return db.tx().inGroup(() -> db.jdbc().sql("select member_id, account_id from rights_request where id = ?").param(rightsRequestId)
                .query((rs, n) -> new Asked(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).optional()).map(a -> {
                    Set<UUID> r = new HashSet<>(families(List.of(a.member())).keySet());
                    // Whoever sent it may no longer have an account, or anything to do with the group.
                    r.addAll(accounts.emailsOf(List.of(a.account())).keySet());
                    return r;
                }).orElse(Set.of());
    }

    @Override
    public Set<UUID> dataExport(UUID dataExportId) {
        return db.tx().inGroup(() -> new HashSet<>(db.jdbc().sql("select account_id from data_export where id = ? and status = 'ready' and expires_at > ?")
                .params(dataExportId, reads.now()).query(UUID.class).list()));
    }

    private Set<UUID> holding(String position, UUID section) {
        Timestamp now = reads.now();
        List<UUID> people = db.jdbc().sql("""
                select person_id from position where type = ? and section_id is not distinct from ?::uuid
                  and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                .params(position, section, now, now).query(UUID.class).list();
        return new HashSet<>(accounts.accountsOfPeople(people).values());
    }

    @Override
    public boolean awaitsCoordination(UUID changeRequestId) {
        return db.tx().inGroup(() -> db.jdbc()
                .sql("select exists (select 1 from health_change_request where id = ? and status = 'submitted')")
                .param(changeRequestId).query(Boolean.class).single());
    }

    @Override
    public boolean outsideSectionAge(UUID memberId) {
        return db.tx().inGroup(() -> reads.person(memberId).map(p -> reads.outsideSectionAge(memberId, p.birthDate())).orElse(false));
    }
}
