package app.mikraal.activities.internal;

import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.seed.Seed;
import app.mikraal.platform.seed.Seeder;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Package 11. A notice already sent in each group, with its recipients. Its notifications are done: nothing leaves. */
@Component
@Profile("local")
class ActivitiesSeeder implements Seeder {

    private final ModuleDb db;
    private final Clock clock;

    ActivitiesSeeder(@Qualifier("activitiesDb") ModuleDb db, Clock clock) {
        this.db = db;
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
            CurrentContext.with(Context.system(g.id("id")), () -> db.tx().inGroup(() -> notices(g, accounts)));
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

    private static Map<String, UUID> ids(List<Seed.Node> nodes) {
        Map<String, UUID> r = new HashMap<>();
        nodes.forEach(n -> r.put(n.text("key"), n.id("id")));
        return r;
    }
}
