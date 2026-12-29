package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class FamilyAppLinksTest {

    @Test
    void they_are_pages_of_the_families_app() {
        UUID id = UUID.fromString("019af232-b2b1-7a61-8b51-1a2b3c4d5e81");
        assertThat(new FamilyAppLinks("https://familias.example.com").invitation(id))
                .isEqualTo("https://familias.example.com/invitaciones/" + id);
        assertThat(new FamilyAppLinks("http://localhost:3000").group("abcdefghijklmnopqrstuv"))
                .isEqualTo("http://localhost:3000/enlaces/abcdefghijklmnopqrstuv");
    }

    @ParameterizedTest
    @ValueSource(strings = {"http://familias.example.com", "mikraal://links", "https://familias.example.com/", "familias.example.com",
            "https://someone@familias.example.com", "https://familias.example.com?x=1", ""})
    void it_does_not_start_with_an_address_that_is_not_a_secure_origin(String origin) {
        assertThatThrownBy(() -> new FamilyAppLinks(origin)).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("family-app-origin");
    }
}
