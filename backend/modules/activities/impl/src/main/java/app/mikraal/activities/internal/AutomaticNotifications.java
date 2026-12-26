package app.mikraal.activities.internal;

import app.mikraal.groups.api.NotificationAudiences;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.EventReceived;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/**
 * Package 11. What the other modules' events make worth telling. It only queues: identifiers, never a text, and the
 * key that keeps the same thing from being told twice to the same account even if its event came again with another id.
 */
class AutomaticNotifications implements EventConsumer {

    private static final String WITHDRAWN = "withdrawn";

    private final ModuleDb db;
    private final NotificationsJdbc notifications;
    private final NotificationAudiences audiences;

    AutomaticNotifications(ModuleDb db, NotificationsJdbc notifications, NotificationAudiences audiences) {
        this.db = db;
        this.notifications = notifications;
        this.audiences = audiences;
    }

    @Override
    public String name() {
        return "activities.automatic-notifications";
    }

    @Override
    public Set<String> types() {
        return Set.of("groups.enrollment-submitted.v1", "groups.enrollment-waitlisted.v1", "groups.enrollment-admitted.v1",
                "groups.enrollment-rejected.v1", "groups.change-request-resolved.v1", "groups.member-request-resolved.v1",
                "groups.document-requested.v1", "groups.text-published.v1", "groups.document-expiring.v1",
                "groups.update-period-opened.v1", "groups.update-reminder-requested.v1", "groups.round-opened.v1",
                "groups.renewal-reminder-requested.v1", "groups.member-came-of-age.v1", "groups.person-withdrawn.v1",
                "groups.member-section-changed.v1", "groups.health-change-submitted.v1", "groups.member-data-changed.v1");
    }

    @Override
    public ModuleDb module() {
        return db;
    }

    @Override
    public void process(EventReceived event) {
        JsonNode d = event.data();
        switch (event.type()) {
            case "groups.enrollment-submitted.v1", "groups.enrollment-waitlisted.v1", "groups.enrollment-admitted.v1",
                 "groups.enrollment-rejected.v1" -> {
                UUID enrollment = id(d, "enrollmentId");
                String step = event.type().substring("groups.enrollment-".length(), event.type().length() - ".v1".length());
                audiences.applicant(enrollment).ifPresent(a -> tell(Template.ENROLLMENT_UPDATE, "enrollment/" + enrollment + "/" + step,
                        enrollment, null, Map.of(a.accountId(), Set.of())));
            }
            case "groups.change-request-resolved.v1" -> {
                // The family withdrew it: they already know.
                if (!WITHDRAWN.equals(d.path("status").asString())) {
                    resolved(d);
                }
            }
            case "groups.member-request-resolved.v1" -> resolved(d);
            case "groups.document-requested.v1" -> {
                UUID member = id(d, "memberId");
                tell(Template.DOCUMENT_REQUESTED, "document-requested/" + id(d, "documentRequestId") + "/" + member,
                        id(d, "documentTypeId"), null, families(List.of(member)));
            }
            case "groups.text-published.v1" -> {
                if (d.path("version").asInt() == 1 || d.path("requiresNewSignature").asBoolean()) {
                    UUID type = id(d, "documentTypeId");
                    tell(Template.TEXT_TO_SIGN, "text-to-sign/" + id(d, "textId"), type, null,
                            families(audiences.documentToDo(type, null)));
                }
            }
            case "groups.document-expiring.v1" -> tell(Template.DOCUMENT_EXPIRING, "document-expiring/" + id(d, "documentVersionId"),
                    id(d, "documentTypeId"), null, families(List.of(id(d, "memberId"))));
            // The event's deadline is not used: it may have been moved since (S145).
            case "groups.update-period-opened.v1" -> {
                UUID period = id(d, "updatePeriodId");
                audiences.updatePeriod(period, null).ifPresent(t -> tell(Template.UPDATE_PERIOD_OPENED, "update-period-opened/" + period,
                        period, null, families(t.members())));
            }
            case "groups.round-opened.v1" -> {
                UUID round = id(d, "roundId");
                audiences.renewal(round, null).ifPresent(t -> tell(Template.RENEWAL_OPENED, "renewal-opened/" + round, round, null,
                        families(t.members())));
            }
            case "groups.update-reminder-requested.v1" -> {
                UUID period = id(d, "updatePeriodId");
                audiences.updatePeriod(period, null).ifPresent(t -> tell(Template.UPDATE_REMINDER,
                        "update-reminder/" + period + "/" + d.path("day").asString(), period, null, only(d, families(t.members()))));
            }
            case "groups.renewal-reminder-requested.v1" -> {
                UUID round = id(d, "roundId");
                audiences.renewal(round, null).ifPresent(t -> tell(Template.RENEWAL_REMINDER,
                        "renewal-reminder/" + round + "/" + d.path("day").asString(), round, null, only(d, families(t.members()))));
            }
            case "groups.member-came-of-age.v1" -> {
                UUID person = id(d, "personId");
                tell(Template.CAME_OF_AGE, "came-of-age/" + person, person, null, families(List.of(person)));
            }
            case "groups.person-withdrawn.v1" -> {
                UUID member = id(d, "memberId");
                tell(Template.MEMBER_WITHDRAWN, "withdrawn/" + member + "/" + d.path("lastDay").asString(), member, null,
                        families(List.of(member)));
            }
            case "groups.member-section-changed.v1" -> {
                UUID member = id(d, "memberId");
                tell(Template.SECTION_CHANGED, "section-changed/" + member + "/" + id(d, "roundId"), member, id(d, "sectionId"),
                        families(List.of(member)));
            }
            case "groups.health-change-submitted.v1" -> {
                UUID request = id(d, "changeRequestId");
                tell(Template.REVIEW_NEEDED, "review/" + request, request, null, coordination(id(d, "memberId")));
            }
            case "groups.member-data-changed.v1" -> {
                if (d.path("outsideSectionAge").asBoolean()) {
                    UUID member = id(d, "memberId");
                    tell(Template.SECTION_TO_REVIEW, "section-to-review/" + id(d, "changeRequestId"), member, null, coordination(member));
                }
            }
            default -> throw new IllegalArgumentException("Unknown event type");
        }
    }

    /** One way for every kind of request. What it was about does not even reach the queue. */
    private void resolved(JsonNode d) {
        UUID member = id(d, "memberId");
        tell(Template.REQUEST_RESOLVED, "request-resolved/" + id(d, "changeRequestId"), member, null, families(List.of(member)));
    }

    private void tell(Template template, String key, UUID reference, UUID section, Map<UUID, Set<UUID>> to) {
        notifications.enqueue(new NotificationsJdbc.Request(template, key, reference, section, to));
    }

    private Map<UUID, Set<UUID>> families(Collection<UUID> members) {
        return audiences.families(members);
    }

    private Map<UUID, Set<UUID>> coordination(UUID member) {
        Map<UUID, Set<UUID>> r = new HashMap<>();
        audiences.coordination(member).forEach(a -> r.put(a, Set.of(member)));
        return r;
    }

    /** Those the event names: whoever was already reminded today is not among them. */
    private static Map<UUID, Set<UUID>> only(JsonNode d, Map<UUID, Set<UUID>> to) {
        Map<UUID, Set<UUID>> r = new HashMap<>();
        d.path("accountIds").forEach(a -> {
            UUID account = UUID.fromString(a.asString());
            if (to.containsKey(account)) {
                r.put(account, to.get(account));
            }
        });
        return r;
    }

    private static UUID id(JsonNode d, String field) {
        return UUID.fromString(d.path(field).asString());
    }
}
