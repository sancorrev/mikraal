dependencies {
    api(project(":modulos:acceso:api"))
    implementation(project(":plataforma"))
    implementation("org.springframework:spring-web")
    testImplementation(testFixtures(project(":plataforma")))
    testImplementation("org.testcontainers:testcontainers-openfga")
}
