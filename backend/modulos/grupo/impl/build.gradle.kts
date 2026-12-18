dependencies {
    api(project(":modulos:grupo:api"))
    implementation(project(":plataforma"))
    implementation(project(":modulos:acceso:api"))
    implementation(libs.snakeyaml)
    testImplementation(testFixtures(project(":plataforma")))
}

// Classpath de compilación de este módulo, para la prueba de app que comprueba que importar una clase
// interna de otro módulo no compila.
val escribirClasspath by tasks.registering {
    val salida = layout.buildDirectory.file("classpath-compilacion.txt")
    val cp = configurations.named("compileClasspath")
    inputs.files(cp)
    outputs.file(salida)
    doLast { salida.get().asFile.writeText(cp.get().asPath) }
}
