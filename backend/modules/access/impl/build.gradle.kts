dependencies {
    api(project(":modules:access:api"))
    implementation(project(":platform"))
    implementation(libs.snakeyaml)
    // Validates the provider's ID token when a browser signs in (package 02).
    implementation("org.springframework.security:spring-security-oauth2-jose")
    testImplementation(testFixtures(project(":platform")))
    testImplementation("org.testcontainers:testcontainers-openfga")
}
