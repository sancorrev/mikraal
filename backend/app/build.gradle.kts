// Startup, configuration, security and the two APIs (bff/family and bff/kraal).
// Compiles only against the modules' api: their impl is on the runtime classpath, not the compile one.
plugins { alias(libs.plugins.spring.boot) }

val moduleNames = listOf("access", "groups", "treasury", "activities")

dependencies {
    implementation(project(":platform"))
    moduleNames.forEach {
        implementation(project(":modules:$it:api"))
        runtimeOnly(project(":modules:$it:impl"))
    }
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-security-oauth2-resource-server")
    implementation("org.springframework.boot:spring-boot-starter-jackson")

    testImplementation(testFixtures(project(":platform")))
    testImplementation(libs.pdfbox)
    testImplementation(libs.archunit)
    testImplementation(libs.postgresql)
    testImplementation(libs.snakeyaml)
    testImplementation("org.testcontainers:testcontainers-openfga")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testImplementation("org.springframework.boot:spring-boot-starter-security-test")
}

// The seed and the contracts are packaged from their folders at the repository root.
tasks.processResources {
    from(rootProject.file("../infra/local/seed")) { into("seed"); include("*.yaml") }
}
tasks.processTestResources {
    from(rootProject.file("../contracts")) { into("contracts"); include("openapi/**", "generated/**") }
}

// The local Keycloak of the tests has mikraal's pages and emails, as the one of `make up`.
val keycloakExtension: Configuration = configurations.create("keycloakExtension") { isTransitive = false }
dependencies { keycloakExtension(project(":keycloak-extension", "keycloakProvider")) }

tasks.test {
    useJUnitPlatform { excludeTags("load") }
    inputs.files(keycloakExtension).withPropertyName("keycloakExtension").withPathSensitivity(PathSensitivity.NONE)
    jvmArgumentProviders.add { listOf("-Dmikraal.keycloak-extension=${keycloakExtension.singleFile}") }
    // For the test that importing another module's internal class does not compile.
    dependsOn(":modules:groups:impl:writeClasspath", ":modules:groups:impl:compileJava")
    systemProperty("mikraal.classpath.groups-impl",
        project(":modules:groups:impl").layout.buildDirectory.file("compile-classpath.txt").get().asFile.absolutePath)
    systemProperty("mikraal.root", rootProject.projectDir.parentFile.absolutePath)
    // What the tests read directly from the repository: if it changes, they run again.
    val root = rootProject.projectDir.parentFile
    inputs.files(root.resolve("contracts/errors.yaml"), root.resolve("infra/local/keycloak/mikraal-realm.json"))
        .withPropertyName("repositoryFiles").withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.files(fileTree(rootProject.projectDir) { include("**/src/main/java/**/*.java"); exclude("**/build/**") })
        .withPropertyName("backendSources").withPathSensitivity(PathSensitivity.RELATIVE)
}

// Package 10: the load test (200 groups the same afternoon). Outside `test`: `make load` runs it and prints its figures.
tasks.register<Test>("loadTest") {
    description = "Load test with PostgreSQL and OpenFGA (on PostgreSQL) in containers."
    group = "verification"
    val test = tasks.test.get()
    testClassesDirs = test.testClassesDirs
    classpath = test.classpath
    useJUnitPlatform { includeTags("load") }
    systemProperty("mikraal.test.openfga-on-postgres", "true")
    systemProperty("mikraal.root", rootProject.projectDir.parentFile.absolutePath)
    maxHeapSize = "2g"
    testLogging { showStandardStreams = true }
    outputs.upToDateWhen { false }
}

tasks.bootJar { archiveFileName.set("mikraal-backend.jar") }
tasks.jar { enabled = false }
