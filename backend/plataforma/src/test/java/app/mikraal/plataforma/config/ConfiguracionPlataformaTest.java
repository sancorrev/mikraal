package app.mikraal.plataforma.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.plataforma.cifrado.AlmacenDeClavesLocal;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class ConfiguracionPlataformaTest {

    static final String CLAVE = "bWlrcmFhbC1zb2xvLWRlc2Fycm9sbG8tbm8tdmFsZS0=";

    @Test
    void fuera_de_local_y_test_la_clave_maestra_local_no_se_acepta() {
        MockEnvironment env = new MockEnvironment().withProperty("mikraal.cifrado.clave-maestra-local", CLAVE);
        env.setActiveProfiles("produccion");
        assertThatThrownBy(() -> new ConfiguracionPlataforma().almacenDeClaves(env))
                .hasMessageContaining("KMS");
    }

    @Test
    void sin_clave_no_arranca_ni_siquiera_en_local() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("local");
        assertThatThrownBy(() -> new ConfiguracionPlataforma().almacenDeClaves(env)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void en_local_se_usa_la_clave_de_desarrollo() {
        MockEnvironment env = new MockEnvironment().withProperty("mikraal.cifrado.clave-maestra-local", CLAVE);
        env.setActiveProfiles("local");
        assertThat(new ConfiguracionPlataforma().almacenDeClaves(env)).isInstanceOf(AlmacenDeClavesLocal.class);
    }
}
