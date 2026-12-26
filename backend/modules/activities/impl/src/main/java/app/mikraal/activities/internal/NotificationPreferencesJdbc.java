package app.mikraal.activities.internal;

import app.mikraal.access.api.Forbidden;
import app.mikraal.activities.api.NotificationPreferences;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Package 11. Protected by account (RLS); the queue reads them as the account it is about to tell something. */
class NotificationPreferencesJdbc implements NotificationPreferences {

    record Channels(boolean push, boolean email) {
        static final Channels BOTH = new Channels(true, true);
    }

    private final ModuleDb db;
    private final Clock clock;

    NotificationPreferencesJdbc(ModuleDb db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    private static List<Topic> topics() {
        return Arrays.stream(Topic.values()).filter(t -> t.type() != null).toList();
    }

    private static Optional<Topic> topic(String type) {
        return topics().stream().filter(t -> t.type().equals(type)).findFirst();
    }

    @Override
    public List<Preference> mine() {
        CurrentContext.accountId().orElseThrow(Forbidden::new);
        return db.tx().withoutGroup(this::view);
    }

    @Override
    public List<Preference> change(List<Choice> choices) {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        Map<Topic, Choice> chosen = new EnumMap<>(Topic.class);
        boolean valid = choices != null && !choices.isEmpty();
        for (Choice c : valid ? choices : List.<Choice>of()) {
            Optional<Topic> t = c == null || c.push() == null || c.email() == null ? Optional.empty() : topic(c.type());
            valid &= t.isPresent() && chosen.put(t.get(), c) == null;
        }
        if (!valid) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", List.of("preferences")));
        }
        List<String> silent = chosen.entrySet().stream()
                .filter(e -> !e.getKey().canSilence() && !e.getValue().push() && !e.getValue().email())
                .map(e -> e.getKey().type()).toList();
        if (!silent.isEmpty()) {
            throw new BusinessError("notification-channel-required", 400, Map.of("types", silent));
        }
        Timestamp now = Timestamp.from(clock.instant());
        return db.tx().withoutGroup(() -> {
            // In the enum's order: two changes at once wait for each other instead of deadlocking.
            chosen.forEach((t, c) -> db.jdbc().sql("""
                    insert into notification_preference (account_id, type, push, email, updated_at) values (?, ?, ?, ?, ?)
                    on conflict (account_id, type) do update set push = excluded.push, email = excluded.email,
                      updated_at = excluded.updated_at""")
                    .params(account, t.type(), c.push(), c.email(), now).update());
            return view();
        });
    }

    private List<Preference> view() {
        Map<Topic, Channels> saved = saved();
        return topics().stream().map(t -> {
            Channels c = saved.getOrDefault(t, Channels.BOTH);
            return new Preference(t.type(), c.push(), c.email(), t.canSilence());
        }).toList();
    }

    private Map<Topic, Channels> saved() {
        Map<Topic, Channels> r = new EnumMap<>(Topic.class);
        db.jdbc().sql("select type, push, email from notification_preference")
                .query((rs, n) -> r.put(topic(rs.getString(1)).orElseThrow(), new Channels(rs.getBoolean(2), rs.getBoolean(3))))
                .list();
        return r;
    }

    /** What that account chose for the topic, for the queue. */
    Channels of(UUID account, Topic topic) {
        if (topic.type() == null) {
            return Channels.BOTH;
        }
        return CurrentContext.with(Context.ofAccount(account, null), () -> db.tx().withoutGroupNew(this::saved))
                .getOrDefault(topic, Channels.BOTH);
    }
}
