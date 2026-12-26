package app.mikraal.access.internal;

import static app.mikraal.access.api.Relations.COORDINATOR;
import static app.mikraal.access.api.Relations.GROUP;
import static app.mikraal.access.api.Relations.SCOUTER;
import static app.mikraal.access.api.Relations.SECTION;
import static app.mikraal.access.api.Relations.SECRETARY;
import static app.mikraal.access.api.Relations.TREASURY;
import static app.mikraal.access.api.Relations.HOLDER;
import static app.mikraal.access.api.Relations.GUARDIAN;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Terms;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.seed.Seeder;
import app.mikraal.platform.seed.Seed;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.Period;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Seeds accounts, account-person links and the permission relations (positions, sections, guardians and
 * holders). Idempotent.
 */
@Component
@Profile("local")
class AccessSeeder implements Seeder {

    private final ModuleDb db;
    private final Permissions permissions;
    private final Clock clock;

    private final Terms terms;

    AccessSeeder(@Qualifier("accessDb") ModuleDb db, Permissions permissions, Clock clock, Terms terms) {
        this.db = db;
        this.permissions = permissions;
        this.clock = clock;
        this.terms = terms;
    }

    @Override
    public int order() {
        return 20;
    }

    @Override
    public void seed(Seed seed) {
        // group/person -> (tenant, person)
        Map<String, UUID[]> people = new HashMap<>();
        Map<String, LocalDate> births = new HashMap<>();
        Map<String, String[]> names = new HashMap<>();
        for (Seed.Node g : seed.list("groups")) {
            for (Seed.Node p : g.list("people")) {
                String key = g.text("key") + "/" + p.text("key");
                names.put(key, new String[] {p.text("name"), p.text("surnames")});
                people.put(key, new UUID[] {g.id("id"), p.id("id")});
                births.put(key, p.date("birth_date"));
            }
        }
        Map<String, UUID> personAccount = new HashMap<>();
        Timestamp now = Timestamp.from(clock.instant());
        for (Seed.Node c : seed.list("accounts")) {
            UUID account = c.id("id");
            db.tx().withoutGroup(() -> db.jdbc()
                    .sql("insert into account (id, idp_subject, created_at) values (?, ?, ?) on conflict (id) do nothing")
                    .params(account, c.text("idp_subject"), now).update());
            // Complete signup (package 02): verified email, adulthood and current terms.
            String[] name = names.get(c.texts("people").get(0));
            CurrentContext.with(Context.ofAccount(account, null), () -> db.tx().withoutGroup(() -> db.jdbc().sql("""
                    insert into account_data (account_id, email, email_verified_at, name, surnames, language,
                                              adult_at, terms_version, terms_accepted_at, updated_at)
                    values (?, ?, ?, ?, ?, 'es-ES', ?, ?, ?, ?) on conflict do nothing""")
                    .params(account, c.text("email"), now, name[0], name[1], now, terms.current().version(),
                            now, now).update()));
            for (String p : c.texts("people")) {
                UUID[] tp = people.get(p);
                personAccount.put(p, account);
                // The link id is derived from account and person so it is stable between runs.
                UUID link = UUID.nameUUIDFromBytes((account + "/" + tp[1]).getBytes(java.nio.charset.StandardCharsets.UTF_8));
                CurrentContext.with(Context.system(tp[0]), () -> db.tx().inGroup(() -> db.jdbc()
                        .sql("insert into account_person (id, tenant_id, account_id, person_id, valid_from) values (?, ?, ?, ?, ?) "
                             + "on conflict (id) do nothing")
                        .params(link, tp[0], account, tp[1], now).update()));
            }
        }
        permissions.grant(tuples(seed, personAccount, births));
    }

    private List<Tuple> tuples(Seed seed, Map<String, UUID> personAccount, Map<String, LocalDate> births) {
        List<Tuple> t = new ArrayList<>();
        LocalDate today = LocalDate.ofInstant(clock.instant(), java.time.ZoneOffset.UTC);
        for (Seed.Node g : seed.list("groups")) {
            String gc = g.text("key");
            FgaObject group = FgaObject.group(g.id("id"));
            Map<String, FgaObject> sections = new HashMap<>();
            for (Seed.Node s : g.list("sections")) {
                FgaObject section = FgaObject.section(s.id("id"));
                sections.put(s.text("key"), section);
                t.add(Tuple.of(group, GROUP, section));
            }
            Map<String, UUID> ids = new HashMap<>();
            g.list("people").forEach(p -> ids.put(p.text("key"), p.id("id")));
            for (Seed.Node p : g.list("memberships")) {
                if (!"member".equals(p.text("role"))) {
                    continue;
                }
                String key = gc + "/" + p.text("person");
                FgaObject member = FgaObject.member(ids.get(p.text("person")));
                if (p.has("to")) {
                    // Package 10: withdrawn; only their record stays in the kraal.
                    t.add(Tuple.of(group, Relations.FORMER_GROUP, member));
                    continue;
                }
                t.add(Tuple.of(group, GROUP, member));
                t.add(Tuple.of(sections.get(p.text("section")), SECTION, member));
                UUID own = personAccount.get(key);
                if (own != null && Period.between(births.get(key), today).getYears() >= 18) {
                    t.add(Tuple.of(FgaObject.account(own), HOLDER, member));
                }
            }
            for (Seed.Node gs : g.list("guardianships")) {
                UUID account = personAccount.get(gc + "/" + gs.text("guardian"));
                if (account == null) {
                    continue;
                }
                FgaObject member = FgaObject.member(ids.get(gs.text("member")));
                t.add(Tuple.of(FgaObject.account(account), GUARDIAN, member));
                for (String right : gs.texts("rights")) {
                    t.add(Tuple.of(FgaObject.account(account), Relations.ofRight(right), member));
                }
            }
            for (Seed.Node c : g.list("positions")) {
                UUID account = personAccount.get(gc + "/" + c.text("person"));
                if (account == null) {
                    continue;
                }
                FgaObject who = FgaObject.account(account);
                switch (c.text("position")) {
                    case "group-coordinator" -> t.add(Tuple.of(who, COORDINATOR, group));
                    case "secretary" -> t.add(Tuple.of(who, SECRETARY, group));
                    case "treasurer" -> t.add(Tuple.of(who, TREASURY, group));
                    case "section-coordinator" -> t.add(Tuple.of(who, COORDINATOR, sections.get(c.text("section"))));
                    case "scouter" -> t.add(Tuple.of(who, SCOUTER, sections.get(c.text("section"))));
                    default -> throw new IllegalStateException("Unknown position in the seed: " + c.text("position"));
                }
            }
        }
        return t;
    }
}
