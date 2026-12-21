package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.groups.api.Documents;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Package 05: the computed state of a document. */
class DocumentStatesTest {

    static final UUID ROUND = UUID.fromString("019af232-0000-7000-8000-000000000001");
    static final UUID PREVIOUS = UUID.fromString("019af232-0000-7000-8000-000000000002");
    static final LocalDate TODAY = LocalDate.of(2026, 12, 20);

    @Test
    void without_a_version_it_is_missing_or_in_review() {
        assertThat(DocumentStates.status(null, ROUND, false, TODAY)).isEqualTo(Documents.MISSING);
        assertThat(DocumentStates.status(null, ROUND, true, TODAY)).isEqualTo(Documents.IN_REVIEW);
    }

    @Test
    void with_an_expiry_date_it_expires_on_that_day_and_warns_thirty_days_before() {
        LocalDate expiry = TODAY.plusDays(40);
        DocumentStates.Version v = new DocumentStates.Version("expiry-date", PREVIOUS, expiry);
        assertThat(DocumentStates.status(v, ROUND, false, TODAY)).isEqualTo(Documents.UP_TO_DATE);
        assertThat(DocumentStates.status(v, ROUND, false, expiry.minusDays(31))).isEqualTo(Documents.UP_TO_DATE);
        assertThat(DocumentStates.status(v, ROUND, false, expiry.minusDays(30))).isEqualTo(Documents.EXPIRING_SOON);
        assertThat(DocumentStates.status(v, ROUND, false, expiry.minusDays(1))).isEqualTo(Documents.EXPIRING_SOON);
        assertThat(DocumentStates.status(v, ROUND, false, expiry)).isEqualTo(Documents.EXPIRED);
        // A delivery under review does not hide the state of the current version.
        assertThat(DocumentStates.status(v, ROUND, true, expiry)).isEqualTo(Documents.EXPIRED);
    }

    @Test
    void a_version_valid_for_a_round_does_not_count_in_the_next_one() {
        DocumentStates.Version old = new DocumentStates.Version("round", PREVIOUS, null);
        assertThat(DocumentStates.status(old, ROUND, false, TODAY)).isEqualTo(Documents.MISSING);
        assertThat(DocumentStates.status(new DocumentStates.Version("round", ROUND, null), ROUND, false, TODAY))
                .isEqualTo(Documents.UP_TO_DATE);
        assertThat(DocumentStates.status(new DocumentStates.Version("permanent", PREVIOUS, null), ROUND, false, TODAY))
                .isEqualTo(Documents.UP_TO_DATE);
    }

    @Test
    void what_needs_action_comes_first_and_only_if_it_counts() {
        assertThat(DocumentStates.actionNeeded(Documents.MISSING, true)).isTrue();
        assertThat(DocumentStates.actionNeeded(Documents.EXPIRED, true)).isTrue();
        assertThat(DocumentStates.actionNeeded(Documents.MISSING, false)).isFalse();
        assertThat(DocumentStates.actionNeeded(Documents.IN_REVIEW, true)).isFalse();
        assertThat(DocumentStates.rank(Documents.MISSING, true, false))
                .isLessThan(DocumentStates.rank(Documents.IN_REVIEW, true, true));
        assertThat(DocumentStates.rank(Documents.EXPIRING_SOON, true, true))
                .isLessThan(DocumentStates.rank(Documents.UP_TO_DATE, true, true));
        assertThat(DocumentStates.rank(Documents.UP_TO_DATE, true, true))
                .isLessThan(DocumentStates.rank(Documents.MISSING, false, false));
        assertThat(DocumentStates.upToDate(Documents.EXPIRING_SOON)).isTrue();
        assertThat(DocumentStates.upToDate(Documents.IN_REVIEW)).isFalse();
    }
}
