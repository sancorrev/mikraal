package app.mikraal.activities.internal;

import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.seed.Seed;
import app.mikraal.platform.seed.Seeder;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.files.FileStore;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Package 11. A notice already sent in each group and an announcement on its board, with an attachment, and no mailbox
 * connected. Whatever would have been sent is done: nothing leaves.
 */
@Component
@Profile("local")
class ActivitiesSeeder implements Seeder {

    private final ModuleDb db;
    private final FileStore store;
    private final FieldEncryption encryption;
    private final Clock clock;

    ActivitiesSeeder(@Qualifier("activitiesDb") ModuleDb db, FileStore store, FieldEncryption encryption, Clock clock) {
        this.db = db;
        this.store = store;
        this.encryption = encryption;
        this.clock = clock;
    }

    @Override
    public int order() {
        return 30;
    }

    @Override
    public void seed(Seed seed) {
        Map<String, UUID> accounts = new HashMap<>();
        seed.list("accounts").forEach(a -> accounts.put(a.text("key"), a.id("id")));
        for (Seed.Node g : seed.list("groups")) {
            CurrentContext.with(Context.system(g.id("id")), () -> db.tx().inGroup(() -> {
                notices(g, accounts);
                announcements(g, accounts);
            }));
        }
    }

    private void notices(Seed.Node g, Map<String, UUID> accounts) {
        UUID tenant = g.id("id");
        Timestamp now = Timestamp.from(clock.instant());
        Map<String, UUID> people = ids(g.list("people"));
        Map<String, UUID> sections = ids(g.list("sections"));
        for (Seed.Node n : g.list("notices")) {
            UUID id = n.id("id");
            UUID section = sections.get(n.text("section"));
            List<Seed.Node> to = n.list("recipients");
            int created = db.jdbc().sql("""
                    insert into notice (id, tenant_id, section_id, text, sender_account_id, sender_person_id, sent_at, families,
                      recipients, members_not_reached)
                    values (?, ?, ?, ?, ?, ?, ?, 1, ?, 0) on conflict (id) do nothing""")
                    .params(id, tenant, section, n.text("text"), accounts.get(n.text("sender")), people.get(n.text("sender")), now,
                            to.size()).update();
            if (created == 0) {
                continue;
            }
            for (Seed.Node r : to) {
                UUID account = accounts.get(r.text("account"));
                UUID[] members = {people.get(r.text("member"))};
                db.jdbc().sql("""
                        insert into notice_recipient (tenant_id, notice_id, account_id, member_ids, read_at) values (?, ?, ?, ?, ?)""")
                        .params(tenant, id, account, members, r.has("read") ? now : null).update();
                db.jdbc().sql("""
                        insert into notification (id, tenant_id, account_id, kind, dedup_key, reference_id, section_id, member_ids, created_at)
                        values (?, ?, ?, 'notice', ?, ?, ?, ?, ?)""")
                        .params(r.id("notification"), tenant, account, "notice/" + id, id, section, members, now).update();
                db.jdbc().sql("""
                        insert into notification_delivery (tenant_id, notification_id, channel, status, attempts, next_attempt_at, finished_at)
                        values (?, ?, 'email', 'sent', 1, ?, ?)""")
                        .params(tenant, r.id("notification"), now, now).update();
            }
        }
    }

    private void announcements(Seed.Node g, Map<String, UUID> accounts) {
        UUID tenant = g.id("id");
        Timestamp now = Timestamp.from(clock.instant());
        Map<String, UUID> people = ids(g.list("people"));
        Map<String, UUID> sections = ids(g.list("sections"));
        db.jdbc().sql("insert into group_email_account (tenant_id) values (?) on conflict do nothing").param(tenant).update();
        for (Seed.Node a : g.list("announcements")) {
            UUID id = a.id("id");
            boolean all = !a.has("section");
            int created = db.jdbc().sql("""
                    insert into announcement (id, tenant_id, status, title, text, all_sections, section_ids, date, start_time, end_time,
                      place, request_confirmation, author_account_id, author_person_id, created_at, updated_at, published_at, families,
                      recipients, members_not_reached)
                    values (?, ?, 'published', ?, ?, ?, ?, ?::date, ?::time, ?::time, ?, false, ?, ?, ?, ?, ?, 0, 0, 0)
                    on conflict (id) do nothing""")
                    .params(id, tenant, a.text("title"), a.text("text"), all, all ? new UUID[0] : new UUID[] {sections.get(a.text("section"))},
                            a.text("date"), text(a, "start_time"), text(a, "end_time"), text(a, "place"),
                            accounts.get(a.text("author")), people.get(a.text("author")), now, now, now).update();
            if (created == 0) {
                continue;
            }
            Seed.Node file = a.node("file");
            byte[] pdf = "%PDF-1.4\n%Muestra inventada\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
            UUID fileId = file.id("id");
            store.save(AnnouncementFilesJdbc.storedKey(fileId), encryption.encryptBytes(tenant, pdf, AnnouncementFilesJdbc.location(fileId)),
                    "application/octet-stream");
            db.jdbc().sql("""
                    insert into announcement_file (id, tenant_id, account_id, announcement_id, position, status, declared_mime, declared_size,
                      name, mime_type, size, created_at, stored_at)
                    values (?, ?, ?, ?, 0, 'stored', 'application/pdf', ?, ?, 'application/pdf', ?, ?, ?)""")
                    .params(fileId, tenant, accounts.get(a.text("author")), id, pdf.length, file.text("name"), pdf.length, now, now).update();
            for (String reader : a.texts("readers")) {
                db.jdbc().sql("""
                        insert into announcement_reading (tenant_id, announcement_id, account_id, person_id, read_at) values (?, ?, ?, ?, ?)""")
                        .params(tenant, id, accounts.get(reader), people.get(reader), now).update();
            }
        }
    }

    private static String text(Seed.Node n, String key) {
        return n.has(key) ? n.text(key) : null;
    }

    private static Map<String, UUID> ids(List<Seed.Node> nodes) {
        Map<String, UUID> r = new HashMap<>();
        nodes.forEach(n -> r.put(n.text("key"), n.id("id")));
        return r;
    }
}
