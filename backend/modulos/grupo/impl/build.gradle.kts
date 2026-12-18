dependencies {
    api(project(":modulos:grupo:api"))
    implementation(project(":plataforma"))
    implementation(project(":modulos:acceso:api"))
    implementation(libs.snakeyaml)
    testImplementation(testFixtures(project(":plataforma")))
}
