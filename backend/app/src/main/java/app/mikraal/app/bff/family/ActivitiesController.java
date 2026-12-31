package app.mikraal.app.bff.family;

import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.CalendarLinks;
import app.mikraal.activities.api.Notices;
import app.mikraal.app.common.ActivityDates;
import app.mikraal.app.common.CalendarController;
import app.mikraal.platform.language.Language;
import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 12. The calendar and the activities, as a family sees them. Nothing of drafts, councils nor who else goes: that is
 * the kraal's.
 */
@RestController("familyActivitiesController")
class ActivitiesController {

    record FamilyCalendarActivity(UUID id, long version, String type, String status, String title, boolean allSections,
                                  List<NoticesController.NoticeSection> sections, ActivityDates dates, String place, boolean takesSignups,
                                  FamilyCalendarSignUp signUp, List<FamilyCalendarMember> members) {
    }

    record FamilyCalendarSignUp(boolean open, LocalDate until) {
    }

    record FamilyCalendarMember(UUID id, String name, boolean isMe, boolean canSignUp, String signupStatus, String authorization) {
    }

    record FamilyCalendar(String timeZone, List<FamilyCalendarActivity> activities) {
    }

    record FamilyActivityInstalment(LocalDate dueDate, int amountCents) {
    }

    record FamilySignUpConditions(boolean open, String closedReason, LocalDate until, int priceCents,
                                  List<FamilyActivityInstalment> instalments, Integer places, Integer freePlaces,
                                  boolean full, String waitlist) {
    }

    record FamilyActivityMember(UUID id, String name, boolean isMe, boolean called, boolean canSignUp, String reason,
                                List<String> whoCanSign, ActivitySignupsController.FamilyActivitySignup signup) {
    }

    record FamilyActivity(UUID id, long version, String type, String status, String title, String description, String whatToBring,
                          boolean allSections, List<NoticesController.NoticeSection> sections, ActivityDates dates, String timeZone,
                          String place, NoticesController.NoticeSender organizer, FamilySignUpConditions signUp,
                          List<FamilyActivityMember> members) {
    }

    record ActivityAuthorization(UUID activityId, UUID versionId, int version, String language, String wording, String text, String sha256,
                                 UUID memberId, String memberName, String memberSurnames, boolean canSign, List<String> whoCanSign) {
    }

    record CalendarLink(boolean active, Instant createdAt) {
    }

    record NewCalendarLink(URI url, Instant createdAt) {
    }

    private final Activities activities;
    private final CalendarLinks links;

    ActivitiesController(Activities activities, CalendarLinks links) {
        this.activities = activities;
        this.links = links;
    }

    @GetMapping(path = "/v1/family/calendar", produces = "application/json")
    FamilyCalendar calendar(@RequestParam LocalDate from, @RequestParam LocalDate to, @RequestParam(required = false) UUID memberId) {
        Activities.Calendar c = activities.calendar(from, to, memberId);
        return new FamilyCalendar(c.timeZone().getId(), c.activities().stream().map(ActivitiesController::inCalendar).toList());
    }

    @GetMapping(path = "/v1/family/activities/{id}", produces = "application/json")
    FamilyActivity view(@PathVariable UUID id) {
        Activities.Shown s = activities.view(id);
        Activities.CalendarActivity a = s.activity();
        Activities.SignUp u = s.signUp();
        return new FamilyActivity(a.id(), a.version(), a.type(), a.status(), a.title(), s.description(), s.whatToBring(), a.allSections(),
                sections(a), ActivityDates.of(a.dates()), s.timeZone().getId(), a.place(),
                s.organizer() == null ? null : new NoticesController.NoticeSender(s.organizer().name(), s.organizer().surnames()),
                u == null ? null : new FamilySignUpConditions(u.closedReason() == null, u.closedReason(), u.until(), u.priceCents(),
                        u.instalments().isEmpty() ? null : u.instalments().stream().map(i -> new FamilyActivityInstalment(i.dueDate(), i.amountCents())).toList(),
                        u.places(), u.freePlaces(), u.full(), u.waitlist()),
                s.members().stream().map(ActivitiesController::member).toList());
    }

    @GetMapping(path = "/v1/family/activities/{id}/authorization", produces = "application/json")
    ActivityAuthorization authorization(@PathVariable UUID id, @RequestParam UUID memberId) {
        Activities.Authorization a = activities.authorization(id, memberId, Language.current());
        return new ActivityAuthorization(a.activityId(), a.versionId(), a.version(), a.language(), a.wording(), a.text(), a.sha256(),
                a.memberId(), a.memberName(), a.memberSurnames(), a.canSign(), a.whoCanSign());
    }

    @GetMapping(path = "/v1/family/calendar-link", produces = "application/json")
    CalendarLink link() {
        return links.mine().map(at -> new CalendarLink(true, at)).orElse(new CalendarLink(false, null));
    }

    @PostMapping(path = "/v1/family/calendar-link", produces = "application/json")
    NewCalendarLink createLink() {
        CalendarLinks.Created c = links.create();
        return new NewCalendarLink(CalendarController.url(c.token()), c.createdAt());
    }

    @DeleteMapping("/v1/family/calendar-link")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeLink() {
        links.revoke();
    }

    private static List<NoticesController.NoticeSection> sections(Activities.CalendarActivity a) {
        return a.sections().stream().map(s -> new NoticesController.NoticeSection(s.id(), s.name(), s.type())).toList();
    }

    private static FamilyCalendarActivity inCalendar(Activities.CalendarActivity a) {
        Activities.CalendarSignUp u = a.signUp();
        return new FamilyCalendarActivity(a.id(), a.version(), a.type(), a.status(), a.title(), a.allSections(), sections(a),
                ActivityDates.of(a.dates()), a.place(), u != null, u == null ? null : new FamilyCalendarSignUp(u.open(), u.until()),
                a.members().stream().map(m -> new FamilyCalendarMember(m.member().id(), m.member().name(), m.member().isMe(),
                        m.canSignUp(), m.signupStatus(), m.authorization())).toList());
    }

    private static FamilyActivityMember member(Activities.Called c) {
        Notices.Member m = c.member();
        return new FamilyActivityMember(m.id(), m.name(), m.isMe(), c.called(), c.canSignUp(), c.reason(), c.whoCanSign(),
                c.signup() == null ? null : ActivitySignupsController.view(c.signup()));
    }
}
