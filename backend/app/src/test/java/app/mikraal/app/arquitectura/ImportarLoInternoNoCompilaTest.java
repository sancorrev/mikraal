package app.mikraal.app.arquitectura;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.StringWriter;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import javax.tools.JavaCompiler;
import javax.tools.JavaFileObject;
import javax.tools.SimpleJavaFileObject;
import javax.tools.ToolProvider;
import org.junit.jupiter.api.Test;

/**
 * Un módulo que importa una clase interna de otro no compila: se compila código dentro de {@code grupo.interno}
 * con el mismo classpath con el que Gradle compila ese módulo.
 */
class ImportarLoInternoNoCompilaTest {

    private static String classpath() throws Exception {
        return Files.readString(Path.of(System.getProperty("mikraal.classpath.grupo-impl"))).trim();
    }

    private static Resultado compilar(String codigo) throws Exception {
        JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
        JavaFileObject fuente = new SimpleJavaFileObject(URI.create("string:///app/mikraal/grupo/interno/Prueba.java"),
                JavaFileObject.Kind.SOURCE) {
            @Override
            public CharSequence getCharContent(boolean ignorar) {
                return codigo;
            }
        };
        Path salida = Files.createTempDirectory("compilacion");
        StringWriter errores = new StringWriter();
        boolean ok = javac.getTask(errores, null, null,
                List.of("-classpath", classpath(), "-d", salida.toString(), "-proc:none"), null, List.of(fuente)).call();
        return new Resultado(ok, errores.toString());
    }

    record Resultado(boolean ok, String errores) {
    }

    @Test
    void usar_la_interfaz_publica_de_otro_modulo_compila() throws Exception {
        Resultado r = compilar("""
                package app.mikraal.grupo.interno;
                import app.mikraal.acceso.api.Permisos;
                class Prueba { Permisos permisos; }
                """);
        assertThat(r.ok()).as(r.errores()).isTrue();
    }

    @Test
    void importar_una_clase_interna_de_otro_modulo_no_compila() throws Exception {
        Resultado r = compilar("""
                package app.mikraal.grupo.interno;
                import app.mikraal.acceso.interno.SesionesJdbc;
                class Prueba { SesionesJdbc sesiones; }
                """);
        assertThat(r.ok()).isFalse();
        assertThat(r.errores()).contains("app.mikraal.acceso.interno");
    }
}
