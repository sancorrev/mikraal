package app.mikraal.app.architecture;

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
 * A module that imports another module's internal class does not compile: code inside {@code groups.internal}
 * is compiled with the same classpath Gradle uses for that module.
 */
class ImportingInternalsDoesNotCompileTest {

    private static String classpath() throws Exception {
        return Files.readString(Path.of(System.getProperty("mikraal.classpath.groups-impl"))).trim();
    }

    private static Result compile(String code) throws Exception {
        JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
        JavaFileObject source = new SimpleJavaFileObject(URI.create("string:///app/mikraal/groups/internal/Probe.java"),
                JavaFileObject.Kind.SOURCE) {
            @Override
            public CharSequence getCharContent(boolean ignore) {
                return code;
            }
        };
        Path output = Files.createTempDirectory("compilacion");
        StringWriter errors = new StringWriter();
        boolean ok = javac.getTask(errors, null, null,
                List.of("-classpath", classpath(), "-d", output.toString(), "-proc:none"), null, List.of(source)).call();
        return new Result(ok, errors.toString());
    }

    record Result(boolean ok, String errors) {
    }

    @Test
    void using_another_modules_public_interface_compiles() throws Exception {
        Result r = compile("""
                package app.mikraal.groups.internal;
                import app.mikraal.access.api.Permissions;
                class Probe { Permissions permissions; }
                """);
        assertThat(r.ok()).as(r.errors()).isTrue();
    }

    @Test
    void importing_an_internal_class_of_another_module_does_not_compile() throws Exception {
        Result r = compile("""
                package app.mikraal.groups.internal;
                import app.mikraal.access.internal.SessionsJdbc;
                class Probe { SessionsJdbc sessions; }
                """);
        assertThat(r.ok()).isFalse();
        assertThat(r.errors()).contains("app.mikraal.access.internal");
    }
}
