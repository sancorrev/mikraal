dependencies {
    api(project(":modulos:actividades:api"))
    implementation(project(":plataforma"))
    implementation(project(":modulos:acceso:api"))
    implementation(project(":modulos:grupo:api"))
    testImplementation(testFixtures(project(":plataforma")))
}
