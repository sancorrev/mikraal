package app.mikraal.app.testing;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Whole made-up groups for the tests about time and load, which cannot touch the seeded ones: an open round, the next
 * one planned to start on a chosen day, families of two siblings (one goes from the cubs to the troop, the other stays
 * in the cubs) and their kraal. Written straight to the database and OpenFGA, and removed afterwards.
 */
public final class SyntheticGroups {

    static final List<String> RIGHTS = List.of("view", "documents", "sign", "pay", "notices", "pickup");
    static final Timestamp LONG_AGO = Timestamp.from(Instant.parse("2025-01-01T00:00:00Z"));

    /** A person with an account. */
    public record Adult(UUID person, UUID account, String subject, String email) {
    }

    /** @param moves goes from the cubs to the troop in the new round @param stays goes on in the cubs */
    public record Family(Adult mother, UUID father, UUID moves, UUID stays) {
    }

    public record Group(UUID id, String name, ZoneId zone, LocalDate start, UUID cubs, UUID troop, UUID open, UUID planned,
                        Adult coordinator, Adult secretary, Adult treasurer, Adult cubsCoordinator, Adult troopCoordinator,
                        List<Family> families) {
    }

    private final Map<String, PreparedStatement> statements = new LinkedHashMap<>();
    private final List<Tuple> tuples = new ArrayList<>();
    private final Connection c;

    private SyntheticGroups(Connection c) {
        this.c = c;
    }

    /** {@code groups} groups whose planned round starts on {@code start}, with its renewal not open yet. */
    public static List<Group> create(Permissions permissions, int groups, int families, LocalDate start, ZoneId zone)
            throws Exception {
        List<Group> r = new ArrayList<>();
        List<Tuple> tuples;
        try (Connection c = TestDatabase.superuser(TestDatabase.url())) {
            c.setAutoCommit(false);
            SyntheticGroups s = new SyntheticGroups(c);
            for (int i = 0; i < groups; i++) {
                r.add(s.group(i, families, start, zone));
                if (i % 10 == 9) {
                    s.flush();
                }
            }
            s.flush();
            c.commit();
            tuples = s.tuples;
        }
        // In parallel: with hundreds of groups they are over a hundred thousand relations.
        try (ExecutorService pool = Executors.newFixedThreadPool(8)) {
            List<CompletableFuture<Void>> all = new ArrayList<>();
            for (int i = 0; i < tuples.size(); i += 1000) {
                List<Tuple> chunk = tuples.subList(i, Math.min(i + 1000, tuples.size()));
                all.add(CompletableFuture.runAsync(() -> permissions.grant(chunk), pool));
            }
            all.forEach(CompletableFuture::join);
        }
        return r;
    }

    /** Every row of those groups and accounts, in every module. The relations stay in OpenFGA: nobody has their ids. */
    public static void remove(List<Group> groups) throws Exception {
        UUID[] ids = groups.stream().map(Group::id).toArray(UUID[]::new);
        List<UUID> accounts = new ArrayList<>();
        for (Group g : groups) {
            List.of(g.coordinator(), g.secretary(), g.treasurer(), g.cubsCoordinator(), g.troopCoordinator()).forEach(a -> accounts.add(a.account()));
            g.families().forEach(f -> accounts.add(f.mother().account()));
        }
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement()) {
            s.execute("set session_replication_role = replica");
            List<String[]> tables = new ArrayList<>();
            try (ResultSet rs = s.executeQuery("""
                    select c.table_schema || '.' || c.table_name, c.column_name from information_schema.columns c
                    join information_schema.tables t using (table_schema, table_name)
                    where t.table_type = 'BASE TABLE' and c.udt_name = 'uuid' and c.column_name in ('tenant_id', 'account_id')
                      and c.table_schema in ('access', 'groups', 'treasury', 'activities') order by c.column_name desc""")) {
                while (rs.next()) {
                    tables.add(new String[] {rs.getString(1), rs.getString(2)});
                }
            }
            tables.add(new String[] {"groups.scout_group", "id"});
            tables.add(new String[] {"access.account", "id"});
            for (String[] t : tables) {
                boolean byAccount = t[1].equals("account_id") || t[0].equals("access.account");
                try (PreparedStatement p = c.prepareStatement("delete from " + t[0] + " where " + t[1] + " = any(?)")) {
                    p.setArray(1, c.createArrayOf("uuid", byAccount ? accounts.toArray() : ids));
                    p.executeUpdate();
                }
            }
        }
    }

    private Group group(int n, int families, LocalDate start, ZoneId zone) throws SQLException {
        UUID g = Ids.newId();
        String name = "Grupo Inventado " + n + " " + g.toString().substring(24);
        add("insert into groups.scout_group (id, name, time_zone, province, created_at, town, verified, visibility, enrollment_open)"
                + " values (?, ?, ?, 'Madrid', ?, 'Pueblo Inventado', true, 'link_only', false)", g, name, zone.getId(), LONG_AGO);
        UUID cubs = section(g, "cubs", "Manada", 8, 11);
        UUID troop = section(g, "troop", "Tropa", 12, 14);
        UUID open = Ids.newId();
        UUID planned = Ids.newId();
        LocalDate from = start.minusYears(1);
        add("insert into groups.round (id, tenant_id, name, valid_from, valid_to, status) values (?, ?, 'Ronda actual', ?, ?, 'open')",
                open, g, from, start.minusDays(1));
        add("insert into groups.round (id, tenant_id, name, valid_from, valid_to, status, renewal_deadline, created_by, created_at)"
                + " values (?, ?, 'Ronda nueva', ?, ?, 'pending_setup', ?, ?, ?)", planned, g, start, start.plusYears(1).minusDays(1),
                start.plusDays(5), g, LONG_AGO);
        add("insert into groups.round_section (tenant_id, round_id, section_id, capacity) values (?, ?, ?, 90)", g, planned, cubs);
        add("insert into groups.round_section (tenant_id, round_id, section_id, capacity) values (?, ?, ?, 95)", g, planned, troop);
        FgaObject group = FgaObject.group(g);
        Adult coordinator = adult(g, "Coordina");
        Adult secretary = adult(g, "Secretaría");
        Adult treasurer = adult(g, "Tesorería");
        Adult cubsCoordinator = adult(g, "Manada");
        Adult troopCoordinator = adult(g, "Tropa");
        position(g, coordinator, "group-coordinator", null, Relations.COORDINATOR, group);
        position(g, secretary, "secretary", null, Relations.SECRETARY, group);
        position(g, treasurer, "treasurer", null, Relations.TREASURY, group);
        position(g, cubsCoordinator, "section-coordinator", cubs, Relations.COORDINATOR, FgaObject.section(cubs));
        position(g, troopCoordinator, "section-coordinator", troop, Relations.COORDINATOR, FgaObject.section(troop));
        tuples.add(Tuple.of(group, Relations.GROUP, FgaObject.section(cubs)));
        tuples.add(Tuple.of(group, Relations.GROUP, FgaObject.section(troop)));
        Timestamp since = Timestamp.from(from.atStartOfDay(zone).toInstant());
        List<Family> all = new ArrayList<>();
        for (int i = 0; i < families; i++) {
            Adult mother = adult(g, "Madre " + i);
            UUID father = person(g, "Padre " + i, LocalDate.of(1980, 1, 1));
            UUID moves = member(g, cubs, open, since, "Mayor " + i, start.getYear() - 12, mother, father);
            UUID stays = member(g, cubs, open, since, "Peque " + i, start.getYear() - 10, mother, father);
            all.add(new Family(mother, father, moves, stays));
        }
        // The same documents to sign as Brezo, with their texts.
        add("""
                insert into groups.document_type (id, tenant_id, key, name, explanation, document_class, category, reviewer,
                  validity, mandatory, created_at, updated_at, answer_kind, requires_signature)
                select md5(?::text || id)::uuid, ?, key, name, explanation, document_class, category, reviewer, validity, mandatory,
                  created_at, updated_at, answer_kind, requires_signature
                from groups.document_type where tenant_id = ? and document_class = 'read-and-sign' and key is not null""", g, g, BREZO);
        add("""
                insert into groups.document_text (id, tenant_id, document_type_id, version, requires_new_signature, published_at)
                select md5(?::text || x.id)::uuid, ?, md5(?::text || x.document_type_id)::uuid, x.version, x.requires_new_signature, x.published_at
                from groups.document_text x join groups.document_type t on t.id = x.document_type_id
                where x.tenant_id = ? and t.document_class = 'read-and-sign' and t.key is not null""", g, g, g, BREZO);
        add("""
                insert into groups.document_text_wording (tenant_id, text_id, language, wording, body, sha256)
                select ?, md5(?::text || w.text_id)::uuid, w.language, w.wording, w.body, w.sha256
                from groups.document_text_wording w join groups.document_text x on x.id = w.text_id
                join groups.document_type t on t.id = x.document_type_id
                where w.tenant_id = ? and t.document_class = 'read-and-sign' and t.key is not null""", g, g, BREZO);
        return new Group(g, name, zone, start, cubs, troop, open, planned, coordinator, secretary, treasurer, cubsCoordinator, troopCoordinator, all);
    }

    private static final UUID BREZO = SeedData.group("brezo");

    private UUID section(UUID g, String type, String name, int min, int max) throws SQLException {
        UUID id = Ids.newId();
        add("insert into groups.section (id, tenant_id, type, name, min_age, max_age, capacity) values (?, ?, ?, ?, ?, ?, 80)",
                id, g, type, name, min, max);
        return id;
    }

    private UUID person(UUID g, String name, LocalDate birth) throws SQLException {
        UUID id = Ids.newId();
        add("insert into groups.person (id, tenant_id, name, surnames, birth_date, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?)",
                id, g, name, "Inventado " + id.toString().substring(24), birth, LONG_AGO, LONG_AGO);
        return id;
    }

    private Adult adult(UUID g, String name) throws SQLException {
        UUID person = person(g, name, LocalDate.of(1980, 1, 1));
        UUID account = Ids.newId();
        String subject = UUID.randomUUID().toString();
        String email = "syn-" + subject + "@example.com";
        add("insert into access.account (id, idp_subject, created_at) values (?, ?, ?)", account, subject, LONG_AGO);
        add("""
                insert into access.account_data (account_id, email, email_verified_at, name, surnames, language,
                  adult_at, terms_version, terms_accepted_at, updated_at)
                select ?, ?, ?, ?, 'Inventado', 'es-ES', ?, terms_version, ?, ? from access.account_data limit 1""",
                account, email, LONG_AGO, name, LONG_AGO, LONG_AGO, LONG_AGO);
        add("insert into access.account_person (id, tenant_id, account_id, person_id, valid_from) values (?, ?, ?, ?, ?)",
                Ids.newId(), g, account, person, LONG_AGO);
        return new Adult(person, account, subject, email);
    }

    private void position(UUID g, Adult who, String type, UUID section, String relation, FgaObject over) throws SQLException {
        add("insert into groups.position (id, tenant_id, person_id, type, section_id, valid_from) values (?, ?, ?, ?, ?, ?)",
                Ids.newId(), g, who.person(), type, section, LONG_AGO);
        tuples.add(Tuple.of(FgaObject.account(who.account()), relation, over));
    }

    private UUID member(UUID g, UUID section, UUID round, Timestamp since, String name, int birthYear, Adult mother, UUID father)
            throws SQLException {
        UUID id = person(g, name, LocalDate.of(birthYear, 3, 3));
        add("insert into groups.membership (id, tenant_id, person_id, section_id, round_id, role, valid_from)"
                + " values (?, ?, ?, ?, ?, 'member', ?)", Ids.newId(), g, id, section, round, since);
        for (UUID guardian : List.of(mother.person(), father)) {
            UUID guardianship = Ids.newId();
            add("insert into groups.guardianship (id, tenant_id, guardian_id, member_id, relationship, contact_order, valid_from)"
                    + " values (?, ?, ?, ?, ?, ?, ?)", guardianship, g, guardian, id, guardian.equals(father) ? "father" : "mother",
                    guardian.equals(father) ? 2 : 1, since);
            add("insert into groups.guardian_rights (id, tenant_id, guardianship_id, rights, origin, valid_from)"
                    + " values (?, ?, ?, ?::text[], 'signup', ?)", Ids.newId(), g, guardianship, "{" + String.join(",", RIGHTS) + "}", since);
        }
        FgaObject member = FgaObject.member(id);
        tuples.add(Tuple.of(FgaObject.group(g), Relations.GROUP, member));
        tuples.add(Tuple.of(FgaObject.section(section), Relations.SECTION, member));
        FgaObject who = FgaObject.account(mother.account());
        tuples.add(Tuple.of(who, Relations.GUARDIAN, member));
        RIGHTS.forEach(r -> tuples.add(Tuple.of(who, Relations.ofRight(r), member)));
        return id;
    }

    private void add(String sql, Object... params) throws SQLException {
        PreparedStatement p = statements.get(sql);
        if (p == null) {
            p = c.prepareStatement(sql);
            statements.put(sql, p);
        }
        for (int i = 0; i < params.length; i++) {
            if (params[i] == null) {
                p.setNull(i + 1, java.sql.Types.OTHER);
            } else {
                p.setObject(i + 1, params[i]);
            }
        }
        p.addBatch();
    }

    /** In the order the tables were first used, so that each row finds what it refers to. */
    private void flush() throws SQLException {
        for (PreparedStatement p : statements.values()) {
            p.executeBatch();
        }
    }
}
