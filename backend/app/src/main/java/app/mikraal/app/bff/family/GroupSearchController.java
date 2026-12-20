package app.mikraal.app.bff.family;

import app.mikraal.groups.api.PublicGroups;
import app.mikraal.platform.errors.BusinessError;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 04. Finding a group from the family app: search, public profile, link or QR and "I'm already in this
 * group". It only adapts; the rules (visibility, verification, limits) live in the groups module. The public
 * profile type has exactly the public fields, and a test pins them.
 */
@RestController
class GroupSearchController {

    record PublicSection(String type, String name, int minAge, int maxAge) {
    }

    record GroupPublicProfile(UUID id, String name, String town, boolean enrollmentOpen, String roundName,
                              List<PublicSection> sections) {
    }

    record GroupsFound(List<GroupPublicProfile> groups, int page, boolean hasMore) {
    }

    record LinkRequest(UUID id, UUID groupId, String linkCode, String name, String surnames, LocalDate birthDate) {
    }

    record LinkRequestReceived(UUID id) {
    }

    private final PublicGroups groups;

    GroupSearchController(PublicGroups groups) {
        this.groups = groups;
    }

    @GetMapping(path = "/v1/family/groups", produces = "application/json")
    GroupsFound search(@RequestParam(required = false) String text, @RequestParam(defaultValue = "1") int page) {
        if (text == null) {
            throw new BusinessError("invalid-request", 400);
        }
        PublicGroups.Page p = groups.search(text, page);
        return new GroupsFound(p.groups().stream().map(GroupSearchController::profile).toList(), p.page(), p.hasMore());
    }

    @GetMapping(path = "/v1/family/groups/{id}/public", produces = "application/json")
    GroupPublicProfile publicProfile(@PathVariable UUID id) {
        return profile(groups.details(id));
    }

    @GetMapping(path = "/v1/family/links/{code}", produces = "application/json")
    GroupPublicProfile link(@PathVariable String code) {
        if (code.length() < 16 || code.length() > 64) {
            throw new BusinessError("not-found", 404);
        }
        return profile(groups.byLink(code));
    }

    @PostMapping(path = "/v1/family/link-requests", consumes = "application/json", produces = "application/json")
    ResponseEntity<LinkRequestReceived> requestLink(@RequestBody LinkRequest r) {
        if (r == null || r.id() == null || r.groupId() == null || (r.linkCode() != null && r.linkCode().length() > 64)) {
            throw new BusinessError("invalid-request", 400);
        }
        UUID id = groups.requestLink(new PublicGroups.LinkRequest(r.id(), r.groupId(), r.linkCode(), r.name(), r.surnames(),
                r.birthDate()));
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(new LinkRequestReceived(id));
    }

    private static GroupPublicProfile profile(PublicGroups.PublicProfile p) {
        return new GroupPublicProfile(p.id(), p.name(), p.town(), p.enrollmentOpen(), p.roundName(),
                p.sections().stream().map(s -> new PublicSection(s.type(), s.name(), s.minAge(), s.maxAge())).toList());
    }
}
