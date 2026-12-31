package app.mikraal.activities.internal;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import app.mikraal.activities.api.NotificationPreferences;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.personaldata.Export;
import app.mikraal.platform.personaldata.ExportScope;
import app.mikraal.platform.personaldata.PersonalDataExporter;

/**
 * Package 14. The sign-ups of each member and, in the copy of the whole family, the notices the account received, what it
 * read of the board, how it wants to be notified and since when each of its phones is registered.
 */
final class ActivitiesExporter implements PersonalDataExporter {

    private static final int MAX_NOTICES = 1000;

    private final ModuleDb db;
    private final NotificationPreferences preferences;

    ActivitiesExporter(ModuleDb db, NotificationPreferences preferences) {
        this.db = db;
        this.preferences = preferences;
    }

    @Override
    public String module() {
        return "activities";
    }

    @Override
    public Set<String> sections() {
        return Set.of("signups", "notices", "board", "notification-preferences", "devices", "calendar-links");
    }

    @Override
    public void export(ExportScope scope, Export out) {
        UUID account = scope.account();
        db.tx().readOnly(() -> {
            for (ExportScope.Person p : scope.with("view")) {
                db.jdbc().sql("""
                        select a.title, a.start_date, s.status, s.origin, s.created_at from activity_signup s join activity a on a.id = s.activity_id
                        where s.member_id = ? order by a.start_date, s.created_at""").param(p.id())
                        .query((rs, n) -> out.add("signups").text("person", p.fullName()).text("activity", rs.getString(1))
                                .date("date", rs.getObject(2, LocalDate.class)).code("signupStatus", rs.getString(3)).code("origin", rs.getString(4))
                                .instant("signedUpAt", instant(rs.getTimestamp(5)))).list();
            }
            if (scope.wholeFamily()) {
                db.jdbc().sql("""
                        select n.sent_at, n.text, r.read_at from notice_recipient r join notice n on n.id = r.notice_id
                        where r.account_id = ? and n.deleted_at is null order by n.sent_at desc limit ?""").params(account, MAX_NOTICES)
                        .query((rs, n) -> out.add("notices").instant("sentAt", instant(rs.getTimestamp(1))).text("text", rs.getString(2))
                                .instant("readAt", instant(rs.getTimestamp(3)))).list();
                db.jdbc().sql("""
                        select a.title, r.read_at, r.confirmed_at from announcement_reading r join announcement a on a.id = r.announcement_id
                        where r.account_id = ? order by r.read_at desc""").param(account)
                        .query((rs, n) -> out.add("board").text("announcement", rs.getString(1)).instant("readAt", instant(rs.getTimestamp(2)))
                                .instant("confirmedAt", instant(rs.getTimestamp(3)))).list();
            }
            return null;
        });
        if (!scope.wholeFamily()) {
            return;
        }
        for (NotificationPreferences.Preference p : preferences.mine()) {
            out.add("notification-preferences").code("notification", p.type()).yesNo("push", p.push()).yesNo("email", p.email());
        }
        UUID tenant = CurrentContext.tenantRequired();
        CurrentContext.with(Context.ofAccount(account, null), () -> db.tx().withoutGroup(() -> {
            dates("select registered_at from device order by registered_at", List.of(), "devices", out);
            dates("select created_at from calendar_link where account_id = ? and tenant_id = ?", List.of(account, tenant), "calendar-links", out);
            return null;
        }));
    }

    private void dates(String sql, List<Object> params, String section, Export out) {
        db.jdbc().sql(sql).params(params).query((rs, n) -> out.add(section).instant("from", instant(rs.getTimestamp(1)))).list();
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
