package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.pruebas.DatosSemilla;
import app.mikraal.app.pruebas.PruebaDeIntegracion;
import app.mikraal.app.pruebas.Tokens;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.context.TestPropertySource;

/**
 * Ningún dato personal en el registro: se captura todo lo que escribe el backend al arrancar (migraciones y
 * semilla incluidas) y al atender peticiones, también las que fallan, y se busca cada dato de la semilla.
 */
@ExtendWith(OutputCaptureExtension.class)
@TestPropertySource(properties = "mikraal.prueba.contexto-propio=registro")
class RegistroSinDatosPersonalesTest extends PruebaDeIntegracion {

    @Test
    void el_registro_no_contiene_datos_personales(CapturedOutput salida) throws Exception {
        String token = Tokens.de(DatosSemilla.sujeto("ana"), sid());
        get("/v1/pruebas/contexto", token);
        get("/v1/pruebas/fallo", token);
        get("/v1/familia/no-existe", token);
        get("/v1/pruebas/contexto", "token-falso");

        String registro = salida.getAll();
        assertThat(registro).contains("Semilla cargada").contains("Error interno id=");
        for (String dato : DatosSemilla.datosPersonales()) {
            assertThat(registro).as("El registro contiene «%s»", dato).doesNotContain(dato);
        }
        assertThat(registro).doesNotContain("Bearer ").doesNotContain(token);
    }
}
