package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.Permissions;
import app.mikraal.groups.api.HomeReadAhead;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.db.ModuleDbFactory;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.language.TextCatalog;
import app.mikraal.platform.outbox.EventErrors;
import app.mikraal.platform.outbox.SchemaRegistry;
import app.mikraal.platform.pending.PendingProvider;
import app.mikraal.platform.testing.TestDatabase;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.metrics.IMetricsTracker;
import java.time.Clock;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.MapPropertySource;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 09. An area of the family home is added with its class and its bean, and nothing else: the module's own
 * configuration, untouched, with one more area that only this test knows. Real PostgreSQL; the other modules are mocks.
 */
class HomeReadsTest {

    static final UUID ACCOUNT = Ids.newId();
    static final UUID GROUP = Ids.newId();
    static final Set<String> WITH_FIRST_READ = Set.of("health", "data-changes", "enrollments", "update-periods", "renewal", "new-area");
    static final AtomicInteger CONNECTIONS = new AtomicInteger();

    static AnnotationConfigApplicationContext context;

    /** What someone adding an area writes: one class with its first read… */
    static final class NewArea implements PendingProvider, HomeFirstRead {
        private final ModuleDb db;
        final AtomicInteger reads = new AtomicInteger();
        volatile boolean sharedTransaction;
        volatile RuntimeException failure;
        volatile boolean unreadable;

        NewArea(ModuleDb db) {
            this.db = db;
        }

        private int read() {
            return RequestMemo.of("groups.test-new-area", () -> db.tx().readOnly(() -> {
                reads.incrementAndGet();
                if (failure != null) {
                    throw failure;
                }
                return db.jdbc().sql(unreadable ? "select missing from section" : "select count(*) from section")
                        .query(Integer.class).single();
            }));
        }

        @Override
        public void firstRead(UUID account, Set<UUID> me) {
            sharedTransaction = TransactionSynchronizationManager.isActualTransactionActive()
                    && TransactionSynchronizationManager.isCurrentTransactionReadOnly();
            read();
        }

        @Override
        public String key() {
            return "new-area";
        }

        @Override
        public Snapshot snapshot() {
            read();
            return Snapshot.empty();
        }
    }

    /** … and its bean. The rest stands in for the other modules and the platform. */
    @Configuration(proxyBeanMethods = false)
    @Import({GroupsConfiguration.class, GroupsJdbc.class})
    static class WithOneMoreArea {

        @Bean
        NewArea newArea(@Qualifier("groupsDb") ModuleDb db) {
            return new NewArea(db);
        }

        /** Only what the home needs is created: neither tasks nor the rest of the module. */
        @Bean
        static BeanFactoryPostProcessor lazy() {
            return f -> Stream.of(f.getBeanDefinitionNames()).forEach(n -> f.getBeanDefinition(n).setLazyInit(true));
        }

        @Bean
        ModuleDbFactory databases() {
            return new ModuleDbFactory(TestDatabase.properties());
        }

        @Bean
        Clock clock() {
            return Clock.systemUTC();
        }

        @Bean
        JsonMapper json() {
            return JsonMapper.builder().build();
        }

        @Bean
        Accounts accounts() {
            Accounts a = mock(Accounts.class);
            when(a.myLinks()).thenReturn(List.of(new Accounts.Link(GROUP, Ids.newId())));
            return a;
        }

        @Bean
        Permissions permissions() {
            return mock(Permissions.class);
        }

        @Bean
        SchemaRegistry schemas() {
            return mock(SchemaRegistry.class);
        }

        @Bean
        EventErrors eventErrors() {
            return mock(EventErrors.class);
        }

        @Bean
        Audit audit() {
            return mock(Audit.class);
        }

        @Bean
        FieldEncryption encryption() {
            return mock(FieldEncryption.class);
        }

        @Bean
        EmailChannel email() {
            return mock(EmailChannel.class);
        }

        @Bean
        TextCatalog texts() {
            return mock(TextCatalog.class);
        }
    }

    @BeforeAll
    static void start() {
        context = new AnnotationConfigApplicationContext();
        context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("test",
                Map.of("mikraal.groups.family-app-origin", "http://localhost:3000")));
        context.register(WithOneMoreArea.class);
        context.refresh();
        // Counts how many times something waits for a connection of the module.
        ((HikariDataSource) context.getBean("groupsDb", ModuleDb.class).dataSource()).setMetricsTrackerFactory((name, stats) ->
                new IMetricsTracker() {
                    @Override
                    public void recordConnectionAcquiredNanos(long nanos) {
                        CONNECTIONS.incrementAndGet();
                    }
                });
    }

    @AfterAll
    static void stop() {
        context.close();
    }

    @BeforeEach
    void reset() {
        area().reads.set(0);
        area().sharedTransaction = false;
        area().failure = null;
        area().unreadable = false;
    }

    static NewArea area() {
        return context.getBean(NewArea.class);
    }

    static Collection<PendingProvider> providers() {
        return context.getBeansOfType(PendingProvider.class).values();
    }

    static void home(Runnable action) {
        // Everything is created before counting.
        providers();
        HomeReadAhead home = context.getBean(HomeReadAhead.class);
        CurrentContext.with(Context.ofAccount(ACCOUNT, GROUP), () -> RequestMemo.during(() -> {
            CONNECTIONS.set(0);
            home.readAhead();
            action.run();
            return null;
        }));
    }

    @Test
    void a_new_area_is_read_with_the_others_just_by_adding_its_class_and_its_bean() {
        home(() -> {
            assertThat(area().sharedTransaction).isTrue();
            assertThat(CONNECTIONS).as("one transaction for every area").hasValue(1);
            assertThat(providers()).extracting(PendingProvider::key).containsAll(WITH_FIRST_READ);
            providers().stream().filter(p -> WITH_FIRST_READ.contains(p.key())).forEach(p -> {
                assertThat(p.snapshot()).as(p.key()).isEqualTo(PendingProvider.Snapshot.empty());
                assertThat(CONNECTIONS).as("%s finds its first read done", p.key()).hasValue(1);
            });
            assertThat(area().reads).hasValue(1);
        });
    }

    @Test
    void permissions_are_not_asked_while_the_connection_is_held() {
        home(() -> verifyNoInteractions(context.getBean(Permissions.class)));
    }

    @Test
    void an_area_that_fails_in_any_way_does_not_take_the_others_down() {
        area().failure = new IllegalStateException("forced failure");
        failsAlone();
        area().failure = null;
        area().unreadable = true;
        failsAlone();
    }

    private static void failsAlone() {
        home(() -> providers().forEach(p -> {
            if (p == area()) {
                assertThatThrownBy(p::snapshot).isInstanceOf(RuntimeException.class);
            } else {
                assertThat(p.snapshot()).as(p.key()).isEqualTo(PendingProvider.Snapshot.empty());
            }
        }));
    }

    @Test
    void without_an_active_group_nothing_is_read() {
        CurrentContext.with(Context.ofAccount(ACCOUNT, null), () -> {
            CONNECTIONS.set(0);
            context.getBean(HomeReadAhead.class).readAhead();
        });
        assertThat(area().reads).hasValue(0);
        assertThat(CONNECTIONS).hasValue(0);
    }

    @Test
    void nothing_is_kept_for_the_next_home() {
        home(() -> { });
        home(() -> { });
        assertThat(area().reads).hasValue(2);
    }
}
