package app.mikraal.app.bff.family;

import app.mikraal.activities.api.ActivitySignups;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/** Package 12. Signing up for an activity, waiting for a place and cancelling. The rules and permissions are in the module. */
@RestController("familyActivitySignupsController")
class ActivitySignupsController {

    record ActivitySignupItem(UUID id, UUID memberId) {
    }

    record NewActivitySignups(UUID versionId, String language, String wording, String sha256, List<ActivitySignupItem> items) {
    }

    record ActivitySignature(UUID id, UUID versionId, String language, String wording, String sha256) {
    }

    record FamilyActivitySignup(UUID id, UUID activityId, UUID memberId, String status, String authorization, Instant offeredUntil,
                                boolean complete, boolean canCancel) {
    }

    record FamilyActivitySignups(List<FamilyActivitySignup> signups) {
    }

    private final ActivitySignups signups;

    ActivitySignupsController(ActivitySignups signups) {
        this.signups = signups;
    }

    @PostMapping(path = "/v1/family/activities/{id}/signups", consumes = "application/json", produces = "application/json")
    FamilyActivitySignups signUp(@PathVariable UUID id, @RequestBody NewActivitySignups b,
                                 @RequestHeader(name = "X-App-Version", required = false) String appVersion) {
        if (b.items() == null || b.items().stream().anyMatch(Objects::isNull)) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", List.of("items")));
        }
        return new FamilyActivitySignups(signups.signUp(id,
                new ActivitySignups.Shown(b.versionId(), b.language(), b.wording(), b.sha256(), appVersion),
                b.items().stream().map(ActivitySignupsController::item).toList()).stream().map(ActivitySignupsController::view).toList());
    }

    @PostMapping(path = "/v1/family/activities/{id}/waitlist", consumes = "application/json", produces = "application/json")
    FamilyActivitySignup joinWaitlist(@PathVariable UUID id, @RequestBody ActivitySignupItem b) {
        return view(signups.joinWaitlist(id, item(b)));
    }

    @PostMapping(path = "/v1/family/activity-signups/{id}/authorization", consumes = "application/json", produces = "application/json")
    FamilyActivitySignup authorize(@PathVariable UUID id, @RequestBody ActivitySignature b,
                                   @RequestHeader(name = "X-App-Version", required = false) String appVersion) {
        return view(signups.authorize(id, b.id(),
                new ActivitySignups.Shown(b.versionId(), b.language(), b.wording(), b.sha256(), appVersion)));
    }

    @PostMapping(path = "/v1/family/activity-signups/{id}/cancel", produces = "application/json")
    FamilyActivitySignup cancel(@PathVariable UUID id) {
        return view(signups.cancel(id));
    }

    private static ActivitySignups.Item item(ActivitySignupItem i) {
        return new ActivitySignups.Item(i.id(), i.memberId());
    }

    static FamilyActivitySignup view(ActivitySignups.Signup s) {
        return new FamilyActivitySignup(s.id(), s.activityId(), s.memberId(), s.status(), s.authorization(), s.offeredUntil(), s.complete(),
                s.canCancel());
    }
}
