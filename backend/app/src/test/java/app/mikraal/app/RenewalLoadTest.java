package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroupTest;
import app.mikraal.app.testing.SyntheticGroups;
import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.app.testing.Tokens;
import app.mikraal.groups.api.RoundTurnover;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.testing.TestDatabase;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Queue;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;

/**
 * Package 10, acceptance criterion: 200 groups open their renewal the same afternoon; reads p95 below 500 ms and writes
 * below 1 s. Real HTTP, PostgreSQL and OpenFGA (on PostgreSQL), 16,000 members, with the production connection pools.
 * {@value #USERS} users at once and no pause between requests, which is more than an afternoon brings. Outside
 * {@code make test}: {@code make load}. The family home, the slowest and most opened read, has to be below the threshold of
 * the reads by itself (package 09). The thresholds are the package's: they are not to be relaxed.
 */
@Tag("load")
@TestPropertySource(properties = "mikraal.db.pool=10")
class RenewalLoadTest extends SyntheticGroupTest {

    static final int GROUPS = 200;
    static final int FAMILIES = 40;
    /** Families of each group that renew their two children during the measurement. */
    static final int RENEWING = 3;
    static final int USERS = 32;
    static final long READ_MS = 500;
    static final long WRITE_MS = 1000;
    static final String HOME = "read home";

    final Map<String, Queue<Long>> times = new ConcurrentHashMap<>();

    @Autowired
    RoundTurnover turnover;

    interface Call {
        HttpResponse<String> run() throws Exception;
    }

    /** {@code kind} starts with «read» or «write». */
    JsonNode timed(String kind, Call c) throws Exception {
        long start = System.nanoTime();
        HttpResponse<String> r = c.run();
        times.computeIfAbsent(kind, k -> new ConcurrentLinkedQueue<>()).add((System.nanoTime() - start) / 1_000_000);
        return ok(r);
    }

    interface Job {
        void run() throws Exception;
    }

    static void together(List<Job> jobs) throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(USERS)) {
            List<Future<?>> all = new ArrayList<>();
            for (Job j : jobs) {
                all.add(pool.submit(() -> {
                    j.run();
                    return null;
                }));
            }
            for (Future<?> f : all) {
                f.get();
            }
        }
    }

    String signIn(SyntheticGroups.Adult who, Group g) throws Exception {
        String token = Tokens.withSecondFactor(who.subject(), sid());
        timed("write choose the group", () -> submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + g.id() + "\"}"));
        return token;
    }

    void open(Group g) throws Exception {
        String token = signIn(g.coordinator(), g);
        timed("read round with its preview", () -> get("/v1/kraal/rounds/" + g.planned(), token));
        timed("write open the renewal", () -> submit("POST", "/v1/kraal/rounds/" + g.planned() + "/open-renewal", token, "{}"));
    }

    void renew(Group g, Family f) throws Exception {
        String token = signIn(f.mother(), g);
        timed(HOME, () -> app("GET", "/v1/family/home", token, null));
        for (UUID m : List.of(f.moves(), f.stays())) {
            timed("read renewal", () -> app("GET", "/v1/family/renewal", token, null));
            save(token, m, stepBody(0, "decision", "continues"));
            save(token, m, stepBody(1, "data", "unchanged"));
            timed("read health record", () -> app("GET", "/v1/family/children/" + m + "/health", token, null));
            save(token, m, stepBody(2, "health", "unchanged"));
            JsonNode r = timed("read renewal", () -> app("GET", "/v1/family/renewal", token, null)).path("renewal");
            save(token, m, "{\"version\":3,\"step\":\"consents\",\"signatures\":[" + signatures(r, member(r, m)) + "]}");
            timed("write complete", () -> complete(token, m));
        }
        timed(HOME, () -> app("GET", "/v1/family/home", token, null));
    }

    void save(String token, UUID member, String body) throws Exception {
        timed("write step", () -> app("PUT", "/v1/family/renewal/members/" + member, token, body));
    }

    void follow(Group g) throws Exception {
        String token = signIn(g.coordinator(), g);
        timed("read tracking", () -> get("/v1/kraal/rounds/" + g.planned() + "/tracking", token));
        timed("read summary", () -> get("/v1/kraal/summary", token));
    }

    static boolean delivered(List<Group> groups) throws Exception {
        try (java.sql.Connection c = TestDatabase.superuser(TestDatabase.url());
             java.sql.PreparedStatement s = c.prepareStatement(
                     "select count(*) from groups.outbox where delivered_at is null and tenant_id = any(?)")) {
            s.setArray(1, c.createArrayOf("uuid", groups.stream().map(Group::id).toArray()));
            try (java.sql.ResultSet rs = s.executeQuery()) {
                rs.next();
                return rs.getLong(1) == 0;
            }
        }
    }

    static long p(List<Long> sorted, double q) {
        return sorted.get((int) Math.ceil(sorted.size() * q) - 1);
    }

    /** Prints a row and returns its p95. */
    static long row(StringBuilder out, String name, List<Long> all) {
        List<Long> sorted = all.stream().sorted().toList();
        out.append(String.format("%-32s %7d %6d %6d %6d %6d%n", name, sorted.size(), p(sorted, 0.5), p(sorted, 0.95), p(sorted, 0.99),
                sorted.get(sorted.size() - 1)));
        return p(sorted, 0.95);
    }

    @Test
    void two_hundred_groups_open_the_same_afternoon() throws Exception {
        long t0 = System.nanoTime();
        List<Group> groups = SyntheticGroups.create(permissions, GROUPS, FAMILIES, LocalDate.now(MADRID).plusDays(30), MADRID);
        long prepared = (System.nanoTime() - t0) / 1_000_000_000;
        try {
            // Warm up the process on one group; its times do not count.
            open(groups.get(0));
            for (int i = RENEWING; i < 20; i++) {
                renew(groups.get(0), groups.get(0).families().get(i));
            }
            times.clear();

            long start = System.nanoTime();
            List<Job> opening = new ArrayList<>();
            groups.subList(1, GROUPS).forEach(g -> opening.add(() -> open(g)));
            together(opening);
            List<Job> renewing = new ArrayList<>();
            for (int i = 0; i < RENEWING; i++) {
                int n = i;
                for (Group g : groups) {
                    renewing.add(() -> renew(g, g.families().get(n)));
                }
                groups.forEach(g -> renewing.add(() -> follow(g)));
            }
            together(renewing);
            double seconds = (System.nanoTime() - start) / 1e9;

            StringBuilder out = new StringBuilder(String.format("%n%-32s %7s %6s %6s %6s %6s%n", "milliseconds", "n", "p50", "p95", "p99", "max"));
            List<Long> reads = new ArrayList<>();
            List<Long> writes = new ArrayList<>();
            Map<String, Long> p95 = new TreeMap<>();
            new TreeMap<>(times).forEach((k, v) -> {
                p95.put(k, row(out, k, List.copyOf(v)));
                (k.startsWith("read") ? reads : writes).addAll(v);
            });
            long read = row(out, "READS", reads);
            long write = row(out, "WRITES", writes);
            // The night the round starts, for all of them: one pass of the task and the delivery of its events.
            goTo(groups.get(0).start(), MADRID);
            long night = System.nanoTime();
            assertThat(turnover.review().rounds()).isEqualTo(GROUPS);
            long turned = (System.nanoTime() - night) / 1_000_000;
            for (int i = 0; i < 20 && !delivered(groups); i++) {
                dispatcher.dispatch();
            }
            assertThat(delivered(groups)).as("events of the turnover delivered").isTrue();
            out.append(String.format("turnover of the %d groups: %d ms; with their events delivered: %d ms%n", GROUPS, turned,
                    (System.nanoTime() - night) / 1_000_000));
            int total = reads.size() + writes.size();
            out.append(String.format(java.util.Locale.ROOT, "%d groups, %d members, %d users at once, %d requests in %.0f s (%.0f/s); "
                    + "data prepared in %d s; %d processors shared by backend, PostgreSQL, OpenFGA and this client%n", GROUPS,
                    GROUPS * FAMILIES * 2, USERS, total, seconds, total / seconds, prepared, Runtime.getRuntime().availableProcessors()));
            System.out.println(out);
            assertThat(sql(groups.get(5).id(), "select count(*) from groups.renewal where status = 'completed'"))
                    .isEqualTo(String.valueOf(RENEWING * 2));
            // On its own too: among all the reads, a slow home does not show (package 09, S146).
            assertThat(p95.get(HOME)).as("p95 of the family home%s", out).isLessThan(READ_MS);
            assertThat(read).as("p95 of the reads%s", out).isLessThan(READ_MS);
            assertThat(write).as("p95 of the writes%s", out).isLessThan(WRITE_MS);
        } finally {
            ((AdjustableClock) clock).reset();
            SyntheticGroups.remove(groups);
        }
    }
}
