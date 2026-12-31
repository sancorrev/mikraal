package app.mikraal.app.bff.kraal;

import app.mikraal.activities.api.Activities;
import app.mikraal.app.common.ActivityDates;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Package 12. Preparing and publishing the group's activities. The rules and permissions are in the module. */
@RestController("kraalActivitiesController")
class ActivitiesController {

    private static final Set<String> STATUSES = Set.of(Activities.DRAFT, Activities.PUBLISHED, Activities.CANCELLED);

    record ActivityInstalment(LocalDate dueDate, Integer amountCents) {
    }

    record ActivitySignUpConditions(LocalDate until, Integer priceCents, List<ActivityInstalment> instalments, Integer places, String waitlist, Integer offerHours,
                                    String authorizationDetails) {
    }

    /** The same body to create it (with {@code id}) and to edit it (with {@code version}). */
    record ActivityBody(UUID id, Long version, String type, String title, String description, String whatToBring, Boolean allSections,
                        List<UUID> sectionIds, ActivityDates dates, String place, ActivitySignUpConditions signUp) {
    }

    record ActivityPublication(Long version) {
    }

    record KraalActivity(UUID id, long version, String status, String type, String title, String description, String whatToBring,
                         boolean allSections, List<NoticesController.NoticeSection> sections, ActivityDates dates, String timeZone,
                         String place, NoticesController.NoticeSender organizer, ActivitySignUpConditions signUp,
                         ActivitySignupsController.ActivitySignupSummary signups, Instant publishedAt, Instant cancelledAt,
                         boolean canManage) {
    }

    record ActivityManagesFor(boolean allSections, List<NoticesController.NoticeSection> sections) {
    }

    record KraalActivities(List<KraalActivity> activities, ActivityManagesFor managesFor) {
    }

    record ActivityAuthorizationWordings(String language, String guardian, String adult, String onBehalf) {
    }

    record ActivityAuthorizationPreview(List<ActivityAuthorizationWordings> texts) {
    }

    record UnsavedActivityAuthorization(UUID activityId, String title, ActivityDates dates, String place, String authorizationDetails) {
    }

    record UnsavedActivityAuthorizationPreview(List<ActivityAuthorizationWordings> texts, int signaturesToRepeat) {
    }

    private final Activities activities;

    ActivitiesController(Activities activities) {
        this.activities = activities;
    }

    @GetMapping(path = "/v1/kraal/activities", produces = "application/json")
    KraalActivities list(@RequestParam LocalDate from, @RequestParam LocalDate to, @RequestParam(required = false) String status) {
        if (status != null && !STATUSES.contains(status)) {
            throw invalid("status");
        }
        Activities.Listed l = activities.list(from, to, status);
        return new KraalActivities(l.activities().stream().map(ActivitiesController::view).toList(),
                new ActivityManagesFor(l.managesFor().allSections(), l.managesFor().sections().stream().map(NoticesController::section).toList()));
    }

    @PostMapping(path = "/v1/kraal/activities", consumes = "application/json", produces = "application/json")
    KraalActivity create(@RequestBody ActivityBody body) {
        Activities.Content c = content(body);
        return view(activities.create(body.id(), c));
    }

    @GetMapping(path = "/v1/kraal/activities/{id}", produces = "application/json")
    KraalActivity detail(@PathVariable UUID id) {
        return view(activities.detail(id));
    }

    @PutMapping(path = "/v1/kraal/activities/{id}", consumes = "application/json", produces = "application/json")
    KraalActivity edit(@PathVariable UUID id, @RequestBody ActivityBody body) {
        Activities.Content c = content(body);
        return view(activities.edit(id, version(body.version()), c));
    }

    @PostMapping(path = "/v1/kraal/activities/{id}/publish", consumes = "application/json", produces = "application/json")
    KraalActivity publish(@PathVariable UUID id, @RequestBody ActivityPublication body) {
        return view(activities.publish(id, version(body.version())));
    }

    @PostMapping(path = "/v1/kraal/activities/{id}/cancel", produces = "application/json")
    KraalActivity cancel(@PathVariable UUID id) {
        return view(activities.cancel(id));
    }

    @GetMapping(path = "/v1/kraal/activities/{id}/authorization", produces = "application/json")
    ActivityAuthorizationPreview authorization(@PathVariable UUID id) {
        return new ActivityAuthorizationPreview(texts(activities.wordings(id)));
    }

    @PostMapping(path = "/v1/kraal/activities/authorization-preview", consumes = "application/json", produces = "application/json")
    UnsavedActivityAuthorizationPreview preview(@RequestBody UnsavedActivityAuthorization b) {
        Activities.Preview p = activities.preview(new Activities.Unsaved(b.activityId(), b.title(), b.dates() == null ? null : b.dates().read(),
                b.place(), b.authorizationDetails()));
        return new UnsavedActivityAuthorizationPreview(texts(p.texts()), p.signaturesToRepeat());
    }

    // --- mapping ---

    private static List<ActivityAuthorizationWordings> texts(List<Activities.Wordings> all) {
        return all.stream().map(w -> new ActivityAuthorizationWordings(w.language(), w.guardian(), w.adult(), w.onBehalf())).toList();
    }

    private static BusinessError invalid(String field) {
        return new BusinessError("invalid-request", 400, Map.of("fields", List.of(field)));
    }

    private static long version(Long version) {
        if (version == null) {
            throw invalid("version");
        }
        return version;
    }

    private static Activities.Content content(ActivityBody b) {
        if (b.allSections() == null) {
            throw invalid("allSections");
        }
        ActivitySignUpConditions s = b.signUp();
        return new Activities.Content(b.type(), b.title(), b.description(), b.whatToBring(), b.allSections(), b.sectionIds(),
                b.dates() == null ? null : b.dates().read(), b.place(), s == null ? null
                        : new Activities.Conditions(s.until(), s.priceCents(), instalments(s.instalments()), s.places(), s.waitlist(), s.offerHours(), s.authorizationDetails()));
    }

    private static List<Activities.Instalment> instalments(List<ActivityInstalment> all) {
        if (all != null && all.stream().anyMatch(i -> i == null || i.dueDate() == null || i.amountCents() == null)) {
            throw invalid("instalments");
        }
        return all == null ? List.of() : all.stream().map(i -> new Activities.Instalment(i.dueDate(), i.amountCents())).toList();
    }

    private static KraalActivity view(Activities.Managed a) {
        Activities.Content c = a.content();
        Activities.Conditions s = c.signUp();
        return new KraalActivity(a.id(), a.version(), a.status(), c.type(), c.title(), c.description(), c.whatToBring(), c.allSections(),
                a.sections().stream().map(NoticesController::section).toList(), ActivityDates.of(c.dates()), a.timeZone().getId(), c.place(),
                a.organizer() == null ? null : new NoticesController.NoticeSender(a.organizer().name(), a.organizer().surnames()),
                s == null ? null : new ActivitySignUpConditions(s.until(), s.priceCents(),
                        s.instalments().stream().map(i -> new ActivityInstalment(i.dueDate(), i.amountCents())).toList(), s.places(), s.waitlist(), s.offerHours(),
                        s.authorizationDetails()),
                a.signups() == null ? null : ActivitySignupsController.summary(a.signups()), a.publishedAt(), a.cancelledAt(), a.canManage());
    }
}
