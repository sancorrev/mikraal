package app.mikraal.groups.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import app.mikraal.groups.api.DataExports;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Groups;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.personaldata.Export;
import app.mikraal.platform.personaldata.ExportScope;
import app.mikraal.platform.personaldata.PersonalDataExporter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** {@link DataExports} on {@code groups.data_export}, with the file encrypted with the group's key in the file store. */
final class DataExportsJdbc implements DataExports {

    private static final Logger LOG = LoggerFactory.getLogger(DataExportsJdbc.class);
    private static final String AUDITED = "data-export";
    /** In whose name the data are read while the copy is prepared. */
    static final String COPYING = "data-export";
    static final int MAX_PER_DAY = 10;
    static final int MAX_ATTEMPTS = 5;
    /** While somebody prepares it, nobody else does; if that process dies, another one takes it after this. */
    private static final Duration LEASE = Duration.ofMinutes(10);
    private static final Duration KEEP_LISTED = Duration.ofDays(30);

    record Settings(Duration available, long maxFileBytes) {
    }

    private record Row(UUID id, UUID account, UUID member, String language, String status, Instant requestedAt, int attempts,
                       String people, Long size, Integer leftOut, Instant readyAt, Instant expiresAt) {
    }

    private final ModuleDb db;
    private final Outbox outbox;
    private final Families families;
    private final Groups groups;
    private final ObjectProvider<PersonalDataExporter> exporters;
    private final DataExportDocument document;
    private final FileStore store;
    private final FieldEncryption encryption;
    private final Audit audit;
    private final GroupSource source;
    private final JsonMapper json;
    private final Clock clock;
    private final Settings settings;

    DataExportsJdbc(ModuleDb db, Outbox outbox, Families families, Groups groups, ObjectProvider<PersonalDataExporter> exporters,
                    DataExportDocument document, FileStore store, FieldEncryption encryption, Audit audit, GroupSource source,
                    JsonMapper json, Clock clock, Settings settings) {
        this.db = db;
        this.outbox = outbox;
        this.families = families;
        this.groups = groups;
        this.exporters = exporters;
        this.document = document;
        this.store = store;
        this.encryption = encryption;
        this.audit = audit;
        this.source = source;
        this.json = json;
        this.clock = clock;
        this.settings = settings;
    }

    // --- Family ---

    @Override
    public List<DataExport> mine() {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        Map<UUID, Families.Managed> people = people();
        List<Row> rows = db.tx().inGroup(() -> db.jdbc().sql(ROWS + " where account_id = ? order by requested_at desc, id desc")
                .param(account).query(DataExportsJdbc::row).list());
        return rows.stream().map(r -> view(r, people)).toList();
    }

    @Override
    public DataExport request(UUID id, UUID memberId, Language language) {
        UUID account = DocumentAccess.account();
        UUID tenant = CurrentContext.tenantRequired();
        if (id == null) {
            throw MemberDataRules.invalid(List.of("id"));
        }
        Map<UUID, Families.Managed> people = people();
        if (memberId != null && !people.containsKey(memberId)) {
            throw Reads.notFound();
        }
        Row r = db.tx().inGroup(() -> {
            db.jdbc().sql("select pg_advisory_xact_lock(hashtextextended('groups.data-export:' || ?::text, 0))").param(account)
                    .query((rs, n) -> 1).list();
            Optional<Row> same = find(id);
            if (same.isPresent()) {
                if (!same.get().account().equals(account) || !java.util.Objects.equals(same.get().member(), memberId)) {
                    throw new BusinessError("conflict", 409);
                }
                return same.get();
            }
            Optional<Row> already = db.jdbc().sql(ROWS + """
                     where account_id = ? and member_id is not distinct from ?::uuid and status = 'preparing' limit 1""")
                    .params(account, memberId).query(DataExportsJdbc::row).optional();
            if (already.isPresent()) {
                return already.get();
            }
            int today = db.jdbc().sql("select count(*) from data_export where account_id = ? and requested_at > ?")
                    .params(account, at(clock.instant().minus(Duration.ofDays(1)))).query(Integer.class).single();
            if (today >= MAX_PER_DAY) {
                throw new BusinessError("too-many-requests", 429);
            }
            Timestamp now = at(clock.instant());
            int inserted = db.jdbc().sql("""
                    insert into data_export (id, tenant_id, account_id, member_id, language, status, requested_at, next_attempt_at)
                    values (?, ?, ?, ?, ?, 'preparing', ?, ?) on conflict (id) do nothing""")
                    .params(id, tenant, account, memberId, language.label(), now, now).update();
            if (inserted == 0) {
                throw new BusinessError("conflict", 409);
            }
            return find(id).orElseThrow();
        });
        return view(r, people);
    }

    @Override
    public File open(UUID id) {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        Row r = db.tx().inGroup(() -> find(id)).filter(x -> x.account().equals(account)).orElseThrow(Reads::notFound);
        if (PREPARING.equals(r.status()) || FAILED.equals(r.status())) {
            throw new BusinessError("data-export-not-ready", 409, Map.of("exportStatus", r.status()));
        }
        if (over(r) || lostRights(r)) {
            throw new BusinessError("data-export-expired", 409);
        }
        byte[] content = encryption.decryptBytes(store.read(key(id)), location(id));
        audit.register(AUDITED, "download", r.member() == null ? account : r.member(), null);
        return new File(fileName(r), content);
    }

    private boolean over(Row r) {
        return EXPIRED.equals(r.status()) || !clock.instant().isBefore(r.expiresAt());
    }

    /** What it holds is what the account could see then. If it could not see something of it today, it is not given. */
    private boolean lostRights(Row r) {
        Map<UUID, Families.Managed> now = people();
        for (Map.Entry<String, JsonNode> e : json.readTree(r.people()).properties()) {
            Families.Managed m = now.get(UUID.fromString(e.getKey()));
            Set<String> then = new HashSet<>();
            e.getValue().forEach(x -> then.add(x.asString()));
            if (m == null || !m.rights().containsAll(then)) {
                return true;
            }
        }
        return false;
    }

    private Map<UUID, Families.Managed> people() {
        return families.managedPeople().stream().collect(Collectors.toMap(Families.Managed::id, m -> m, (a, b) -> a));
    }

    private DataExport view(Row r, Map<UUID, Families.Managed> people) {
        Member member = r.member() == null ? null : Optional.ofNullable(people.get(r.member()))
                .map(m -> new Member(m.id(), m.name(), m.surnames(), m.isMe())).orElse(new Member(r.member(), "", "", false));
        boolean ready = READY.equals(r.status());
        String status = ready && (over(r) || lostRights(r)) ? EXPIRED : r.status();
        return new DataExport(r.id(), member, status, r.requestedAt(), r.readyAt(), r.expiresAt(), ready ? r.size() : null, r.leftOut());
    }

    private String fileName(Row r) {
        return "mikraal-" + java.time.LocalDate.ofInstant(r.readyAt(), groups.timeZone(CurrentContext.tenantRequired()).orElseThrow()) + ".zip";
    }

    // --- Preparing them ---

    @Override
    public int work() {
        int n = 0;
        for (UUID tenant : source.groupIds()) {
            try {
                CurrentContext.with(Context.system(tenant), this::clean);
                Optional<Row> next;
                while ((next = CurrentContext.with(Context.system(tenant), this::take)).isPresent()) {
                    Row r = next.get();
                    n += prepare(tenant, r) ? 1 : 0;
                }
            } catch (RuntimeException e) {
                LOG.error("ALERT could not go through the copies of data of a group: group={} reason={}", tenant, e.getClass().getSimpleName());
            }
        }
        return n;
    }

    private Optional<Row> take() {
        Instant now = clock.instant();
        return db.tx().inGroupNew(() -> {
            Optional<Row> r = db.jdbc().sql(ROWS + """
                     where status = 'preparing' and next_attempt_at <= ? order by requested_at, id limit 1 for update skip locked""")
                    .param(at(now)).query(DataExportsJdbc::row).optional();
            r.ifPresent(x -> db.jdbc().sql("update data_export set attempts = attempts + 1, next_attempt_at = ? where id = ?")
                    .params(at(now.plus(LEASE)), x.id()).update());
            return r;
        });
    }

    private boolean prepare(UUID tenant, Row r) {
        try {
            CurrentContext.with(Context.ofAccount(r.account(), tenant).onBehalfOf(COPYING), () -> write(r));
            return true;
        } catch (RuntimeException e) {
            boolean over = r.attempts() + 1 >= MAX_ATTEMPTS;
            Instant again = clock.instant().plus(Duration.ofSeconds(30L << r.attempts()));
            CurrentContext.with(Context.system(tenant), () -> db.tx().inGroupNew(() -> db.jdbc()
                    .sql("update data_export set status = ?, next_attempt_at = ? where id = ? and status = 'preparing'")
                    .params(over ? FAILED : PREPARING, at(again), r.id()).update()));
            LOG.error("{}could not prepare a copy of data: export={} attempt={} reason={}", over ? "ALERT " : "", r.id(), r.attempts() + 1,
                    e.getClass().getSimpleName());
            return false;
        }
    }

    private void write(Row r) {
        UUID tenant = CurrentContext.tenantRequired();
        List<ExportScope.Person> people = families.managedPeople().stream()
                .filter(m -> r.member() == null || m.id().equals(r.member()))
                .map(m -> new ExportScope.Person(m.id(), m.name(), m.surnames(), m.isMe(), m.rights())).toList();
        if (r.member() != null && people.isEmpty()) {
            throw Reads.notFound();
        }
        Language language = Language.fromLabel(r.language()).orElse(Language.ES_ES);
        ExportScope scope = new ExportScope(r.account(), Optional.ofNullable(r.member()), people, language);
        Export export = new Export(settings.maxFileBytes());
        exporters.orderedStream().forEach(e -> e.export(scope, export));
        Instant now = clock.instant();
        byte[] zip = document.render(export, groups.name(tenant).orElse(""), now, groups.timeZone(tenant).orElseThrow(), language);
        store.save(key(r.id()), encryption.encryptBytes(tenant, zip, location(r.id())), "application/octet-stream");
        Map<String, List<String>> rights = new HashMap<>();
        people.forEach(p -> rights.put(p.id().toString(), p.rights().stream().sorted().toList()));
        audit.register(AUDITED, "prepare", r.member() == null ? r.account() : r.member(), null);
        boolean kept = db.tx().inGroupNew(() -> {
            int n = db.jdbc().sql("""
                    update data_export set status = 'ready', people = ?::jsonb, size = ?, files_left_out = ?, ready_at = ?, expires_at = ?
                    where id = ? and status = 'preparing'""")
                    .params(json.writeValueAsString(rights), zip.length, export.leftOut().size(), at(now), at(now.plus(settings.available())), r.id())
                    .update();
            if (n == 1) {
                outbox.publish(Event.of("groups.data-export-ready.v1",
                        Map.of("dataExportId", r.id().toString(), "accountId", r.account().toString())));
            }
            return n == 1;
        });
        if (!kept) {
            // The account was deleted while it was being written.
            store.delete(key(r.id()));
        }
    }

    private void clean() {
        Instant now = clock.instant();
        db.tx().inGroupNew(() -> {
            List<UUID> over = db.jdbc().sql("select id from data_export where status = 'ready' and expires_at <= ? for update skip locked")
                    .param(at(now)).query(UUID.class).list();
            over.forEach(id -> store.delete(key(id)));
            db.jdbc().sql("update data_export set status = 'expired' where id = any(?)").param(over.toArray(UUID[]::new)).update();
            db.jdbc().sql("delete from data_export where status in ('expired', 'failed') and requested_at < ?")
                    .param(at(now.minus(KEEP_LISTED))).update();
        });
    }

    // --- Deleting them, with a person or an account ---

    /** Inside the transaction. Also the ones of the whole family that this person was in. */
    void eraseOf(UUID member) {
        erase(db.jdbc().sql("select id from data_export where member_id = ? or jsonb_exists(people, ?) for update")
                .params(member, member.toString()).query(UUID.class).list());
    }

    void eraseOfAccount(UUID account) {
        erase(db.jdbc().sql("select id from data_export where account_id = ? for update").param(account).query(UUID.class).list());
    }

    private void erase(List<UUID> ids) {
        ids.forEach(id -> store.delete(key(id)));
        db.jdbc().sql("delete from data_export where id = any(?)").param(ids.toArray(UUID[]::new)).update();
    }

    // --- Rows ---

    private static final String ROWS = """
            select id, account_id, member_id, language, status, requested_at, attempts, people, size, files_left_out, ready_at, expires_at
            from data_export
            """;

    private Optional<Row> find(UUID id) {
        return db.jdbc().sql(ROWS + " where id = ?").param(id).query(DataExportsJdbc::row).optional();
    }

    private static Row row(ResultSet rs, int n) throws SQLException {
        return new Row(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), rs.getString(4), rs.getString(5),
                rs.getTimestamp(6).toInstant(), rs.getInt(7), rs.getString(8), rs.getObject(9, Long.class), rs.getObject(10, Integer.class),
                instant(rs.getTimestamp(11)), instant(rs.getTimestamp(12)));
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }

    private static Timestamp at(Instant i) {
        return Timestamp.from(i);
    }

    static String key(UUID id) {
        return "data-exports/" + id;
    }

    private static FieldEncryption.Location location(UUID id) {
        return new FieldEncryption.Location("data_export", "content", id);
    }
}
