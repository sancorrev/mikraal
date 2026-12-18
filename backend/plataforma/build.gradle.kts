// Plataforma: tenant, transacciones, outbox, cifrado, auditoría, errores, ficheros y correo.
// Sin lógica de dominio: no conoce ningún módulo.
plugins { `java-test-fixtures` }

dependencies {
    api(platform(libs.spring.boot.bom))
    api("org.springframework:spring-context")
    api("org.springframework:spring-jdbc")
    api("org.springframework:spring-tx")
    api("com.zaxxer:HikariCP")
    api("tools.jackson.core:jackson-databind")
    api("org.slf4j:slf4j-api")
    api(libs.flyway.core)
    api(libs.uuid)
    implementation(libs.flyway.postgresql)
    runtimeOnly(libs.postgresql)
    implementation(libs.json.schema.validator)
    implementation(platform(libs.awssdk.bom))
    implementation("software.amazon.awssdk:s3")
    implementation("software.amazon.awssdk:url-connection-client")
    implementation("org.eclipse.angus:angus-mail")
    implementation(libs.snakeyaml)

    testFixturesApi(platform(libs.spring.boot.bom))
    testFixturesApi(platform(libs.testcontainers.bom))
    testFixturesApi("org.testcontainers:testcontainers-postgresql")
    testFixturesApi("org.testcontainers:testcontainers-junit-jupiter")
    testFixturesApi("org.junit.jupiter:junit-jupiter-api")
    testFixturesApi("org.assertj:assertj-core")
    testFixturesImplementation(libs.postgresql)
    testFixturesImplementation(libs.snakeyaml)
    testImplementation(libs.postgresql)
    testImplementation("org.springframework:spring-test")
}

// Los esquemas de eventos viven en contratos/eventos: se empaquetan como recursos.
tasks.processResources {
    from(rootProject.file("../contratos/eventos")) { into("eventos") }
}
tasks.named<ProcessResources>("processTestFixturesResources") {
    from(rootProject.file("../infra/local/postgres")) { into("bd-local"); include("01-*.sql") }
    from(rootProject.file("tablas-sin-grupo.yaml"))
}
