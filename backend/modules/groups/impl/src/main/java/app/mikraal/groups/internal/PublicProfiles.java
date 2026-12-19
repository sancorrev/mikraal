package app.mikraal.groups.internal;

import app.mikraal.access.api.Forbidden;
import app.mikraal.groups.api.PublicGroups;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.errors.BusinessError;
import java.security.SecureRandom;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.text.Normalizer;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 04. Finding a group: the {@code groups.public_profile} projection with only the public fields, the
 * group link and "I'm already in this group". The module rebuilds the projection in the same transaction that
 * changes the settings ({@link #refresh()}).
 */
class PublicProfiles implements PublicGroups {

    static final int PAGE_SIZE = 20;
    static final int REQUESTS_PER_DAY = 3;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final ModuleDb db;
    private final Reads reads;
    private final ApplicantAccess access;
    private final Limits limits;
    private final JsonMapper json;

    PublicProfiles(ModuleDb db, Reads reads, ApplicantAccess access, Limits limits, JsonMapper json) {
        this.db = db;
        this.reads = reads;
        this.access = access;
        this.limits = limits;
        this.json = json;
    }

    // --- Family ---------------------------------------------------------------------------------------------

    @Override
    public Page search(String text, int page) {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        String t = normalize(text);
        if (t.length() < 3 || t.length() > 80 || page < 1 || page > 50) {
            throw new BusinessError("invalid-request", 400);
        }
        limits.check("search/" + account, 30, Duration.ofMinutes(1));
        String pattern = "%" + t.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        List<PublicProfile> rows = db.tx().withoutGroup(() -> db.jdbc().sql(SELECT + """
                 where searchable and search_text like ? escape '\\'
                 order by name, group_id limit ? offset ?""")
                .params(pattern, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE).query(this::row).list());
        boolean hasMore = rows.size() > PAGE_SIZE;
        return new Page(hasMore ? rows.subList(0, PAGE_SIZE) : rows, page, hasMore);
    }

    @Override
    public PublicProfile details(UUID groupId) {
        CurrentContext.accountId().orElseThrow(Forbidden::new);
        return db.tx().withoutGroup(() -> db.jdbc().sql(SELECT + " where searchable and group_id = ?").param(groupId)
                .query(this::row).optional()).orElseThrow(Reads::notFound);
    }

    @Override
    public PublicProfile byLink(String code) {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        limits.check("link/" + account, 10, Duration.ofMinutes(1));
        return db.tx().withoutGroup(() -> db.jdbc().sql(SELECT + """
                 where verified and group_id = (select group_id from group_link where code = ? and revoked_at is null)""")
                .param(code == null ? "" : code).query(this::row).optional()).orElseThrow(Reads::notFound);
    }

    @Override
    public UUID requestLink(LinkRequest p) {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        if (p.id() == null || p.birthDate() == null || !text(p.name(), 80) || !text(p.surnames(), 120)) {
            throw new BusinessError("invalid-request", 400);
        }
        UUID tenant = access.groupToApply(p.groupId(), p.linkCode());
        // The member is not looked up: always the same operations, whether they exist or not (same time, same response).
        return access.inGroup(account, tenant, () -> {
            reads.block(account);
            boolean repeated = db.jdbc().sql("select count(*) from link_request_inbox where request_id = ?").param(p.id())
                    .query(Integer.class).single() > 0;
            if (repeated) {
                return p.id();
            }
            Timestamp now = reads.now();
            int today = db.jdbc().sql("select count(*) from link_request_inbox where account_id = ? and created_at > ?")
                    .params(account, Timestamp.from(now.toInstant().minus(Duration.ofDays(1)))).query(Integer.class).single();
            if (today >= REQUESTS_PER_DAY) {
                throw new BusinessError("application-limit-reached", 429, Map.of("limite", REQUESTS_PER_DAY));
            }
            boolean blocked = db.jdbc().sql("select count(*) from account_block where account_id = ?").param(account)
                    .query(Integer.class).single() > 0;
            db.jdbc().sql("""
                    insert into link_request (id, tenant_id, account_id, name, surnames, birth_date, discarded, created_at)
                    values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?, ?)""")
                    .params(p.id(), account, p.name().trim(), p.surnames().trim(), Date.valueOf(p.birthDate()), blocked, now)
                    .update();
            db.jdbc().sql("insert into link_request_inbox (request_id, account_id, created_at) values (?, ?, ?)")
                    .params(p.id(), account, now).update();
            return p.id();
        });
    }

    // --- Inside the active group -----------------------------------------------------------------------------

    /** The profile as a family will see it, built from the group tables (transaction with group). */
    PublicProfile build() {
        UUID tenant = CurrentContext.tenantRequired();
        Map<String, Object> g = db.jdbc().sql("select name, coalesce(town, ''), verified, enrollment_open from scout_group where id = ?")
                .param(tenant).query((rs, n) -> Map.<String, Object>of("name", rs.getString(1), "town", rs.getString(2),
                        "verified", rs.getBoolean(3), "enrollmentOpen", rs.getBoolean(4))).single();
        Optional<String> round = db.jdbc().sql("select name from round where status = 'open'").query(String.class).optional();
        boolean open = (Boolean) g.get("verified") && (Boolean) g.get("enrollmentOpen") && round.isPresent();
        List<PublicSection> sections = db.jdbc().sql("select type, name, min_age, max_age from section order by min_age")
                .query((rs, n) -> new PublicSection(rs.getString(1), rs.getString(2), rs.getInt(3), rs.getInt(4))).list();
        return new PublicProfile(tenant, (String) g.get("name"), (String) g.get("town"), open,
                open ? round.get() : null, sections);
    }

    /** Rebuilds the active group's public projection, in the caller's transaction. */
    void refresh() {
        UUID tenant = CurrentContext.tenantRequired();
        PublicProfile f = build();
        Map<String, Object> g = db.jdbc().sql("select verified, visibility from scout_group where id = ?").param(tenant)
                .query((rs, n) -> Map.<String, Object>of("verified", rs.getBoolean(1), "visibility", rs.getString(2))).single();
        boolean verified = (Boolean) g.get("verified");
        LocalDate home = db.jdbc().sql("select valid_from from round where status = 'open'").query(LocalDate.class).optional().orElse(null);
        db.jdbc().sql("""
                insert into public_profile (group_id, name, town, search_text, verified, searchable, enrollment_open,
                                           round_name, round_start, sections, updated_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb), ?)
                on conflict (group_id) do update set name = excluded.name, town = excluded.town,
                  search_text = excluded.search_text, verified = excluded.verified, searchable = excluded.searchable,
                  enrollment_open = excluded.enrollment_open, round_name = excluded.round_name,
                  round_start = excluded.round_start, sections = excluded.sections, updated_at = excluded.updated_at""")
                .params(tenant, f.name(), f.town(), normalize(f.name() + " " + f.town()), verified,
                        verified && "searchable".equals(g.get("visibility")), f.enrollmentOpen(), f.roundName(),
                        home == null ? null : Date.valueOf(home), json.writeValueAsString(f.sections()), reads.now())
                .update();
    }

    /** Current link of the active group; creates one if missing. */
    String currentLink() {
        UUID tenant = CurrentContext.tenantRequired();
        return db.jdbc().sql("select code from group_link where group_id = ? and revoked_at is null").param(tenant)
                .query(String.class).optional().orElseGet(this::newLink);
    }

    /** Revokes the current one (if any) and creates another. The previous one stops working at once. */
    String newLink() {
        UUID tenant = CurrentContext.tenantRequired();
        reads.block(tenant);
        Timestamp now = reads.now();
        db.jdbc().sql("update group_link set revoked_at = ? where group_id = ? and revoked_at is null").params(now, tenant).update();
        byte[] b = new byte[16];
        RANDOM.nextBytes(b);
        String code = Base64.getUrlEncoder().withoutPadding().encodeToString(b);
        db.jdbc().sql("insert into group_link (code, group_id, created_at) values (?, ?, ?)").params(code, tenant, now).update();
        return code;
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    private static final String SELECT = "select group_id, name, town, enrollment_open, round_name, sections::text from public_profile";

    private PublicProfile row(ResultSet rs, int n) throws SQLException {
        List<PublicSection> sections = new ArrayList<>(json.readValue(rs.getString(6), new TypeReference<List<PublicSection>>() { }));
        return new PublicProfile(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getBoolean(4), rs.getString(5),
                sections);
    }

    /** Lowercase, without accents or repeated spaces: stored and searched like this. */
    static String normalize(String s) {
        if (s == null) {
            return "";
        }
        String withoutAccents = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return withoutAccents.toLowerCase(Locale.ROOT).trim().replaceAll("\\s+", " ");
    }

    static boolean text(String s, int max) {
        return s != null && !s.isBlank() && s.length() <= max;
    }
}
