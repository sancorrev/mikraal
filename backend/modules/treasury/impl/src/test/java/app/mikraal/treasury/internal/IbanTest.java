package app.mikraal.treasury.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class IbanTest {

    @Test
    void it_is_kept_without_spaces_if_its_check_digits_are_right() {
        // The example of the standard's own documentation.
        assertThat(Iban.parse("es91 2100 0418 4502 0005 1332")).hasValue("ES9121000418450200051332");
        assertThat(Iban.parse("DE89 3704 0044 0532 0130 00")).hasValue("DE89370400440532013000");
    }

    @Test
    void a_wrong_one_is_not_accepted() {
        assertThat(Iban.parse("ES91 2100 0418 4502 0005 1333")).isEmpty();
        assertThat(Iban.parse("ES9121000418450200051")).isEmpty();
        assertThat(Iban.parse("2100 0418 4502 0005 1332")).isEmpty();
        assertThat(Iban.parse("")).isEmpty();
        assertThat(Iban.parse(null)).isEmpty();
    }
}
