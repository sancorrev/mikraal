package app.mikraal.app.bff.kraal;

import app.mikraal.activities.api.Announcements;
import app.mikraal.activities.api.Notices;
import app.mikraal.platform.errors.BusinessError;
import java.net.URI;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Package 11. Writing on the group's board and following it. The rules and permissions are in the module. */
@RestController("kraalAnnouncementsController")
class AnnouncementsController {

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");
    private static final List<String> STATUSES = List.of(Announcements.DRAFT, Announcements.SCHEDULED, Announcements.PUBLISHED,
            Announcements.WITHDRAWN);

    record AnnouncementAttachment(UUID id, String name, String mimeType, long size) {
    }

    /** The same body to create it (with {@code id}) and to edit it (with {@code version}). */
    record AnnouncementBody(UUID id, Long version, String title, String text, Boolean allSections, List<UUID> sectionIds, LocalDate date,
                            String startTime, String endTime, String place, Boolean requestConfirmation, LocalDate reminderOn,
                            List<UUID> fileIds) {
    }

    record AnnouncementPublication(Long version, String publishAt) {
    }

    record KraalAnnouncement(UUID id, long version, String status, String title, String text, boolean allSections,
                             List<NoticesController.NoticeSection> sections, LocalDate date, String startTime, String endTime,
                             String place, boolean pinned, boolean requestConfirmation, LocalDate reminderOn, Instant reminderSentAt,
                             String publishAt, Instant publishedAt, Instant withdrawnAt, NoticesController.NoticeSender author,
                             List<AnnouncementAttachment> attachments) {
    }

    record AnnouncementWritesFor(boolean allSections, List<NoticesController.NoticeSection> sections) {
    }

    record KraalAnnouncements(List<KraalAnnouncement> announcements, boolean hasMore, AnnouncementWritesFor writesFor) {
    }

    record AnnouncementAudience(int families, int recipients, int membersNotReached) {
    }

    record AnnouncementFollowUp(int delivered, int undelivered, int inProgress, int read, int confirmed) {
    }

    record AnnouncementConfirmation(NoticesController.NoticeSender person, Instant confirmedAt, boolean changedSince) {
    }

    record KraalAnnouncementDetail(KraalAnnouncement announcement, AnnouncementAudience audience, AnnouncementFollowUp followUp,
                                   List<AnnouncementConfirmation> confirmations) {
    }

    record NewAnnouncementFile(UUID id, String mimeType, Long size, String name) {
    }

    record AnnouncementFileUpload(UUID id, URI uploadUrl, String method, Map<String, String> headers, Instant expiresAt) {
    }

    private final Announcements announcements;

    AnnouncementsController(Announcements announcements) {
        this.announcements = announcements;
    }

    @GetMapping(path = "/v1/kraal/announcements", produces = "application/json")
    KraalAnnouncements list(@RequestParam(required = false) String status, @RequestParam(required = false) UUID before) {
        if (status != null && !STATUSES.contains(status)) {
            throw invalid("status");
        }
        Announcements.ManagedPage p = announcements.list(status, before);
        return new KraalAnnouncements(p.announcements().stream().map(AnnouncementsController::view).toList(), p.hasMore(),
                new AnnouncementWritesFor(p.writesFor().allSections(), p.writesFor().sections().stream().map(NoticesController::section).toList()));
    }

    @PostMapping(path = "/v1/kraal/announcements", consumes = "application/json", produces = "application/json")
    KraalAnnouncement create(@RequestBody AnnouncementBody body) {
        Announcements.Content c = content(body);
        return view(announcements.create(body.id(), c));
    }

    @GetMapping(path = "/v1/kraal/announcements/{id}", produces = "application/json")
    KraalAnnouncementDetail detail(@PathVariable UUID id) {
        Announcements.Detail d = announcements.detail(id);
        Announcements.FollowUp f = d.followUp();
        return new KraalAnnouncementDetail(view(d.announcement()),
                new AnnouncementAudience(d.audience().families(), d.audience().recipients(), d.audience().membersNotReached()),
                new AnnouncementFollowUp(f.delivered(), f.undelivered(), f.inProgress(), f.read(), f.confirmed()),
                d.confirmations().stream().map(c -> new AnnouncementConfirmation(sender(c.person()), c.confirmedAt(), c.changedSince())).toList());
    }

    @PutMapping(path = "/v1/kraal/announcements/{id}", consumes = "application/json", produces = "application/json")
    KraalAnnouncement edit(@PathVariable UUID id, @RequestBody AnnouncementBody body) {
        Announcements.Content c = content(body);
        return view(announcements.edit(id, version(body.version()), c));
    }

    @PostMapping(path = "/v1/kraal/announcements/{id}/publish", consumes = "application/json", produces = "application/json")
    KraalAnnouncement publish(@PathVariable UUID id, @RequestBody AnnouncementPublication body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        LocalDateTime at;
        try {
            at = body.publishAt() == null ? null : LocalDateTime.parse(body.publishAt(), LOCAL);
        } catch (DateTimeException e) {
            throw invalid("publishAt");
        }
        return view(announcements.publish(id, version(body.version()), at));
    }

    @PostMapping(path = "/v1/kraal/announcements/{id}/withdraw", produces = "application/json")
    KraalAnnouncement withdraw(@PathVariable UUID id) {
        return view(announcements.withdraw(id));
    }

    @GetMapping(path = "/v1/kraal/announcements/{id}/attachments/{fileId}/link", produces = "application/json")
    DocumentReviewController.FileLink link(@PathVariable UUID id, @PathVariable UUID fileId) {
        Announcements.Link l = announcements.kraalLink(id, fileId);
        return new DocumentReviewController.FileLink(DocumentReviewController.url(l.token()), l.expiresAt());
    }

    @PostMapping(path = "/v1/kraal/announcement-files", consumes = "application/json", produces = "application/json")
    AnnouncementFileUpload startUpload(@RequestBody NewAnnouncementFile body) {
        if (body == null || body.size() == null || (body.name() != null && body.name().length() > 255)) {
            throw new BusinessError("invalid-request", 400);
        }
        Announcements.Upload u = announcements.startUpload(body.id(), body.mimeType(), body.size(), body.name());
        return new AnnouncementFileUpload(u.id(), u.uploadUrl(), "PUT", u.headers(), u.expiresAt());
    }

    // --- mapping ---

    private static BusinessError invalid(String field) {
        return new BusinessError("invalid-request", 400, Map.of("fields", List.of(field)));
    }

    private static long version(Long version) {
        return Objects.requireNonNullElseGet(version, () -> {
            throw invalid("version");
        });
    }

    private static Announcements.Content content(AnnouncementBody b) {
        if (b == null) {
            throw new BusinessError("invalid-request", 400);
        }
        if (b.allSections() == null) {
            throw invalid("allSections");
        }
        return new Announcements.Content(b.title(), b.text(), b.allSections(), b.sectionIds(), b.date(), time("startTime", b.startTime()),
                time("endTime", b.endTime()), b.place(), Boolean.TRUE.equals(b.requestConfirmation()), b.reminderOn(), b.fileIds());
    }

    private static LocalTime time(String field, String value) {
        try {
            return value == null ? null : LocalTime.parse(value, TIME);
        } catch (DateTimeException e) {
            throw invalid(field);
        }
    }

    private static NoticesController.NoticeSender sender(Notices.Sender s) {
        return s == null ? null : new NoticesController.NoticeSender(s.name(), s.surnames());
    }

    private static KraalAnnouncement view(Announcements.Managed a) {
        Announcements.Content c = a.content();
        return new KraalAnnouncement(a.id(), a.version(), a.status(), c.title(), c.text(), c.allSections(),
                a.sections().stream().map(NoticesController::section).toList(), c.date(),
                c.startTime() == null ? null : TIME.format(c.startTime()), c.endTime() == null ? null : TIME.format(c.endTime()), c.place(),
                a.pinned(), c.requestConfirmation(), c.reminderOn(), a.reminderSentAt(),
                a.publishAt() == null ? null : LOCAL.format(a.publishAt()), a.publishedAt(), a.withdrawnAt(), sender(a.author()),
                a.attachments().stream().map(f -> new AnnouncementAttachment(f.id(), f.name(), f.mimeType(), f.size())).toList());
    }
}
