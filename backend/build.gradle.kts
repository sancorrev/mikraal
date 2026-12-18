// Monolito modular. Cada módulo de dominio son dos proyectos:
//   modulos/<m>/api   interfaz pública (comandos, consultas, eventos)
//   modulos/<m>/impl  lo interno. Solo depende de su api, de plataforma y de los api de otros.
// Así, importar una clase interna de otro módulo no compila.

subprojects {
    apply(plugin = "java-library")

    // Grupo por módulo: si no, los proyectos «api» (e «impl») de módulos distintos se confunden entre sí.
    group = if (parent?.parent?.name == "modulos") "app.mikraal.${parent!!.name}" else "app.mikraal"

    extensions.configure<JavaPluginExtension> {
        toolchain { languageVersion.set(JavaLanguageVersion.of(21)) }
    }

    // Nombres de proyecto únicos para los jar (grupo-api.jar, grupo-impl.jar…).
    if (parent?.parent?.name == "modulos") {
        extensions.configure<BasePluginExtension> { archivesName.set("${parent!!.name}-${name}") }
    }

    val catalogo = rootProject.extensions.getByType<VersionCatalogsExtension>().named("libs")
    dependencies {
        "implementation"(platform(catalogo.findLibrary("spring-boot-bom").get()))
        "testImplementation"(platform(catalogo.findLibrary("spring-boot-bom").get()))
        "testImplementation"(platform(catalogo.findLibrary("testcontainers-bom").get()))
        "testImplementation"("org.springframework.boot:spring-boot-starter-test")
        "testRuntimeOnly"("org.junit.platform:junit-platform-launcher")
    }

    tasks.withType<JavaCompile>().configureEach {
        options.encoding = "UTF-8"
        options.compilerArgs.addAll(listOf("-parameters", "-Xlint:all,-processing,-serial", "-Werror"))
    }

    tasks.withType<Test>().configureEach {
        useJUnitPlatform()
        // Los contenedores de prueba se comparten entre clases de un mismo proyecto.
        systemProperty("testcontainers.reuse.enable", "false")
        testLogging { events("failed"); exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }
    }
}
