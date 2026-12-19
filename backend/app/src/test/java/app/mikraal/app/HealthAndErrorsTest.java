package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.Tokens;
import java.net.http.HttpResponse;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class HealthAndErrorsTest extends IntegrationTest {

    @Test
    void health_responds_without_session() throws Exception {
        HttpResponse<String> r = get("/health", null);
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.headers().firstValue("Content-Type")).hasValueSatisfying(v -> assertThat(v).startsWith("application/json"));
        assertThat(r.body()).isEqualTo("{\"status\":\"ok\"}");
    }

    @Test
    void a_failure_returns_problem_json_without_traces_or_internal_message() throws Exception {
        HttpResponse<String> r = get("/v1/test/failure", Tokens.of(SeedData.subject("ana"), sid()));
        assertThat(problem(r, 500, "internal-error").path("id").asString()).isNotBlank();
        assertThat(r.body())
                .doesNotContain("Lucía").doesNotContain("IllegalStateException").doesNotContain("at app.mikraal")
                .doesNotContain("trace").doesNotContain("exception");
    }

    @Test
    void without_token_responds_401_in_problem_json() throws Exception {
        HttpResponse<String> r = get("/v1/test/context", null);
        problem(r, 401, "unauthenticated");
    }

    @Test
    void a_token_from_another_issuer_audience_or_expired_is_invalid() throws Exception {
        String subject = SeedData.subject("ana");
        Instant then = Instant.now().plusSeconds(300);
        for (String token : new String[] {
            Tokens.sign(subject, sid(), "https://other.issuer/realms/mikraal", Tokens.AUDIENCE, then),
            Tokens.sign(subject, sid(), Tokens.ISSUER, "other-api", then),
            Tokens.sign(subject, sid(), Tokens.ISSUER, Tokens.AUDIENCE, Instant.now().minusSeconds(600)),
            "not.is.a.token"}) {
            HttpResponse<String> r = get("/v1/test/context", token);
            problem(r, 401, "unauthenticated");
        }
    }

    @Test
    void a_missing_route_responds_404_in_problem_json() throws Exception {
        HttpResponse<String> r = get("/v1/family/does-not-exist", Tokens.of(SeedData.subject("ana"), sid()),
                "Mikraal-App", "android/1.0.0");
        problem(r, 404, "not-found");
    }

    @Test
    void the_clock_can_be_moved_locally() throws Exception {
        HttpResponse<String> r = submit("PUT", "/v1/dev/clock", null, "{\"now\":\"2032-06-15T10:00:00Z\"}");
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.body()).contains("2032-06-15T10:00");
        assertThat(submit("DELETE", "/v1/dev/clock", null, null).body()).contains("\"skewSeconds\":0");
    }
}
