package app.mikraal.plataforma;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.plataforma.cifrado.AlmacenDeClavesLocal;
import app.mikraal.plataforma.cifrado.CifradoDeCampos;
import app.mikraal.plataforma.cifrado.CifradoDeCampos.Ubicacion;
import app.mikraal.plataforma.cifrado.ClaveDestruida;
import app.mikraal.plataforma.cifrado.DatoIlegible;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.contexto.SinGrupoActivo;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class CifradoDeCamposTest {

    static EntornoPlataforma entorno;
    static CifradoDeCampos cifrado;
    static final UUID BREZO = Ids.nuevo();
    static final UUID DRAGO = Ids.nuevo();
    static final String MAESTRA = Base64.getEncoder().encodeToString(new byte[32]);

    @BeforeAll
    static void preparar() {
        entorno = new EntornoPlataforma(BaseDeDatosDePrueba.nuevaBaseDeDatos(), 3);
        cifrado = new CifradoDeCampos(entorno.plataforma, new AlmacenDeClavesLocal(MAESTRA), entorno.reloj);
    }

    @AfterAll
    static void cerrar() {
        entorno.close();
    }

    static <T> T en(UUID grupo, Supplier<T> f) {
        return ContextoActual.con(Contexto.sistema(grupo), f);
    }

    @Test
    void cifra_y_descifra_y_el_texto_no_aparece_en_claro() {
        UUID ronda = Ids.nuevo();
        Ubicacion u = new Ubicacion("ficha_salud", "alergias", Ids.nuevo());
        byte[] c = en(BREZO, () -> cifrado.cifrar(ronda, "Alergia sintética al polen", u));
        assertThat(new String(c, StandardCharsets.ISO_8859_1)).doesNotContain("polen");
        assertThat(CifradoDeCampos.rondaDe(c)).isEqualTo(ronda);
        assertThat(en(BREZO, () -> cifrado.descifrar(c, u))).isEqualTo("Alergia sintética al polen");
    }

    @Test
    void tras_destruir_la_clave_de_una_ronda_sus_campos_no_se_leen_y_los_de_otra_si() {
        UUID ronda2526 = Ids.nuevo();
        UUID ronda2627 = Ids.nuevo();
        Ubicacion u1 = new Ubicacion("ficha_salud", "medicacion", Ids.nuevo());
        Ubicacion u2 = new Ubicacion("ficha_salud", "medicacion", Ids.nuevo());
        byte[] vieja = en(BREZO, () -> cifrado.cifrar(ronda2526, "dato de la ronda vieja", u1));
        byte[] actual = en(BREZO, () -> cifrado.cifrar(ronda2627, "dato de la ronda actual", u2));

        en(BREZO, () -> {
            cifrado.destruirClave(ronda2526);
            return null;
        });

        assertThatThrownBy(() -> en(BREZO, () -> cifrado.descifrar(vieja, u1))).isInstanceOf(DatoIlegible.class);
        assertThat(en(BREZO, () -> cifrado.descifrar(actual, u2))).isEqualTo("dato de la ronda actual");
        // Y no se puede volver a cifrar con la clave destruida.
        assertThatThrownBy(() -> en(BREZO, () -> cifrado.cifrar(ronda2526, "x", u1))).isInstanceOf(ClaveDestruida.class);
        // La clave no se ha borrado: queda constancia de cuándo se destruyó.
        long destruidas = en(BREZO, () -> entorno.plataforma.tx().enGrupo(() -> entorno.plataforma.jdbc()
                .sql("select count(*) from claves_datos where ronda_id = ? and clave_envuelta is null and destruida_en is not null")
                .param(ronda2526).query(Long.class).single()));
        assertThat(destruidas).isEqualTo(1);
    }

    @Test
    void un_valor_copiado_a_otra_fila_columna_o_grupo_no_se_descifra() {
        UUID ronda = Ids.nuevo();
        Ubicacion u = new Ubicacion("ficha_salud", "alergias", Ids.nuevo());
        byte[] c = en(BREZO, () -> cifrado.cifrar(ronda, "secreto", u));
        assertThatThrownBy(() -> en(BREZO, () -> cifrado.descifrar(c, new Ubicacion("ficha_salud", "alergias", Ids.nuevo()))))
                .isInstanceOf(DatoIlegible.class);
        assertThatThrownBy(() -> en(BREZO, () -> cifrado.descifrar(c, new Ubicacion("ficha_salud", "otra", u.filaId()))))
                .isInstanceOf(DatoIlegible.class);
        assertThatThrownBy(() -> en(DRAGO, () -> cifrado.descifrar(c, u))).isInstanceOf(DatoIlegible.class);
    }

    @Test
    void cada_grupo_tiene_su_propia_clave_para_la_misma_ronda() {
        UUID ronda = Ids.nuevo();
        Ubicacion u = new Ubicacion("t", "c", Ids.nuevo());
        en(BREZO, () -> cifrado.cifrar(ronda, "a", u));
        en(DRAGO, () -> cifrado.cifrar(ronda, "b", u));
        en(BREZO, () -> {
            cifrado.destruirClave(ronda);
            return null;
        });
        byte[] deDrago = en(DRAGO, () -> cifrado.cifrar(ronda, "sigue", u));
        assertThat(en(DRAGO, () -> cifrado.descifrar(deDrago, u))).isEqualTo("sigue");
    }

    @Test
    void con_otra_clave_maestra_no_se_leen_las_claves_de_datos() {
        UUID ronda = Ids.nuevo();
        Ubicacion u = new Ubicacion("t", "c", Ids.nuevo());
        byte[] c = en(BREZO, () -> cifrado.cifrar(ronda, "x", u));
        byte[] otra = new byte[32];
        otra[0] = 1;
        var conOtra = new CifradoDeCampos(entorno.plataforma,
                new AlmacenDeClavesLocal(Base64.getEncoder().encodeToString(otra)), entorno.reloj);
        assertThatThrownBy(() -> en(BREZO, () -> conOtra.descifrar(c, u))).isInstanceOf(DatoIlegible.class);
    }

    @Test
    void sin_grupo_no_se_cifra_ni_descifra() {
        assertThatThrownBy(() -> cifrado.cifrar(Ids.nuevo(), "x", new Ubicacion("t", "c", Ids.nuevo())))
                .isInstanceOf(SinGrupoActivo.class);
    }
}
