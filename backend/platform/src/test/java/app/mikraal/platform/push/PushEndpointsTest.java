package app.mikraal.platform.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** The client says where the server has to make a request: only to the known push services, never to an internal address. */
class PushEndpointsTest {

    static final PushEndpoints ALLOWED = new PushEndpoints(List.of("fcm.googleapis.com", "updates.push.services.mozilla.com",
            "web.push.apple.com", "*.notify.windows.com"));

    @ParameterizedTest
    @ValueSource(strings = {
        "https://fcm.googleapis.com/fcm/send/abc:APA91b-_x",
        "https://updates.push.services.mozilla.com/wpush/v2/gAAAAAB",
        "https://web.push.apple.com/QGuQyavXutnMH",
        "https://wns2-par02p.notify.windows.com/w/?token=BQYAAAC%2fx%3d",
    })
    void the_ones_browsers_give_are_allowed(String endpoint) {
        assertThat(ALLOWED.allows(endpoint)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        // Not a push service.
        "https://example.com/x", "https://localhost/x", "https://postgres/x", "https://openfga:8080/x",
        "https://127.0.0.1/x", "https://10.0.0.5/x", "https://169.254.169.254/latest/meta-data/", "https://[::1]/x",
        "https://[::ffff:169.254.169.254]/x", "https://2130706433/x", "https://0x7f000001/x", "https://127.1/x",
        // It only looks like one.
        "https://fcm.googleapis.com.example.com/x", "https://evilfcm.googleapis.com/x", "https://x.fcm.googleapis.com/x",
        "https://notify.windows.com/x", "https://evilnotify.windows.com/x", "https://a.notify.windows.com.example.com/x",
        "https://fcm.googleapis.com@127.0.0.1/x", "https://127.0.0.1#fcm.googleapis.com/x", "https://127.0.0.1/fcm.googleapis.com",
        "https://127.0.0.1\\@fcm.googleapis.com/x", "https://fcm.googleapis.com\\.example.com/x", "https://fcm.googleapis.com%2eexample.com/x",
        "https://fcm.googleapis.com./x", "https://ｆcm.googleapis.com/x",
        // The right one, but not as a browser writes it.
        "http://fcm.googleapis.com/x", "ftp://fcm.googleapis.com/x", "//fcm.googleapis.com/x", "file:///etc/passwd",
        "https://user:pass@fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://fcm.googleapis.com:443/x",
        "https://fcm.googleapis.com:/x", "https://FCM.googleapis.com/x", "HTTPS://fcm.googleapis.com/x",
        "https://fcm.googleapis.com", "https://fcm.googleapis.com/x#y", " https://fcm.googleapis.com/x",
        "https://fcm.googleapis.com/x y", "https://fcm.googleapis.com/x\r\nHost: internal", "", "nothing"
    })
    void anything_else_is_not(String endpoint) {
        assertThat(ALLOWED.allows(endpoint)).isFalse();
    }

    @Test
    void neither_none_nor_one_without_end() {
        assertThat(ALLOWED.allows(null)).isFalse();
        String base = "https://fcm.googleapis.com/";
        assertThat(ALLOWED.allows(base + "x".repeat(PushEndpoints.MAX_LENGTH - base.length()))).isTrue();
        assertThat(ALLOWED.allows(base + "x".repeat(PushEndpoints.MAX_LENGTH - base.length() + 1))).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"*", "*.com", "", "localhost", "127.0.0.1", "https://fcm.googleapis.com", "a.*.example.com", "Fcm.googleapis.com"})
    void a_list_that_would_open_the_door_does_not_start(String host) {
        assertThatThrownBy(() -> new PushEndpoints(List.of(host))).isInstanceOf(IllegalStateException.class);
    }
}
