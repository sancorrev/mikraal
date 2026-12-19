package app.mikraal.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.EventReceived;
import app.mikraal.platform.outbox.EventWithoutGroup;
import app.mikraal.platform.outbox.Dispatcher;
import app.mikraal.platform.testing.TestDatabase;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class OutboxTest {

    static PlatformEnvironment environment;
    static final UUID BREZO = Ids.newId();
    static final UUID DRAGO = Ids.newId();
    static final List<EventReceived> RECEIVED = new CopyOnWriteArrayList<>();
    static Dispatcher dispatcher;

    /** access module consumer that records what it receives, and fails if the event asks for it. */
    static final EventConsumer CONSUMER = new EventConsumer() {
        @Override
        public String name() {
            return "access.test";
        }

        @Override
        public Set<String> types() {
            return Set.of("groups.test-done.v1");
        }

        @Override
        public ModuleDb module() {
            return environment.access;
        }

        @Override
        public void process(EventReceived event) {
            if (event.data().path("fail").asBoolean(false)) {
                throw new IllegalStateException("forced failure");
            }
            RECEIVED.add(event);
        }
    };

    @BeforeAll
    static void prepare() {
        environment = new PlatformEnvironment(TestDatabase.newDatabase(), 3);
        dispatcher = new Dispatcher(List.of(environment.groupsOutbox), List.of(CONSUMER), () -> List.of(BREZO, DRAGO),
                environment.errors, environment.json, environment.clock, 3);
    }

    @AfterAll
    static void close() {
        environment.close();
    }

    @BeforeEach
    void clean() {
        RECEIVED.clear();
        environment.clock.reset();
    }

    private static UUID publish(UUID group, Map<String, Object> data) {
        return CurrentContext.with(Context.system(group), () -> environment.group.tx().inGroup(
                () -> environment.groupsOutbox.publish(Event.of("groups.test-done.v1", data))));
    }

    @Test
    void the_event_leaves_in_a_cloudevents_envelope_and_reaches_the_consumer_with_its_group() {
        UUID thing = Ids.newId();
        UUID id = publish(BREZO, Map.of("thingId", thing.toString()));
        JsonNode over = CurrentContext.with(Context.system(BREZO), () -> environment.group.tx().inGroup(() ->
                environment.json.readTree(environment.group.jdbc().sql("select envelope::text from outbox where id = ?")
                        .param(id).query(String.class).single())));
        assertThat(over.path("specversion").asString()).isEqualTo("1.0");
        assertThat(over.path("type").asString()).isEqualTo("groups.test-done.v1");
        assertThat(over.path("source").asString()).isEqualTo("/mikraal/groups");
        assertThat(over.path("tenantid").asString()).isEqualTo(BREZO.toString());
        assertThat(over.path("schemaversion").asInt()).isEqualTo(1);

        dispatcher.dispatch();

        assertThat(RECEIVED).singleElement().satisfies(e -> {
            assertThat(e.id()).isEqualTo(id);
            assertThat(e.tenantId()).isEqualTo(BREZO);
            assertThat(e.data().path("thingId").asString()).isEqualTo(thing.toString());
        });
    }

    @Test
    void if_the_transaction_rolls_back_the_event_does_not_leave() {
        UUID thing = Ids.newId();
        assertThatThrownBy(() -> CurrentContext.with(Context.system(BREZO), () -> environment.group.tx().inGroup(() -> {
            environment.groupsOutbox.publish(Event.of("groups.test-done.v1", Map.of("thingId", thing.toString())));
            throw new IllegalStateException("rolled back");
        }))).hasMessage("rolled back");

        dispatcher.dispatch();

        assertThat(RECEIVED).noneMatch(e -> e.data().path("thingId").asString().equals(thing.toString()));
        long inOutbox = CurrentContext.with(Context.system(BREZO), () -> environment.group.tx().inGroup(() ->
                environment.group.jdbc().sql("select count(*) from outbox where envelope->'data'->>'cosaId' = ?")
                        .param(thing.toString()).query(Long.class).single()));
        assertThat(inOutbox).isZero();
    }

    @Test
    void a_consumer_receiving_the_same_event_twice_acts_once() {
        UUID id = publish(DRAGO, Map.of("thingId", Ids.newId().toString()));
        dispatcher.dispatch();
        // Simulates a second delivery (for example, the instance died before marking it delivered).
        CurrentContext.with(Context.system(DRAGO), () -> environment.group.tx().inGroup(() ->
                environment.group.jdbc().sql("update outbox set delivered_at = null where id = ?").param(id).update()));
        dispatcher.dispatch();

        assertThat(RECEIVED).filteredOn(e -> e.id().equals(id)).hasSize(1);
        long processed = CurrentContext.with(Context.system(DRAGO), () -> environment.access.tx().inGroup(() ->
                environment.access.jdbc().sql("select count(*) from processed_events where event_id = ?")
                        .param(id).query(Long.class).single()));
        assertThat(processed).isEqualTo(1);
    }

    @Test
    void a_failing_consumer_is_retried_and_after_exhausting_attempts_goes_to_errors() {
        UUID id = publish(BREZO, Map.of("thingId", Ids.newId().toString(), "fail", true));
        dispatcher.dispatch();
        assertThat(status(id)).containsEntry("attempts", 1).containsEntry("fallido", false);
        // Before the backoff it is not retried.
        dispatcher.dispatch();
        assertThat(status(id)).containsEntry("attempts", 1);
        // After the backoff, it is; on the third attempt it is failed.
        environment.clock.set(environment.clock.instant().plus(Duration.ofHours(2)));
        dispatcher.dispatch();
        environment.clock.set(environment.clock.instant().plus(Duration.ofHours(2)));
        dispatcher.dispatch();
        assertThat(status(id)).containsEntry("attempts", 3).containsEntry("fallido", true);
        assertThat(errors(id)).isEqualTo(1);
    }

    @Test
    void an_event_without_group_goes_to_the_error_table_and_is_not_published() {
        UUID before = Ids.newId();
        assertThatThrownBy(() -> environment.group.tx().withoutGroup(() ->
                environment.groupsOutbox.publish(new Event(before, "groups.test-done.v1", Map.of("thingId", before.toString())))))
                .isInstanceOf(EventWithoutGroup.class);
        assertThat(errors(before)).isEqualTo(1);
    }

    @Test
    void an_event_violating_or_lacking_its_schema_is_not_published() {
        assertThatThrownBy(() -> publish(BREZO, Map.of("other", "x"))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CurrentContext.with(Context.system(BREZO), () -> environment.group.tx().inGroup(
                () -> environment.groupsOutbox.publish(Event.of("groups.does-not-exist.v1", Map.of())))))
                .hasMessageContaining("No schema");
    }

    @Test
    void each_pass_walks_groups_one_by_one_and_each_event_arrives_with_its_group() {
        UUID b = publish(BREZO, Map.of("thingId", Ids.newId().toString()));
        UUID d = publish(DRAGO, Map.of("thingId", Ids.newId().toString()));
        dispatcher.dispatch();
        assertThat(RECEIVED).anySatisfy(e -> assertThat(e.id().equals(b) && e.tenantId().equals(BREZO)).isTrue());
        assertThat(RECEIVED).anySatisfy(e -> assertThat(e.id().equals(d) && e.tenantId().equals(DRAGO)).isTrue());
    }

    private static Map<String, Object> status(UUID id) {
        return CurrentContext.with(Context.system(BREZO), () -> environment.group.tx().inGroup(() ->
                environment.group.jdbc().sql("select attempts, failed_at is not null as fallido from outbox where id = ?")
                        .param(id).query((rs, n) -> Map.<String, Object>of("attempts", rs.getInt(1), "fallido", rs.getBoolean(2)))
                        .single()));
    }

    private static long errors(UUID eventId) {
        return environment.platform.tx().withoutGroup(() -> environment.platform.jdbc()
                .sql("select count(*) from event_errors where event_id = ?").param(eventId).query(Long.class).single());
    }
}
