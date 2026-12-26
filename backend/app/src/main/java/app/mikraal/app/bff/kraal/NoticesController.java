package app.mikraal.app.bff.kraal;

import app.mikraal.activities.api.Notices;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Package 11. Send a notice to a section and follow it, in totals. The rules and permissions are in the module. */
@RestController("kraalNoticesController")
class NoticesController {

    record NoticeSection(UUID id, String name, String type) {
    }

    record NoticeSender(String name, String surnames) {
    }

    record NoticeAudience(NoticeSection section, int families, int recipients, int membersNotReached) {
    }

    record NoticeAudiences(List<NoticeAudience> sections) {
    }

    record NewNotice(UUID id, UUID sectionId, String text) {
    }

    record KraalNotice(UUID id, NoticeSection section, String text, NoticeSender sender, Instant sentAt, int families,
                       int recipients, int membersNotReached, int delivered, int undelivered, int inProgress, int read) {
    }

    record KraalNotices(List<KraalNotice> notices, boolean hasMore) {
    }

    private final Notices notices;

    NoticesController(Notices notices) {
        this.notices = notices;
    }

    @GetMapping(path = "/v1/kraal/notice-audiences", produces = "application/json")
    NoticeAudiences audiences() {
        return new NoticeAudiences(notices.audiences().stream().map(a -> new NoticeAudience(section(a.section()), a.families(),
                a.recipients(), a.membersNotReached())).toList());
    }

    @PostMapping(path = "/v1/kraal/notices", consumes = "application/json", produces = "application/json")
    KraalNotice send(@RequestBody NewNotice body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return view(notices.send(new Notices.NewNotice(body.id(), body.sectionId(), body.text())));
    }

    @GetMapping(path = "/v1/kraal/notices", produces = "application/json")
    KraalNotices list(@RequestParam(required = false) UUID before) {
        Notices.SentPage p = notices.sentBefore(before);
        return new KraalNotices(p.notices().stream().map(NoticesController::view).toList(), p.hasMore());
    }

    @GetMapping(path = "/v1/kraal/notices/{id}", produces = "application/json")
    KraalNotice view(@PathVariable UUID id) {
        return view(notices.sent(id));
    }

    private static NoticeSection section(Notices.Section s) {
        return new NoticeSection(s.id(), s.name(), s.type());
    }

    private static KraalNotice view(Notices.Sent n) {
        return new KraalNotice(n.id(), section(n.section()), n.text(),
                n.sender() == null ? null : new NoticeSender(n.sender().name(), n.sender().surnames()), n.sentAt(),
                n.audience().families(), n.audience().recipients(), n.audience().membersNotReached(), n.delivered(),
                n.undelivered(), n.inProgress(), n.read());
    }
}
