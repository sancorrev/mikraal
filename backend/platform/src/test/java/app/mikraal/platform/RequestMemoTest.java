package app.mikraal.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RequestMemo;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class RequestMemoTest {

    static final Context ANA = Context.ofAccount(new UUID(1, 1), new UUID(2, 1));

    final AtomicInteger reads = new AtomicInteger();

    int read() {
        return RequestMemo.of("n", reads::incrementAndGet);
    }

    @Test
    void it_reads_once_while_open_and_nothing_is_left_for_the_next_request() {
        CurrentContext.with(ANA, () -> {
            assertThat(RequestMemo.<Integer>during(() -> read() + read())).isEqualTo(2);
            assertThat(RequestMemo.<Integer>during(this::read)).isEqualTo(2);
            // Without one open, every read is a read.
            assertThat(read()).isEqualTo(3);
            assertThat(read()).isEqualTo(4);
        });
    }

    @Test
    void another_account_or_group_never_finds_what_was_read_for_the_first() {
        RequestMemo.during(() -> {
            assertThat(CurrentContext.<Integer>with(ANA, this::read)).isEqualTo(1);
            assertThat(CurrentContext.<Integer>with(Context.ofAccount(new UUID(1, 1), new UUID(2, 2)), this::read)).isEqualTo(2);
            assertThat(CurrentContext.<Integer>with(Context.ofAccount(new UUID(1, 2), new UUID(2, 1)), this::read)).isEqualTo(3);
            assertThat(read()).as("without a context").isEqualTo(4);
            assertThat(CurrentContext.<Integer>with(ANA, this::read)).isEqualTo(1);
            // Nor does another thread, even of the same request.
            assertThat(CompletableFuture.supplyAsync(() -> CurrentContext.<Integer>with(ANA, this::read)).join()).isEqualTo(5);
            return null;
        });
    }

    @Test
    void a_failure_is_not_remembered_and_closes_it() {
        CurrentContext.with(ANA, () -> {
            assertThatThrownBy(() -> RequestMemo.during(() -> {
                assertThatThrownBy(() -> RequestMemo.of("n", () -> {
                    throw new IllegalStateException("first");
                })).hasMessage("first");
                assertThat(read()).isEqualTo(1);
                throw new IllegalStateException("second");
            })).hasMessage("second");
            assertThat(read()).isEqualTo(2);
            assertThat(read()).isEqualTo(3);
        });
    }
}
