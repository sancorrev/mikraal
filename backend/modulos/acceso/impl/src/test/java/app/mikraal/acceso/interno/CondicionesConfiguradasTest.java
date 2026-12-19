package app.mikraal.acceso.interno;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

/** D6: con textos legales de muestra (BORRADOR) el backend no arranca salvo que se permita (solo local y pruebas). */
class CondicionesConfiguradasTest {

    @Test
    void un_borrador_no_arranca_si_no_se_permite() {
        assertThatThrownBy(() -> CondicionesConfiguradas.de("BORRADOR-2026-12", "https://x", "https://y", false))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("BORRADOR");
        assertThatThrownBy(() -> CondicionesConfiguradas.de("borrador-2", "https://x", "https://y", false))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void un_borrador_permitido_se_marca_como_tal_y_unas_publicadas_no() {
        assertThat(CondicionesConfiguradas.de("BORRADOR-2026-12", "https://x", "https://y", true).vigentes().borrador()).isTrue();
        assertThat(CondicionesConfiguradas.de("2027-01", "https://x", "https://y", false).vigentes().borrador()).isFalse();
    }
}
