package app.mikraal.activities.internal;

import app.mikraal.access.api.Forbidden;
import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.CalendarLinks;
import app.mikraal.groups.api.Groups;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Package 12. The calendar links. A link only says whose calendar it is: what it shows is decided each time it is opened, by
 * the rights that account has then, with the same query as the app's calendar.
 */
class CalendarLinksJdbc implements CalendarLinks {

    private static final int TOKEN_BYTES = 32;
    private static final Pattern TOKEN = Pattern.compile("^[A-Za-z0-9_-]{43}$");
    private static final int DAYS_BEFORE = 30;
    private static final int DAYS_AHEAD = 365;

    private record Owner(UUID account, UUID tenant) {
    }

    private final ModuleDb db;
    private final Activities activities;
    private final ActivityFollowers followers;
    private final Groups groups;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    CalendarLinksJdbc(ModuleDb db, Activities activities, ActivityFollowers followers, Groups groups, Clock clock) {
        this.db = db;
        this.activities = activities;
        this.followers = followers;
        this.groups = groups;
        this.clock = clock;
    }

    private static UUID account() {
        return CurrentContext.accountId().orElseThrow(Forbidden::new);
    }

    @Override
    public Optional<Instant> mine() {
        UUID account = account();
        UUID tenant = CurrentContext.tenantRequired();
        return db.tx().readOnly(() -> db.jdbc().sql("select created_at from calendar_link where tenant_id = ? and account_id = ?")
                .params(tenant, account).query((rs, n) -> rs.getTimestamp(1).toInstant()).optional());
    }

    @Override
    public Created create() {
        if (followers.me().members().isEmpty()) {
            throw new Forbidden();
        }
        byte[] bytes = new byte[TOKEN_BYTES];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        UUID account = account();
        UUID tenant = CurrentContext.tenantRequired();
        // As it is stored, so that both answers say the same.
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        db.tx().inGroup(() -> db.jdbc().sql("""
                insert into calendar_link (token_sha256, tenant_id, account_id, created_at) values (?, ?, ?, ?)
                on conflict (tenant_id, account_id) do update set token_sha256 = excluded.token_sha256, created_at = excluded.created_at""")
                .params(sha256(token), tenant, account, Timestamp.from(now)).update());
        return new Created(token, now);
    }

    @Override
    public void revoke() {
        UUID account = account();
        UUID tenant = CurrentContext.tenantRequired();
        db.tx().inGroup(() -> db.jdbc().sql("delete from calendar_link where tenant_id = ? and account_id = ?")
                .params(tenant, account).update());
    }

    @Override
    public Optional<String> open(String token) {
        if (token == null || !TOKEN.matcher(token).matches()) {
            return Optional.empty();
        }
        return db.tx().withoutGroup(() -> db.jdbc().sql("select account_id, tenant_id from calendar_link where token_sha256 = ?")
                .param(sha256(token)).query((rs, n) -> new Owner(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).optional())
                .map(o -> CurrentContext.with(Context.ofAccount(o.account(), o.tenant()), () -> write(o.tenant())));
    }

    private String write(UUID tenant) {
        LocalDate today = LocalDate.ofInstant(clock.instant(), groups.timeZone(tenant).orElseThrow());
        return ICalendar.write(groups.name(tenant).orElseThrow(), activities.calendar(today.minusDays(DAYS_BEFORE), today.plusDays(DAYS_AHEAD), null),
                clock.instant());
    }

    private static String sha256(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
