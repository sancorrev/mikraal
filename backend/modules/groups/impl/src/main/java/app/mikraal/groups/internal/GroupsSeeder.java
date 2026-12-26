package app.mikraal.groups.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.seed.Seeder;
import app.mikraal.platform.seed.Seed;
import java.sql.Timestamp;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Seeds groups, sections, rounds, people, memberships, guardianships, positions and enrollments. Idempotent. */
@Component
@Profile("local")
class GroupsSeeder implements Seeder {

    private final ModuleDb db;
    private final Clock clock;

    private final PublicProfiles records;
    private final JsonMapper json;

    private final FileStore files;
    private final FieldEncryption encryption;

    private final ConsentTexts consents;

    GroupsSeeder(@Qualifier("groupsDb") ModuleDb db, Clock clock, PublicProfiles records, JsonMapper json,
                 FileStore files, FieldEncryption encryption, ConsentTexts consents) {
        this.consents = consents;
        this.files = files;
        this.encryption = encryption;
        this.db = db;
        this.clock = clock;
        this.records = records;
        this.json = json;
    }

    @Override
    public int order() {
        return 10;
    }

    @Override
    public void seed(Seed seed) {
        for (Seed.Node g : seed.list("groups")) {
            UUID tenant = g.id("id");
            ZoneId zone = ZoneId.of(g.text("time_zone"));
            db.tx().withoutGroup(() -> db.jdbc()
                    .sql("insert into scout_group (id, name, time_zone, province, created_at, town, verified, visibility,"
                         + " enrollment_open, ask_school) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do update set"
                         + " town = excluded.town, verified = excluded.verified,"
                         + " visibility = excluded.visibility, enrollment_open = excluded.enrollment_open,"
                         + " ask_school = excluded.ask_school")
                    .params(tenant, g.text("name"), zone.getId(), g.textOr("province", null), now(),
                            g.textOr("town", null), Boolean.parseBoolean(g.textOr("verified", "false")),
                            g.textOr("visibility", "link_only"), Boolean.parseBoolean(g.textOr("enrollment_open", "false")),
                            Boolean.parseBoolean(g.textOr("ask_school", "false")))
                    .update());
            CurrentContext.with(Context.system(tenant), () -> db.tx().inGroup(() -> {
                seedGroup(g, tenant, zone);
                seedHolders(seed, g, tenant, zone);
                seedInvitations(seed, g, tenant);
                seedEnrollments(seed, g, tenant);
                records.refresh();
                records.currentLink();
            }));
        }
    }

    private void seedGroup(Seed.Node g, UUID tenant, ZoneId zone) {
        Map<String, UUID> sections = new HashMap<>();
        for (Seed.Node s : g.list("sections")) {
            sections.put(s.text("key"), s.id("id"));
            db.jdbc().sql("insert into section (id, tenant_id, type, name, min_age, max_age) values (?, ?, ?, ?, ?, ?) "
                          + "on conflict (id) do nothing")
                    .params(s.id("id"), tenant, s.text("key"), s.text("name"), s.integer("min_age"), s.integer("max_age"))
                    .update();
        }
        Map<String, UUID> rounds = new HashMap<>();
        for (Seed.Node r : g.list("rounds")) {
            rounds.put(r.text("key"), r.id("id"));
            db.jdbc().sql("insert into round (id, tenant_id, name, valid_from, valid_to, status) values (?, ?, ?, ?, ?, ?) "
                          + "on conflict (id) do nothing")
                    .params(r.id("id"), tenant, r.text("name"), r.date("from"), r.date("to"), r.text("status"))
                    .update();
        }
        Map<String, UUID> people = new HashMap<>();
        for (Seed.Node p : g.list("people")) {
            people.put(p.text("key"), p.id("id"));
            db.jdbc().sql("""
                          insert into person (id, tenant_id, name, surnames, birth_date, created_at, updated_at)
                          values (?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(p.id("id"), tenant, p.text("name"), p.text("surnames"), p.date("birth_date"),
                            now(), now())
                    .update();
            // Package 08: address, own phone and school, only where the seed has them and the person has none yet.
            if (p.has("address_line")) {
                db.jdbc().sql("""
                              update person set address_line = ?, postal_code = ?, municipality = ?, province = ?
                              where id = ? and address_line is null""")
                        .params(p.text("address_line"), p.text("postal_code"), p.text("municipality"),
                                p.textOr("province", null), p.id("id"))
                        .update();
            }
            if (p.has("phone")) {
                db.jdbc().sql("update person set phone = ? where id = ? and phone is null").params(p.text("phone"), p.id("id")).update();
            }
            if (p.has("school")) {
                db.jdbc().sql("update person set school = ? where id = ? and school is null").params(p.text("school"), p.id("id")).update();
            }
        }
        for (Seed.Node p : g.list("memberships")) {
            db.jdbc().sql("""
                          insert into membership (id, tenant_id, person_id, section_id, round_id, role, valid_from, valid_to)
                          values (?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(p.id("id"), tenant, people.get(p.text("person")), sections.get(p.text("section")),
                            rounds.get(p.text("round")), p.text("role"), home(p.date("from"), zone),
                            p.has("to") ? home(p.date("to"), zone) : null)
                    .update();
        }
        for (Seed.Node t : g.list("guardianships")) {
            Timestamp from = home(t.date("from"), zone);
            db.jdbc().sql("""
                          insert into guardianship (id, tenant_id, guardian_id, member_id, relationship, contact_order, valid_from)
                          values (?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(t.id("id"), tenant, people.get(t.text("guardian")), people.get(t.text("member")),
                            t.textOr("relationship", null), t.has("order") ? t.integer("order") : null, from)
                    .update();
            // Initial rights (package 03): id derived from the guardianship so it is stable between runs.
            UUID rights = UUID.nameUUIDFromBytes((t.id("id") + "/registration").getBytes(java.nio.charset.StandardCharsets.UTF_8));
            db.jdbc().sql("""
                          insert into guardian_rights (id, tenant_id, guardianship_id, rights, origin, valid_from)
                          values (?, ?, ?, ?, 'signup', ?) on conflict (id) do nothing""")
                    .params(rights, tenant, t.id("id"), t.texts("rights").toArray(String[]::new), from)
                    .update();
        }
        for (Seed.Node c : g.list("positions")) {
            UUID section = c.has("section") ? sections.get(c.text("section")) : null;
            db.jdbc().sql("insert into position (id, tenant_id, person_id, type, section_id, valid_from) values (?, ?, ?, ?, ?, ?) "
                          + "on conflict (id) do nothing")
                    .params(c.id("id"), tenant, people.get(c.text("person")), c.text("position"), section,
                            home(c.date("from"), zone))
                    .update();
        }
    }

    /** Package 03: an account linked to its own member record, aged 18 or more, is its holder. */
    private void seedHolders(Seed seed, Seed.Node g, UUID tenant, ZoneId zone) {
        Map<String, Seed.Node> people = new HashMap<>();
        g.list("people").forEach(p -> people.put(p.text("key"), p));
        java.util.Set<String> members = new java.util.HashSet<>();
        g.list("memberships").stream().filter(p -> "member".equals(p.text("role"))).forEach(p -> members.add(p.text("person")));
        LocalDate today = LocalDate.ofInstant(clock.instant(), zone);
        for (Seed.Node c : seed.list("accounts")) {
            for (String key : c.texts("people")) {
                String[] gp = key.split("/");
                if (!gp[0].equals(g.text("key")) || !members.contains(gp[1])) {
                    continue;
                }
                Seed.Node p = people.get(gp[1]);
                if (java.time.Period.between(p.date("birth_date"), today).getYears() < 18) {
                    continue;
                }
                UUID id = UUID.nameUUIDFromBytes((c.id("id") + "/holder/" + p.id("id")).getBytes(java.nio.charset.StandardCharsets.UTF_8));
                db.jdbc().sql("""
                              insert into holdership (id, tenant_id, person_id, account_id, valid_from) values (?, ?, ?, ?, ?)
                              on conflict do nothing""")
                        .params(id, tenant, p.id("id"), c.id("id"), now()).update();
            }
        }
    }

    /** Package 03: pending invitations (with their inbox entry) and comings of age already reached. */
    private void seedInvitations(Seed seed, Seed.Node g, UUID tenant) {
        Map<String, UUID> people = new HashMap<>();
        g.list("people").forEach(p -> people.put(p.text("key"), p.id("id")));
        UUID actor = seed.list("accounts").get(0).id("id");
        if (g.has("invitations")) {
            for (Seed.Node i : g.list("invitations")) {
                String email = i.text("email").toLowerCase(java.util.Locale.ROOT);
                db.jdbc().sql("""
                              insert into invitation (id, tenant_id, person_id, type, email, status, created_at, expires_at, actor_account_id)
                              values (?, ?, ?, 'guardian', ?, 'submitted', ?, ?, ?) on conflict do nothing""")
                        .params(i.id("id"), tenant, people.get(i.text("person")), email, now(),
                                Timestamp.from(clock.instant().plus(InvitationsJdbc.VALIDITY)), actor)
                        .update();
                db.jdbc().sql("insert into invitation_inbox (invitation_id, tenant_id, email_sha256) values (?, ?, ?) on conflict do nothing")
                        .params(i.id("id"), tenant, InvitationsJdbc.sha256(email)).update();
            }
        }
        // Whoever was already 18 when the seed loaded generates no event: it was already known.
        db.jdbc().sql("""
                      insert into coming_of_age (tenant_id, person_id, reached_at)
                      select distinct p.tenant_id, p.id, cast(? as timestamptz) from person p join membership pe on pe.person_id = p.id
                      where pe.role = 'member' and p.birth_date <= ? on conflict do nothing""")
                .params(now(), java.time.LocalDate.ofInstant(clock.instant(), java.time.ZoneOffset.UTC).minusYears(18)).update();
    }

    /**
     * Package 04: applications already submitted (with their inbox entry), link requests and blocked accounts. The
     * applicant accounts are made up; the ids are fixed so it stays idempotent.
     */
    private void seedEnrollments(Seed seed, Seed.Node g, UUID tenant) {
        Map<String, UUID> sections = new HashMap<>();
        g.list("sections").forEach(s -> sections.put(s.text("key"), s.id("id")));
        UUID round = g.list("rounds").stream().filter(r -> "open".equals(r.text("status"))).findFirst()
                .map(r -> r.id("id")).orElse(null);
        for (Seed.Node e : g.list("enrollments")) {
            Seed.Node t = e.node("guardian");
            String guardians = json.writeValueAsString(java.util.List.of(new app.mikraal.groups.api.Enrollments.EnrolledGuardian(
                    t.text("name"), t.text("surnames"), t.textOr("relationship", null), null, true)));
            db.jdbc().sql("""
                          insert into enrollment_application (id, tenant_id, account_id, applicant_email, for_whom, status, round_id,
                            name, surnames, birth_date, section_id, guardians, created_at, submitted_at, updated_at)
                          values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb), ?, ?, ?) on conflict (id) do nothing""")
                    .params(e.id("id"), tenant, e.id("account"), e.text("applicant_email"), e.text("for_whom"), e.text("status"),
                            round, e.text("name"), e.text("surnames"), e.date("birth_date"), sections.get(e.text("section")),
                            guardians, now(), now(), now())
                    .update();
            db.jdbc().sql("""
                          insert into application_inbox (application_id, tenant_id, account_id, open, created_at)
                          values (?, ?, ?, true, ?) on conflict do nothing""")
                    .params(e.id("id"), tenant, e.id("account"), now()).update();
        }
        for (Seed.Node r : g.list("link_requests")) {
            db.jdbc().sql("""
                          insert into link_request (id, tenant_id, account_id, name, surnames, birth_date, created_at)
                          values (?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(r.id("id"), tenant, r.id("account"), r.text("name"), r.text("surnames"), r.date("birth_date"), now())
                    .update();
            db.jdbc().sql("insert into link_request_inbox (request_id, account_id, created_at) values (?, ?, ?) on conflict do nothing")
                    .params(r.id("id"), r.id("account"), now()).update();
        }
        // Blocked by the group coordinator's account.
        String coordinator = g.text("key") + "/" + g.list("positions").stream()
                .filter(c -> "group-coordinator".equals(c.text("position"))).findFirst().orElseThrow().text("person");
        UUID actor = seed.list("accounts").stream().filter(c -> c.texts("people").contains(coordinator)).findFirst()
                .orElseThrow().id("id");
        for (Seed.Node b : g.list("account_blocks")) {
            db.jdbc().sql("""
                          insert into account_block (tenant_id, account_id, valid_from, actor_account_id) values (?, ?, ?, ?)
                          on conflict do nothing""")
                    .params(tenant, b.id("account"), now(), actor).update();
        }
        // Package 05: initial document types. Changes made from the web are kept (do nothing on conflict).
        for (Seed.Node t : g.list("document_types")) {
            db.jdbc().sql("""
                          insert into document_type (id, tenant_id, key, name, explanation, document_class, category, reviewer,
                            validity, mandatory, created_at, updated_at, answer_kind, requires_signature)
                          values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(t.id("id"), tenant, t.text("key"), t.text("name"), t.text("explanation"), t.textOr("class", "provide"),
                            t.text("category"), t.text("reviewer"), t.text("validity"), Boolean.parseBoolean(t.text("mandatory")),
                            now(), now(), t.textOr("answer_kind", null), t.has("answer_kind"))
                    .update();
            if (t.has("text")) {
                seedText(t);
            }
        }
        seedDocuments(seed, g, tenant, round);
        seedSignatures(seed, g, round);
        seedHealth(seed, g, tenant, round);
        seedDataChanges(seed, g, tenant);
        seedUpdatePeriods(seed, g, tenant);
        seedRoundPlanning(seed, g, tenant);
    }

    /**
     * Package 10: the planned next round of each group, with its caps and who stays in their section, and its renewal
     * open where the seed says so. What the web or Bruno changed afterwards is kept.
     */
    private void seedRoundPlanning(Seed seed, Seed.Node g, UUID tenant) {
        Map<String, UUID> people = new HashMap<>();
        g.list("people").forEach(p -> people.put(p.text("key"), p.id("id")));
        Map<String, UUID> sections = new HashMap<>();
        g.list("sections").forEach(p -> sections.put(p.text("key"), p.id("id")));
        Map<String, UUID> accounts = new HashMap<>();
        seed.list("accounts").forEach(a -> accounts.put(a.text("key"), a.id("id")));
        // Package 10, part 3: somebody who left the group, with their withdrawal already applied.
        for (Seed.Node w : g.list("withdrawals")) {
            Timestamp effective = home(w.date("last_day").plusDays(1),
                    ZoneId.of(g.text("time_zone")));
            db.jdbc().sql("""
                          insert into withdrawal (id, tenant_id, member_id, membership_id, last_day, effective_at, registered_by,
                            registrar_person_id, registered_at, applied_at)
                          values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict do nothing""")
                    .params(w.id("id"), tenant, people.get(w.text("member")), w.id("membership"), w.date("last_day"), effective,
                            accounts.get(w.text("account")), people.get(w.text("registrar")), effective, effective).update();
        }
        for (Seed.Node r : g.list("rounds")) {
            if (!r.has("renewal_deadline")) {
                continue;
            }
            UUID round = r.id("id");
            UUID creator = accounts.get(r.text("created_by"));
            db.jdbc().sql("""
                          update round set renewal_deadline = coalesce(renewal_deadline, ?), created_by = coalesce(created_by, ?),
                            created_at = coalesce(created_at, ?) where id = ?""")
                    .params(r.date("renewal_deadline"), creator, now(), round).update();
            if (r.has("renewal_opened_by")) {
                db.jdbc().sql("""
                              update round set renewal_opened_at = ?, renewal_opened_by = ?, renewal_opener_person_id = ?
                              where id = ? and renewal_opened_at is null""")
                        .params(now(), accounts.get(r.text("renewal_opened_by")), people.get(r.text("renewal_opener")), round)
                        .update();
            }
            db.jdbc().sql("""
                          insert into round_section (tenant_id, round_id, section_id, capacity)
                          select tenant_id, ?, id, null from section on conflict do nothing""")
                    .param(round).update();
            if (r.has("capacities")) {
                r.node("capacities").data().forEach((section, capacity) -> db.jdbc().sql("""
                              update round_section set capacity = ? where round_id = ? and section_id = ? and capacity is null""")
                        .params(Integer.parseInt(capacity.toString()), round, sections.get(section)).update());
            }
            for (String member : r.texts("stays")) {
                db.jdbc().sql("""
                              insert into round_stay (tenant_id, round_id, member_id, stays, set_by, set_at)
                              values (?, ?, ?, true, ?, ?) on conflict do nothing""")
                        .params(tenant, round, people.get(member), creator, now()).update();
            }
            for (String reminded : r.texts("reminders")) {
                db.jdbc().sql("""
                              insert into renewal_reminder (tenant_id, round_id, account_id, day, sent_at)
                              values (?, ?, ?, ?, ?) on conflict do nothing""")
                        .params(tenant, round, accounts.get(reminded), java.time.LocalDate.of(2026, 12, 1),
                                Timestamp.from(java.time.Instant.parse("2026-12-01T10:00:00Z"))).update();
            }
            // Package 10, part 2: renewals a family already started (decision and data), never consents nor health.
            for (Seed.Node n : r.list("renewals")) {
                UUID account = accounts.get(n.text("account"));
                UUID person = people.get(n.text("person"));
                StringBuilder steps = new StringBuilder("{");
                n.node("steps").data().forEach((step, answer) -> steps.append(steps.length() > 1 ? "," : "")
                        .append('"').append(step).append("\":{\"answer\":\"").append(answer).append("\",\"accountId\":\"")
                        .append(account).append("\",\"personId\":\"").append(person).append("\",\"capacity\":\"")
                        .append(n.text("capacity")).append("\",\"at\":\"").append(now().toInstant()).append("\"}"));
                steps.append('}');
                Object decision = n.node("steps").data().get("decision");
                db.jdbc().sql("""
                              insert into renewal (tenant_id, round_id, member_id, status, decision, current_step, steps, version,
                                started_by, started_at, updated_at)
                              values (?, ?, ?, 'in_progress', ?, 'health', ?::jsonb, 1, ?, ?, ?) on conflict do nothing""")
                        .params(tenant, round, people.get(n.text("member")), decision == null ? null : decision.toString(),
                                steps.toString(), account, now(), now()).update();
            }
        }
    }

    /**
     * Package 07: the group's extra fields and health records with made-up content, stored encrypted with the group
     * and round key, signed with the shipped declaration. Idempotent: what the web or Bruno changed is kept.
     */
    /** Package 08: data change requests waiting for the secretary. Only new values, never real data. */
    private void seedDataChanges(Seed seed, Seed.Node g, UUID tenant) {
        Map<String, UUID> people = new HashMap<>();
        g.list("people").forEach(p -> people.put(p.text("key"), p.id("id")));
        for (Seed.Node c : g.list("data_changes")) {
            UUID account = seed.list("accounts").stream().filter(a -> a.text("key").equals(c.text("account"))).findFirst()
                    .orElseThrow().id("id");
            db.jdbc().sql("""
                          insert into member_data_change_request (id, tenant_id, member_id, status, fields, before, proposed,
                            account_id, submitter_person_id, capacity, submitted_at)
                          values (?, ?, ?, 'submitted', ?, '{}'::jsonb, ?::jsonb, ?, ?, 'guardian', ?)
                          on conflict (id) do nothing""")
                    .params(c.id("id"), tenant, people.get(c.text("member")), new String[] {"phone"},
                            json.writeValueAsString(Map.of("phone", c.text("phone"))), account, people.get(c.text("submitter")),
                            now())
                    .update();
        }
    }

    /** Package 08: update periods, with an answer and a reminder. Answers given from Bruno or the app are kept. */
    private void seedUpdatePeriods(Seed seed, Seed.Node g, UUID tenant) {
        Map<String, UUID> people = new HashMap<>();
        g.list("people").forEach(p -> people.put(p.text("key"), p.id("id")));
        Map<String, UUID> sections = new HashMap<>();
        g.list("sections").forEach(p -> sections.put(p.text("key"), p.id("id")));
        Map<String, UUID> accounts = new HashMap<>();
        seed.list("accounts").forEach(a -> accounts.put(a.text("key"), a.id("id")));
        for (Seed.Node u : g.list("update_periods")) {
            db.jdbc().sql("""
                          insert into update_period (id, tenant_id, section_ids, deadline, message, opened_by, opener_person_id, opened_at)
                          values (?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(u.id("id"), tenant, u.texts("sections").stream().map(sections::get).toArray(UUID[]::new),
                            u.date("deadline"), u.text("message"), accounts.get(u.text("account")), people.get(u.text("opener")),
                            now())
                    .update();
            for (Seed.Node c : u.list("confirmations")) {
                db.jdbc().sql("""
                              insert into update_confirmation (tenant_id, period_id, member_id, submission_id, blocks, account_id,
                                confirmer_person_id, capacity, confirmed_at)
                              values (?, ?, ?, ?, ?::jsonb, ?, ?, 'guardian', ?) on conflict do nothing""")
                        .params(tenant, u.id("id"), people.get(c.text("member")), c.id("submission"),
                                "{\"data\":\"unchanged\",\"guardians\":\"unchanged\",\"documents\":\"unchanged\",\"health\":\"unchanged\"}",
                                accounts.get(c.text("account")), people.get(c.text("confirmer")), now())
                        .update();
            }
            for (String r : u.texts("reminders")) {
                db.jdbc().sql("""
                              insert into update_reminder (tenant_id, period_id, account_id, day, sent_at)
                              values (?, ?, ?, ?, ?) on conflict do nothing""")
                        .params(tenant, u.id("id"), accounts.get(r), java.time.LocalDate.of(2026, 12, 1),
                                Timestamp.from(java.time.Instant.parse("2026-12-01T10:00:00Z")))
                        .update();
            }
        }
    }

    private void seedHealth(Seed seed, Seed.Node g, UUID tenant, UUID round) {
        if (round == null) {
            return;
        }
        int position = 0;
        for (Seed.Node f : g.list("health_form")) {
            db.jdbc().sql("""
                          insert into health_form_field (id, tenant_id, label, kind, position, created_at)
                          values (?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(f.id("id"), tenant, f.text("label"), f.text("kind"), position++, now()).update();
        }
        Map<String, UUID> people = new HashMap<>();
        g.list("people").forEach(p -> people.put(p.text("key"), p.id("id")));
        String body = consents.healthDeclaration().texts().stream().filter(w -> w.language().equals("es-ES")).findFirst()
                .orElseThrow().guardian();
        for (Seed.Node h : g.list("health_records")) {
            UUID id = h.id("id");
            UUID member = people.get(h.text("member"));
            UUID account = seed.list("accounts").stream().filter(c -> c.text("key").equals(h.text("account"))).findFirst()
                    .orElseThrow().id("id");
            String allergy = h.textOr("allergy", null);
            app.mikraal.groups.api.HealthRecords.Content content = new app.mikraal.groups.api.HealthRecords.Content(
                    new app.mikraal.groups.api.HealthRecords.Allergies(allergy == null ? "no" : "yes", allergy == null ? List.of()
                            : List.of(new app.mikraal.groups.api.HealthRecords.Allergy(allergy, "Estornudos y picor de ojos",
                                    "Antihistamínico que lleva en la mochila"))),
                    new app.mikraal.groups.api.HealthRecords.Medication("no", List.of()),
                    new app.mikraal.groups.api.HealthRecords.Block("no", null),
                    new app.mikraal.groups.api.HealthRecords.Block("unanswered", null),
                    new app.mikraal.groups.api.HealthRecords.Block("no", null),
                    List.of(new app.mikraal.groups.api.HealthRecords.Contact("Persona de contacto inventada", "600000000", "familia")),
                    List.of());
            String status = h.text("status");
            boolean approved = "approved".equals(status);
            Timestamp now = now();
            db.jdbc().sql("""
                          insert into health_change_request (id, tenant_id, member_id, round_id, status, content, account_id,
                            submitter_person_id, capacity, declaration_version, declaration_language, declaration_wording,
                            declaration_sha256, app_version, submitted_at, resolved_at, resolved_by, resolver_person_id)
                          values (?, ?, ?, ?, ?, ?, ?, ?, 'guardian', ?, 'es-ES', 'guardian', ?, 'android/1.0.0', ?, ?, ?, ?)
                          on conflict (id) do nothing""")
                    .params(id, tenant, member, round, status, encryption.encrypt(round, json.writeValueAsString(content),
                                    new FieldEncryption.Location("health_change_request", "content", id)),
                            account, people.get(h.text("signer")), consents.healthDeclaration().version(),
                            SignatureData.sha256(body), now, approved ? now : null, null,
                            approved ? people.get(h.text("reviewer")) : null)
                    .update();
            if (approved) {
                UUID version = h.id("version");
                db.jdbc().sql("""
                              insert into health_record_version (id, tenant_id, member_id, round_id, change_request_id, content,
                                outcome, reviewer_person_id, reviewed_at, valid_from)
                              select ?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?
                              where not exists (select 1 from health_record_version where member_id = ? and valid_to is null)
                              on conflict (id) do nothing""")
                        .params(version, tenant, member, round, id, encryption.encrypt(round, json.writeValueAsString(content),
                                        new FieldEncryption.Location("health_record_version", "content", version)),
                                people.get(h.text("reviewer")), now, now, member)
                        .update();
            }
        }
    }

    /** Package 06: version 1 of a type's text, from the shipped sample texts (marked BORRADOR). */
    private void seedText(Seed.Node t) {
        ConsentTexts.Sample sample = consents.sample(t.text("key")).orElseThrow();
        UUID text = t.id("text");
        db.jdbc().sql("""
                      insert into document_text (id, tenant_id, document_type_id, version, requires_new_signature, published_at)
                      values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, 1, false, ?) on conflict do nothing""")
                .params(text, t.id("id"), now()).update();
        for (app.mikraal.groups.api.DocumentReview.Wordings w : sample.texts()) {
            Map<String, String> byWording = new HashMap<>();
            byWording.put("guardian", w.guardian());
            byWording.put("adult", w.adult());
            byWording.put("on-behalf", w.onBehalf());
            byWording.forEach((wording, body) -> {
                if (body != null) {
                    db.jdbc().sql("""
                                  insert into document_text_wording (tenant_id, text_id, language, wording, body, sha256)
                                  values (nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?) on conflict do nothing""")
                            .params(text, w.language(), wording, body, SignatureData.sha256(body)).update();
                }
            });
        }
    }

    /** Package 06: signatures in Spanish, with the capacity each signer had. Immutable, so only inserted once. */
    private void seedSignatures(Seed seed, Seed.Node g, UUID round) {
        if (round == null) {
            return;
        }
        Map<String, Seed.Node> people = new HashMap<>();
        g.list("people").forEach(p -> people.put(p.text("key"), p));
        Map<String, Seed.Node> types = new HashMap<>();
        g.list("document_types").forEach(t -> types.put(t.text("key"), t));
        for (Seed.Node s : g.list("signatures")) {
            Seed.Node type = types.get(s.text("type"));
            Seed.Node member = people.get(s.text("member"));
            boolean holder = s.text("signer").equals(s.text("member"));
            boolean adult = java.time.Period.between(member.date("birth_date"), LocalDate.now(clock)).getYears() >= 18;
            String capacity = holder ? "holder" : adult ? "on-behalf" : "guardian";
            String wording = holder ? "adult" : capacity;
            String body = consents.sample(type.text("key")).orElseThrow().texts().stream()
                    .filter(w -> w.language().equals("es-ES")).findFirst().map(w -> switch (wording) {
                        case "adult" -> w.adult();
                        case "on-behalf" -> w.onBehalf();
                        default -> w.guardian();
                    }).orElseThrow();
            UUID account = seed.list("accounts").stream().filter(c -> c.text("key").equals(s.text("account"))).findFirst()
                    .orElseThrow().id("id");
            db.jdbc().sql("""
                          insert into signature (id, tenant_id, member_id, document_type_id, round_id, text_id, text_version, language,
                            wording, sha256, answer, account_id, signer_person_id, capacity, authorization_confirmed, right_held,
                            signed_at, app_version, method)
                          values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, 1, 'es-ES', ?, ?, ?, ?, ?, ?,
                            ?, ?, ?, 'android/1.0.0', 'simple') on conflict do nothing""")
                    .params(s.id("id"), member.id("id"), type.id("id"), round, type.id("text"), wording, SignatureData.sha256(body),
                            s.text("answer"), account, people.get(s.text("signer")).id("id"), capacity,
                            "on-behalf".equals(capacity) ? Boolean.FALSE : null, holder ? "holder" : "sign", now())
                    .update();
        }
    }

    /** Package 05: documents with a made-up PDF, stored encrypted with the group and round key. Idempotent. */
    private void seedDocuments(Seed seed, Seed.Node g, UUID tenant, UUID round) {
        if (round == null) {
            return;
        }
        Map<String, UUID> people = new HashMap<>();
        g.list("people").forEach(p -> people.put(p.text("key"), p.id("id")));
        Map<String, Seed.Node> types = new HashMap<>();
        g.list("document_types").forEach(t -> types.put(t.text("key"), t));
        Function<String, UUID> account = key -> seed.list("accounts").stream()
                .filter(c -> c.texts("people").contains(g.text("key") + "/" + key)).findFirst().orElseThrow().id("id");
        byte[] pdf = ("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n% Documento de muestra inventado (semilla)\n"
                + "trailer << /Root 1 0 R >>\n%%EOF\n").getBytes(StandardCharsets.US_ASCII);
        for (Seed.Node d : g.list("documents")) {
            Seed.Node type = types.get(d.text("type"));
            UUID member = people.get(d.text("member"));
            UUID file = d.id("file");
            UUID by = account.apply(d.text("account"));
            LocalDate expires = d.textOr("expires_on", null) == null ? null : d.date("expires_on");
            String key = "documents/" + file;
            if (!files.exists(key)) {
                files.save(key, encryption.encryptBytes(round, pdf,
                        new FieldEncryption.Location("document_file", "content", file)),
                        "application/octet-stream");
            }
            db.jdbc().sql("""
                          insert into document_file (id, tenant_id, account_id, member_id, document_type_id, round_id, status,
                            declared_mime, declared_size, mime_type, size, name, created_at, stored_at)
                          values (?, ?, ?, ?, ?, ?, 'stored', 'application/pdf', ?, 'application/pdf', ?, 'muestra.pdf', ?, ?)
                          on conflict (id) do nothing""")
                    .params(file, tenant, by, member, type.id("id"), round, pdf.length, pdf.length, now(), now()).update();
            boolean approved = "approved".equals(d.text("status"));
            UUID[] fileIds = {file};
            db.jdbc().sql("""
                          insert into change_request (id, tenant_id, member_id, document_type_id, round_id, status, category, reviewer,
                            validity, account_id, on_behalf_of, submitted_file_ids, submitted_expires_on, result_file_ids,
                            result_expires_on, submitted_at, resolved_at, resolved_by)
                          values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(d.id("id"), tenant, member, type.id("id"), round, d.text("status"), type.text("category"),
                            type.text("reviewer"), type.text("validity"), by, member, fileIds, expires,
                            approved ? fileIds : null, approved ? expires : null, now(), approved ? now() : null,
                            approved ? by : null)
                    .update();
            db.jdbc().sql("update document_file set change_request_id = ? where id = ? and change_request_id is null")
                    .params(d.id("id"), file).update();
            if (approved) {
                db.jdbc().sql("""
                              insert into document_version (id, tenant_id, member_id, document_type_id, round_id, change_request_id,
                                category, reviewer, validity, file_ids, expires_on, valid_from)
                              select ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
                              where not exists (select 1 from document_version where member_id = ? and document_type_id = ?
                                                  and valid_to is null)
                              on conflict (id) do nothing""")
                        .params(d.id("version"), tenant, member, type.id("id"), round, d.id("id"), type.text("category"),
                                type.text("reviewer"), type.text("validity"), fileIds, expires, now(), member, type.id("id"))
                        .update();
            }
        }
        for (Seed.Node r : g.list("document_requests")) {
            db.jdbc().sql("""
                          insert into document_request (id, tenant_id, member_id, document_type_id, round_id, account_id, requested_at)
                          values (?, ?, ?, ?, ?, ?, ?) on conflict do nothing""")
                    .params(r.id("id"), tenant, people.get(r.text("member")), types.get(r.text("type")).id("id"), round,
                            account.apply(r.text("account")), now())
                    .update();
        }
    }

    private static Timestamp home(LocalDate day, ZoneId zone) {
        return Timestamp.from(day.atStartOfDay(zone).toInstant());
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant());
    }
}
