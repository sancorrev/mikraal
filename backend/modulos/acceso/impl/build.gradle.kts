dependencies {
    api(project(":modulos:acceso:api"))
    implementation(project(":plataforma"))
    testImplementation(testFixtures(project(":plataforma")))
    testImplementation("org.testcontainers:testcontainers-openfga")
}
