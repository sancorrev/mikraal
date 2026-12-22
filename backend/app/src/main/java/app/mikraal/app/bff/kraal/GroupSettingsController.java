package app.mikraal.app.bff.kraal;

import app.mikraal.groups.api.EnrollmentSettings;
import app.mikraal.groups.api.PublicGroups;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 04. The group's enrollment settings: visibility, enrollment period, caps per section and the link or QR,
 * with a preview of the public profile. It only adapts; only group coordination may use it, checked in the module.
 */
@RestController
class GroupSettingsController {

    private static final Set<String> VISIBILITIES = java.util.Collections.unmodifiableSet(new java.util.HashSet<>(java.util.List.of("link_only", "searchable")));

    record GroupLink(String code, String url, Instant createdAt) {
    }

    record PublicSection(String type, String name, int minAge, int maxAge) {
    }

    record KraalPublicProfile(UUID id, String name, String town, boolean enrollmentOpen, String roundName,
                              List<PublicSection> sections) {
    }

    record GroupSettings(boolean verified, String visibility, boolean enrollmentOpen, boolean askSchool, GroupLink link,
                         List<EnrollmentInboxController.SectionOccupancy> sections, KraalPublicProfile preview) {
    }

    record SectionCapacity(UUID sectionId, Integer capacity) {
    }

    record SettingsChange(String visibility, Boolean enrollmentOpen, Boolean askSchool, List<SectionCapacity> capacities) {
    }

    private final EnrollmentSettings settings;

    GroupSettingsController(EnrollmentSettings settings) {
        this.settings = settings;
    }

    @GetMapping(path = "/v1/kraal/settings", produces = "application/json")
    GroupSettings view() {
        return view(settings.view());
    }

    @PutMapping(path = "/v1/kraal/settings", consumes = "application/json", produces = "application/json")
    GroupSettings change(@RequestBody SettingsChange c) {
        if (c == null || !VISIBILITIES.contains(c.visibility()) || c.enrollmentOpen() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        List<EnrollmentSettings.Capacity> capacities = c.capacities() == null ? List.of() : c.capacities().stream()
                .map(x -> {
                    if (x == null || x.sectionId() == null || (x.capacity() != null && (x.capacity() < 0 || x.capacity() > 500))) {
                        throw new BusinessError("invalid-request", 400);
                    }
                    return new EnrollmentSettings.Capacity(x.sectionId(), x.capacity());
                }).toList();
        return view(settings.change(c.visibility(), c.enrollmentOpen(), c.askSchool(), capacities));
    }

    @PostMapping(path = "/v1/kraal/settings/link", produces = "application/json")
    GroupSettings renewLink() {
        return view(settings.renewLink());
    }

    private static GroupSettings view(EnrollmentSettings.Settings s) {
        PublicGroups.PublicProfile p = s.preview();
        return new GroupSettings(s.verified(), s.visibility(), s.enrollmentOpen(), s.askSchool(),
                new GroupLink(s.link().code(), s.link().url(), s.link().createdAt()),
                s.sections().stream().map(EnrollmentInboxController::occupancy).toList(),
                new KraalPublicProfile(p.id(), p.name(), p.town(), p.enrollmentOpen(), p.roundName(),
                        p.sections().stream().map(x -> new PublicSection(x.type(), x.name(), x.minAge(), x.maxAge())).toList()));
    }
}
