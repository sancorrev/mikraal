package app.mikraal.app.bff.kraal;

import app.mikraal.activities.api.ActivityReminders;
import app.mikraal.activities.api.ActivitySignups;
import app.mikraal.platform.context.RequestMemo;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Package 12. Who is signed up for an activity, and signing up on the spot. The rules and permissions are in the module. */
@RestController("kraalActivitySignupsController")
class ActivitySignupsController {

    record ActivitySignupSummary(int accepted, int incomplete, int authorizationPending, int toSign, int offered, int waiting,
                                 Integer freePlaces) {
    }

    record ActivitySignupMember(UUID id, String name, String surnames) {
    }

    record KraalActivitySignup(UUID id, ActivitySignupMember member, NoticesController.NoticeSection section, String status,
                               String authorization, boolean complete, String origin, Instant requestedAt, Instant offeredUntil,
                               String healthRecord) {
    }

    record ActivitySignupCandidate(UUID id, String name, String surnames, NoticesController.NoticeSection section) {
    }

    record ActivitySignupCandidates(List<ActivitySignupCandidate> members) {
    }

    record ActivityReminder(int families, Instant lastRemindedAt) {
    }

    record KraalActivitySignups(ActivitySignupSummary summary, List<KraalActivitySignup> signups, ActivityReminder reminder) {
    }

    record ActivityReminderResult(int reminded, int alreadyRemindedToday) {
    }

    record ActivitySignupItem(UUID id, UUID memberId) {
    }

    private final ActivitySignups signups;
    private final ActivityReminders reminders;

    ActivitySignupsController(ActivitySignups signups, ActivityReminders reminders) {
        this.signups = signups;
        this.reminders = reminders;
    }

    @GetMapping(path = "/v1/kraal/activities/{id}/signups", produces = "application/json")
    KraalActivitySignups list(@PathVariable UUID id) {
        // Both look at what the account manages: asked once, for this answer only.
        return RequestMemo.during(() -> {
            ActivitySignups.Listed l = signups.list(id);
            return new KraalActivitySignups(summary(l.summary()), l.signups().stream().map(ActivitySignupsController::view).toList(),
                    reminders.of(id).map(r -> new ActivityReminder(r.families(), r.lastRemindedAt())).orElse(null));
        });
    }

    @GetMapping(path = "/v1/kraal/activities/{id}/signup-candidates", produces = "application/json")
    ActivitySignupCandidates candidates(@PathVariable UUID id) {
        return new ActivitySignupCandidates(signups.candidates(id).stream()
                .map(c -> new ActivitySignupCandidate(c.memberId(), c.name(), c.surnames(), NoticesController.section(c.section()))).toList());
    }

    @PostMapping(path = "/v1/kraal/activities/{id}/remind", produces = "application/json")
    ActivityReminderResult remind(@PathVariable UUID id) {
        ActivityReminders.Result r = reminders.remind(id);
        return new ActivityReminderResult(r.reminded(), r.alreadyRemindedToday());
    }

    @PostMapping(path = "/v1/kraal/activities/{id}/signups", consumes = "application/json", produces = "application/json")
    KraalActivitySignup signUpOnTheSpot(@PathVariable UUID id, @RequestBody ActivitySignupItem b) {
        return view(signups.signUpOnTheSpot(id, new ActivitySignups.Item(b.id(), b.memberId())));
    }

    @PostMapping(path = "/v1/kraal/activities/{id}/signups/{signupId}/offer", produces = "application/json")
    KraalActivitySignup offer(@PathVariable UUID id, @PathVariable UUID signupId) {
        return view(signups.offer(id, signupId));
    }

    static ActivitySignupSummary summary(ActivitySignups.Summary s) {
        return new ActivitySignupSummary(s.accepted(), s.incomplete(), s.authorizationPending(), s.toSign(), s.offered(), s.waiting(),
                s.freePlaces());
    }

    private static KraalActivitySignup view(ActivitySignups.Entry e) {
        return new KraalActivitySignup(e.id(), new ActivitySignupMember(e.memberId(), e.name(), e.surnames()),
                e.section() == null ? null : NoticesController.section(e.section()), e.status(), e.authorization(), e.complete(), e.origin(),
                e.requestedAt(), e.offeredUntil(), e.healthRecord() == null ? null : e.healthRecord() ? "filled" : "missing");
    }
}
