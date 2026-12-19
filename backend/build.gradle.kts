// Modular monolith. Each domain module is two projects:
//   modules/<m>/api   public interface (commands, queries, events)
//   modules/<m>/impl  internals. Depends only on its own api, on platform and on other modules' api.
// So importing another module's internal class does not compile.

subprojects {
    apply(plugin = "java-library")

    // One group per module: otherwise the "api" (and "impl") projects of different modules clash.
    group = if (parent?.parent?.name == "modules") "app.mikraal.${parent!!.name}" else "app.mikraal"

    extensions.configure<JavaPluginExtension> {
        toolchain { languageVersion.set(JavaLanguageVersion.of(21)) }
    }

    // Unique project names for the jars (groups-api.jar, groups-impl.jar…).
    if (parent?.parent?.name == "modules") {
        extensions.configure<BasePluginExtension> { archivesName.set("${parent!!.name}-${name}") }
    }

    val catalog = rootProject.extensions.getByType<VersionCatalogsExtension>().named("libs")
    dependencies {
        "implementation"(platform(catalog.findLibrary("spring-boot-bom").get()))
        "testImplementation"(platform(catalog.findLibrary("spring-boot-bom").get()))
        "testImplementation"(platform(catalog.findLibrary("testcontainers-bom").get()))
        "testImplementation"("org.springframework.boot:spring-boot-starter-test")
        "testRuntimeOnly"("org.junit.platform:junit-platform-launcher")
    }

    tasks.withType<JavaCompile>().configureEach {
        options.encoding = "UTF-8"
        options.compilerArgs.addAll(listOf("-parameters", "-Xlint:all,-processing,-serial", "-Werror"))
    }

    tasks.withType<Test>().configureEach {
        useJUnitPlatform()
        // Test containers are shared between classes of the same project.
        systemProperty("testcontainers.reuse.enable", "false")
        testLogging { events("failed"); exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }
    }
}
