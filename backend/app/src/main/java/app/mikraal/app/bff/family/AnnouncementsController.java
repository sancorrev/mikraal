package app.mikraal.app.bff.family;

import app.mikraal.activities.api.Announcements;
import app.mikraal.activities.api.Notices;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 11. The group's board, as a family sees it. Nothing of how many others read or confirmed it, who wrote it nor
 * its reminder: that is the kraal's.
 */
@RestController("familyAnnouncementsController")
class AnnouncementsController {

    record AnnouncementAttachment(UUID id, String name, String mimeType, long size) {
    }

    record AnnouncementCalendar(String title, boolean allDay, LocalDate date, Instant startsAt, Instant endsAt, String timeZone,
                                String place) {
    }

    record FamilyAnnouncement(UUID id, int version, String title, String text, boolean allSections,
                              List<NoticesController.NoticeSection> sections, LocalDate date, boolean pinned, Instant publishedAt,
                              AnnouncementCalendar calendar, List<AnnouncementAttachment> attachments,
                              List<NoticesController.NoticeMember> members, boolean read, boolean confirmationRequested,
                              Instant confirmedAt, boolean changedSinceConfirmed) {
    }

    record FamilyBoard(List<FamilyAnnouncement> pinned, List<FamilyAnnouncement> earlier, int unread, boolean hasMore) {
    }

    record ReadingConfirmation(Integer version) {
    }

    private final Announcements announcements;

    AnnouncementsController(Announcements announcements) {
        this.announcements = announcements;
    }

    @GetMapping(path = "/v1/family/announcements", produces = "application/json")
    FamilyBoard board(@RequestParam(required = false) UUID memberId, @RequestParam(required = false) UUID before) {
        Announcements.Board b = announcements.board(memberId, before);
        return new FamilyBoard(b.pinned().stream().map(AnnouncementsController::view).toList(),
                b.earlier().stream().map(AnnouncementsController::view).toList(), b.unread(), b.hasMore());
    }

    @GetMapping(path = "/v1/family/announcements/{id}", produces = "application/json")
    FamilyAnnouncement view(@PathVariable UUID id) {
        return view(announcements.view(id));
    }

    @PostMapping(path = "/v1/family/announcements/{id}/read", produces = "application/json")
    FamilyAnnouncement markRead(@PathVariable UUID id) {
        return view(announcements.markRead(id));
    }

    @PostMapping(path = "/v1/family/announcements/{id}/confirm", consumes = "application/json", produces = "application/json")
    FamilyAnnouncement confirm(@PathVariable UUID id, @RequestBody ReadingConfirmation body) {
        if (body == null || body.version() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return view(announcements.confirm(id, body.version()));
    }

    @GetMapping(path = "/v1/family/announcements/{id}/attachments/{fileId}/link", produces = "application/json")
    DocumentsController.FileLink link(@PathVariable UUID id, @PathVariable UUID fileId) {
        Announcements.Link l = announcements.familyLink(id, fileId);
        return new DocumentsController.FileLink(DocumentsController.url(l.token()), l.expiresAt());
    }

    private static FamilyAnnouncement view(Announcements.Shown a) {
        Announcements.CalendarEntry c = a.calendar();
        return new FamilyAnnouncement(a.id(), a.version(), a.title(), a.text(), a.allSections(),
                a.sections().stream().map(s -> new NoticesController.NoticeSection(s.id(), s.name(), s.type())).toList(), a.date(),
                a.pinned(), a.publishedAt(),
                new AnnouncementCalendar(c.title(), c.startsAt() == null, c.date(), c.startsAt(), c.endsAt(), c.timeZone(), c.place()),
                a.attachments().stream().map(f -> new AnnouncementAttachment(f.id(), f.name(), f.mimeType(), f.size())).toList(),
                a.members().stream().map((Notices.Member m) -> new NoticesController.NoticeMember(m.id(), m.name(), m.isMe())).toList(),
                a.read(), a.confirmationRequested(), a.confirmedAt(), a.changedSinceConfirmed());
    }
}
