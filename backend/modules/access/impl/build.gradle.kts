dependencies {
    api(project(":modules:access:api"))
    implementation(project(":platform"))
    testImplementation(testFixtures(project(":platform")))
    testImplementation("org.testcontainers:testcontainers-openfga")
}
