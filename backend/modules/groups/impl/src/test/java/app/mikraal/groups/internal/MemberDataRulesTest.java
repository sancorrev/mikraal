package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.groups.api.MemberDataChanges.Address;
import app.mikraal.groups.api.MemberDataChanges.Decision;
import app.mikraal.groups.api.MemberDataChanges.MemberData;
import app.mikraal.groups.api.MemberDataChanges.NewChange;
import app.mikraal.platform.errors.BusinessError;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Package 08: rules of a data change, without a database. Made-up values. */
class MemberDataRulesTest {

    static final LocalDate TODAY = LocalDate.of(2026, 12, 22);
    static final MemberData EMPTY = new MemberData(null, null, null, null, null, null);

    @SuppressWarnings("unchecked")
    static List<String> fields(Runnable r) {
        try {
            r.run();
        } catch (BusinessError e) {
            assertThat(e.code()).isEqualTo("invalid-request");
            return (List<String>) e.details().get("fields");
        }
        throw new AssertionError("Expected invalid-request");
    }

    @Test
    void only_the_listed_fields_with_valid_new_values_and_the_school_if_asked() {
        MemberData value = new MemberData(null, null, null, new Address("Calle Inventada 1", "28801", "Alcalá", null),
                "600 000 000", "Colegio Inventado");
        MemberDataRules.validate(new NewChange(UUID.randomUUID(), List.of("address", "phone", "school"), EMPTY, value), true, TODAY);
        assertThat(fields(() -> MemberDataRules.validate(new NewChange(UUID.randomUUID(), List.of("school"), EMPTY, value),
                false, TODAY))).containsExactly("fields[0]");
        // Address, phone and school can be cleared; name, surnames and birth date cannot.
        MemberDataRules.validate(new NewChange(UUID.randomUUID(), List.of("phone"), value, EMPTY), true, TODAY);
        assertThat(fields(() -> MemberDataRules.validate(new NewChange(UUID.randomUUID(), List.of("name", "birthDate"),
                new MemberData("Iker", null, TODAY.minusYears(12), null, null, null), EMPTY), true, TODAY)))
                .containsExactly("value.name", "value.birthDate");
        assertThat(fields(() -> MemberDataRules.validate(new NewChange(UUID.randomUUID(), List.of("birthDate", "phone"), EMPTY,
                new MemberData(null, null, TODAY.plusDays(1), null, "abc", null)), true, TODAY)))
                .containsExactly("value.birthDate", "value.phone");
        assertThat(fields(() -> MemberDataRules.validate(new NewChange(null, null, null, null), true, TODAY)))
                .containsExactly("id", "before", "value", "fields");
    }

    @Test
    void every_field_is_decided_once_and_a_rejection_has_a_reason() {
        List<String> f = List.of("address", "phone");
        List<Decision> ok = MemberDataRules.decisions(f, List.of(new Decision("phone", "reject", "Motivo inventado"),
                new Decision("address", "approve", " ")));
        assertThat(ok).extracting(Decision::field).containsExactly("address", "phone");
        assertThat(ok.get(0).reason()).isNull();
        assertThat(MemberDataRules.status(ok)).isEqualTo("adjusted");
        assertThat(MemberDataRules.status(List.of(new Decision("phone", "approve", null)))).isEqualTo("approved");
        assertThat(MemberDataRules.status(List.of(new Decision("phone", "reject", "x")))).isEqualTo("rejected");
        assertThat(fields(() -> MemberDataRules.decisions(f, List.of(new Decision("phone", "approve", null),
                new Decision("phone", "approve", null))))).containsExactly("decisions[1].field");
        assertThatThrownBy(() -> MemberDataRules.decisions(f, List.of())).isInstanceOf(BusinessError.class);
    }

    @Test
    void the_fields_that_differ() {
        MemberData a = new MemberData("Iker", null, null, null, "1", null);
        MemberData b = new MemberData("Iker", null, null, null, "2", null);
        assertThat(MemberDataRules.differing(List.of("name", "phone"), a, b)).containsExactly("phone");
        assertThat(MemberDataRules.only(b, List.of("phone")).name()).isNull();
    }
}
