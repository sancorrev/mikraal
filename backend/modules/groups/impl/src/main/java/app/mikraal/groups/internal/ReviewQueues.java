package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.pending.ReviewQueueProvider;
import java.sql.Timestamp;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 09. What waits for a decision of a kraal person, one provider per inbox of the groups module. Each one
 * decides who sees what with the same relations as its inbox (S50, S55, S76, S86), so the number is the number of rows
 * that inbox shows; it counts with one query ({@code count(*)} and the oldest date) instead of loading the rows.
 */
final class ReviewQueues {

    private ReviewQueues() {
    }

    static UUID account() {
        return PendingProviders.account();
    }

    private static UUID[] array(Set<UUID> ids) {
        return ids.toArray(UUID[]::new);
    }

    private static Set<UUID> objects(Permissions permissions, UUID account, String relation) {
        return new HashSet<>(permissions.objectsWith(account, relation, "member"));
    }

    /** One row of {@code count(*)} and the oldest date, as a queue of that inbox. */
    private static ReviewQueueProvider.Queue count(ModuleDb db, String sql, String inbox, Map<String, String> filter,
                                                   Object... params) {
        return db.tx().readOnly(() -> db.jdbc().sql(sql).params(params).query((rs, n) -> {
            Timestamp oldest = rs.getTimestamp(2);
            return new ReviewQueueProvider.Queue(rs.getInt(1), oldest == null ? null : oldest.toInstant(), inbox, filter);
        }).single());
    }

    /**
     * Applications in one status (submitted or on the waiting list) that the account decides: each section coordinator
     * those of their section, the group coordination all of them, also those without a section (S50).
     */
    static final class EnrollmentsQueue implements ReviewQueueProvider {

        static final String SUBMITTED = "submitted";
        static final String WAITLISTED = "waitlisted";

        private final ModuleDb db;
        private final Permissions permissions;
        private final String status;

        EnrollmentsQueue(ModuleDb db, Permissions permissions, String status) {
            this.db = db;
            this.permissions = permissions;
            this.status = status;
        }

        @Override
        public String key() {
            return SUBMITTED.equals(status) ? "enrollments" : "waitlist";
        }

        @Override
        public int order() {
            return SUBMITTED.equals(status) ? 10 : 20;
        }

        @Override
        public Optional<Queue> queue() {
            UUID account = account();
            UUID tenant = CurrentContext.tenantRequired();
            List<UUID> sections = db.tx().readOnly(() -> db.jdbc().sql("select id from section").query(UUID.class).list());
            Set<UUID> mine = new HashSet<>();
            for (UUID s : sections) {
                if (permissions.can(account, Relations.MANAGE_ENROLLMENTS, FgaObject.section(s))) {
                    mine.add(s);
                }
            }
            boolean group = permissions.can(account, Relations.COORDINATOR, FgaObject.group(tenant));
            if (mine.isEmpty() && !group) {
                return Optional.empty();
            }
            return Optional.of(count(db, """
                            select count(*), min(submitted_at) from enrollment_application
                            where status = ? and submitted_at is not null
                              and (section_id = any(?) or (section_id is null and ?))""",
                    "enrollments", Map.of("status", status), status, array(mine), group));
        }
    }

    /** «I'm already in this group» requests not handled: the secretary and the group coordination. */
    static final class LinkRequestsQueue implements ReviewQueueProvider {

        private final ModuleDb db;
        private final Permissions permissions;

        LinkRequestsQueue(ModuleDb db, Permissions permissions) {
            this.db = db;
            this.permissions = permissions;
        }

        @Override
        public String key() {
            return "link-requests";
        }

        @Override
        public int order() {
            return 30;
        }

        @Override
        public Optional<Queue> queue() {
            UUID account = account();
            UUID tenant = CurrentContext.tenantRequired();
            if (!permissions.can(account, Relations.MANAGE_FAMILIES, FgaObject.group(tenant))) {
                return Optional.empty();
            }
            return Optional.of(count(db, "select count(*), min(created_at) from link_request where not discarded and handled_at is null",
                    "link-requests", Map.of()));
        }
    }

    /**
     * Delivered documents waiting for review that the account reviews: by the reviewer of each request (section
     * coordination, secretary, group coordination) and, if medical, only with the right to see health (S55).
     */
    static final class DocumentsQueue implements ReviewQueueProvider {

        private final ModuleDb db;
        private final Permissions permissions;

        DocumentsQueue(ModuleDb db, Permissions permissions) {
            this.db = db;
            this.permissions = permissions;
        }

        @Override
        public String key() {
            return "documents";
        }

        @Override
        public int order() {
            return 40;
        }

        @Override
        public Optional<Queue> queue() {
            UUID account = account();
            CurrentContext.tenantRequired();
            Set<UUID> section = objects(permissions, account, Relations.REVIEW_AS_SECTION_COORDINATOR);
            Set<UUID> secretary = objects(permissions, account, Relations.REVIEW_AS_SECRETARY);
            // The same test as the inbox: who reviews nothing as section coordination nor as secretary gets a 403 there.
            if (section.isEmpty() && secretary.isEmpty()) {
                return Optional.empty();
            }
            Set<UUID> group = objects(permissions, account, Relations.REVIEW_AS_GROUP_COORDINATOR);
            Set<UUID> health = objects(permissions, account, Relations.VIEW_HEALTH);
            return Optional.of(count(db, """
                            select count(*), min(submitted_at) from change_request
                            where status = 'submitted'
                              and ((reviewer = 'section_coordinator' and member_id = any(?))
                                or (reviewer = 'secretary' and member_id = any(?))
                                or (reviewer = 'group_coordinator' and member_id = any(?)))
                              and (category <> ? or member_id = any(?))""",
                    "documents", Map.of("status", ChangeRequestStateMachine.SUBMITTED),
                    array(section), array(secretary), array(group), DocumentAccess.MEDICAL, array(health)));
        }
    }

    /** Health record changes waiting for review: section and group coordination, who also see health (S76). */
    static final class HealthQueue implements ReviewQueueProvider {

        private final ModuleDb db;
        private final Permissions permissions;

        HealthQueue(ModuleDb db, Permissions permissions) {
            this.db = db;
            this.permissions = permissions;
        }

        @Override
        public String key() {
            return "health";
        }

        @Override
        public int order() {
            return 50;
        }

        @Override
        public Optional<Queue> queue() {
            UUID account = account();
            CurrentContext.tenantRequired();
            Set<UUID> reviewable = objects(permissions, account, Relations.REVIEW_AS_SECTION_COORDINATOR);
            reviewable.retainAll(objects(permissions, account, Relations.VIEW_HEALTH));
            if (reviewable.isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(count(db, """
                            select count(*), min(submitted_at) from health_change_request
                            where status = 'submitted' and member_id = any(?)""",
                    "health", Map.of(), (Object) array(reviewable)));
        }
    }

    /** Member data changes waiting for a decision: the secretary and the group coordination (S86). */
    static final class DataChangesQueue implements ReviewQueueProvider {

        private final ModuleDb db;
        private final Permissions permissions;

        DataChangesQueue(ModuleDb db, Permissions permissions) {
            this.db = db;
            this.permissions = permissions;
        }

        @Override
        public String key() {
            return "data-changes";
        }

        @Override
        public int order() {
            return 60;
        }

        @Override
        public Optional<Queue> queue() {
            UUID account = account();
            CurrentContext.tenantRequired();
            Set<UUID> reviewable = objects(permissions, account, Relations.REVIEW_AS_SECRETARY);
            if (reviewable.isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(count(db, """
                            select count(*), min(submitted_at) from member_data_change_request
                            where status = 'submitted' and member_id = any(?)""",
                    "data-changes", Map.of(), (Object) array(reviewable)));
        }
    }

    /**
     * Members who do not continue in the open renewal (package 10), for the secretary to handle their withdrawal: the
     * secretary and the group coordination ({@code manage_families}). Without a renewal open it is a zero.
     */
    static final class NotContinuingQueue implements ReviewQueueProvider {

        private final RenewalsJdbc renewals;
        private final Permissions permissions;

        NotContinuingQueue(RenewalsJdbc renewals, Permissions permissions) {
            this.renewals = renewals;
            this.permissions = permissions;
        }

        @Override
        public String key() {
            return "renewal-not-continuing";
        }

        @Override
        public int order() {
            return 70;
        }

        @Override
        public Optional<Queue> queue() {
            UUID account = account();
            UUID tenant = CurrentContext.tenantRequired();
            if (!permissions.can(account, Relations.MANAGE_FAMILIES, FgaObject.group(tenant))) {
                return Optional.empty();
            }
            return Optional.of(renewals.notContinuing());
        }
    }
}
