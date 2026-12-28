// The Keycloak extension: mikraal's sign-in pages and emails (a theme) and what Keycloak's settings do not reach, not
// saying whether an email has an account. Keycloak has its own libraries: the jar only carries this.
val stockTheme: Configuration = configurations.create("stockTheme") { isTransitive = false }
val repository: File = projectDir.resolve("../../../..").normalize()

dependencies {
    compileOnly(libs.keycloak.spi)
    compileOnly(libs.keycloak.spi.private)
    compileOnly(libs.keycloak.services)
    stockTheme(libs.keycloak.themes)
    testImplementation(libs.keycloak.spi)
    testImplementation(libs.keycloak.spi.private)
    testImplementation(libs.keycloak.services)
}

val stockMessages = tasks.register<Sync>("stockMessages") {
    from({ zipTree(stockTheme.singleFile) }) { include("theme/base/*/messages/messages_en.properties", "theme/base/*/messages/messages_es.properties") }
    into(layout.buildDirectory.dir("stock"))
}

// Colours, fonts, components, icons and logo, taken from the design and the family app: nothing is copied by hand.
val generateTheme = tasks.register<Exec>("generateTheme") {
    val out = layout.buildDirectory.dir("generated-theme")
    inputs.files(stockMessages)
    inputs.dir("tools")
    inputs.dir("src/main/resources/theme")
    inputs.files(
        listOf("web/common/scripts/tokens-css.mjs", "docs/diseno/app/tokens-app.json", "docs/diseno/app/iconos/icono-192.png",
            "docs/diseno/logos/mikraal-logo-horizontal-morado.svg", "web/family/app/globals.css", "web/family/app/account.module.css",
            "web/family/components/ui.tsx", "web/family/components/ui.module.css", "web/family/components/screen.module.css",
            "web/family/app/fonts/BricolageGrotesque.woff2", "web/family/app/fonts/Inter.woff2").map(repository::resolve),
    ).withPathSensitivity(PathSensitivity.RELATIVE)
    outputs.dir(out)
    commandLine("node", "tools/generate.mjs", layout.buildDirectory.dir("stock").get().asFile, out.get().asFile)
}

sourceSets.main { resources.srcDir(generateTheme) }

tasks.jar {
    archiveFileName.set("mikraal-keycloak.jar")
    // The same bytes for the same sources.
    isPreserveFileTimestamps = false
    isReproducibleFileOrder = true
}

// For the backend's tests, which run a Keycloak with it.
val keycloakProvider: Configuration = configurations.create("keycloakProvider") { isCanBeResolved = false }
artifacts { add(keycloakProvider.name, tasks.jar) }

tasks.test {
    systemProperty("mikraal.root", repository.absolutePath)
    systemProperty("mikraal.stock", layout.buildDirectory.dir("stock").get().asFile.absolutePath)
    systemProperty("mikraal.keycloak", libs.versions.keycloak.get())
    inputs.files(repository.resolve("infra/local/compose.yml"), repository.resolve("infra/local/keycloak/mikraal-realm.json"),
        repository.resolve("backend/app/src/test/java/app/mikraal/app/testing/LocalKeycloak.java"))
        .withPropertyName("repositoryFiles").withPathSensitivity(PathSensitivity.RELATIVE)
}
