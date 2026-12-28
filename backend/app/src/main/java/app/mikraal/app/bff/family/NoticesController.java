package app.mikraal.app.bff.family;

import app.mikraal.activities.api.Devices;
import app.mikraal.activities.api.Notices;
import app.mikraal.activities.api.NotificationPreferences;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 11. The notices the family received and the browsers it receives push on. Nothing of how many others received
 * or read them: that is the kraal's.
 */
@RestController("familyNoticesController")
class NoticesController {

    record NoticeSection(UUID id, String name, String type) {
    }

    record NoticeSender(String name, String surnames) {
    }

    record NoticeMember(UUID id, String name, boolean isMe) {
    }

    record FamilyNotice(UUID id, NoticeSection section, String text, NoticeSender sender, Instant sentAt, boolean read,
                        List<NoticeMember> members) {
    }

    record FamilyNotices(List<FamilyNotice> notices, int unread, boolean hasMore) {
    }

    record PushKeys(String p256dh, String auth) {
    }

    record DeviceRegistration(String endpoint, PushKeys keys) {
    }

    record NotificationPreference(String type, boolean push, boolean email, boolean canSilence) {
    }

    record PreferencesView(List<NotificationPreference> preferences) {
    }

    record NotificationChoice(String type, Boolean push, Boolean email) {
    }

    record PreferencesChange(List<NotificationChoice> preferences) {
    }

    private final Notices notices;
    private final Devices devices;
    private final NotificationPreferences preferences;

    NoticesController(Notices notices, Devices devices, NotificationPreferences preferences) {
        this.notices = notices;
        this.devices = devices;
        this.preferences = preferences;
    }

    @GetMapping(path = "/v1/family/notices", produces = "application/json")
    FamilyNotices list(@RequestParam(required = false) UUID memberId, @RequestParam(required = false) UUID before) {
        Notices.ReceivedPage p = notices.received(memberId, before);
        return new FamilyNotices(p.notices().stream().map(NoticesController::view).toList(), p.unread(), p.hasMore());
    }

    @GetMapping(path = "/v1/family/notices/{id}", produces = "application/json")
    FamilyNotice view(@PathVariable UUID id) {
        return view(notices.received(id));
    }

    @PostMapping(path = "/v1/family/notices/{id}/read", produces = "application/json")
    FamilyNotice markRead(@PathVariable UUID id) {
        return view(notices.markRead(id));
    }

    @PutMapping(path = "/v1/family/devices/{id}", consumes = "application/json")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void register(@PathVariable UUID id, @RequestBody DeviceRegistration body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        PushKeys keys = body.keys() == null ? new PushKeys(null, null) : body.keys();
        devices.register(id, body.endpoint(), keys.p256dh(), keys.auth());
    }

    @DeleteMapping("/v1/family/devices/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@PathVariable UUID id) {
        devices.remove(id);
    }

    @GetMapping(path = "/v1/family/notification-preferences", produces = "application/json")
    PreferencesView preferences() {
        return preferences(preferences.mine());
    }

    @PutMapping(path = "/v1/family/notification-preferences", consumes = "application/json", produces = "application/json")
    PreferencesView changePreferences(@RequestBody PreferencesChange body) {
        return preferences(preferences.change(body == null || body.preferences() == null ? null : body.preferences().stream()
                .map(c -> c == null ? null : new NotificationPreferences.Choice(c.type(), c.push(), c.email())).toList()));
    }

    private static PreferencesView preferences(List<NotificationPreferences.Preference> p) {
        return new PreferencesView(p.stream()
                .map(x -> new NotificationPreference(x.type(), x.push(), x.email(), x.canSilence())).toList());
    }

    private static FamilyNotice view(Notices.Received n) {
        return new FamilyNotice(n.id(), new NoticeSection(n.section().id(), n.section().name(), n.section().type()), n.text(),
                n.sender() == null ? null : new NoticeSender(n.sender().name(), n.sender().surnames()), n.sentAt(), n.read(),
                n.members().stream().map(m -> new NoticeMember(m.id(), m.name(), m.isMe())).toList());
    }
}
