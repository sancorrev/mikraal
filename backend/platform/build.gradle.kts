// Platform: tenant, transactions, outbox, encryption, audit, errors, files and email.
// No domain logic: it knows no module.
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
    implementation(libs.pdfbox)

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

// Event schemas live in contracts/events: they are packaged as resources.
tasks.processResources {
    from(rootProject.file("../contracts/events")) { into("events") }
}
tasks.named<ProcessResources>("processTestFixturesResources") {
    from(rootProject.file("../infra/local/postgres")) { into("local-db"); include("01-*.sql") }
    from(rootProject.file("tables-without-group.yaml"), rootProject.file("personal-data.yaml"))
}
