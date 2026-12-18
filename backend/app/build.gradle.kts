// Arranque, configuración, seguridad y las dos API (bff/familia y bff/kraal).
// Solo compila contra los api de los módulos: sus impl están en el classpath de ejecución, no en el de compilación.
plugins { alias(libs.plugins.spring.boot) }

val modulos = listOf("acceso", "grupo", "tesoreria", "actividades")

dependencies {
    implementation(project(":plataforma"))
    modulos.forEach {
        implementation(project(":modulos:$it:api"))
        runtimeOnly(project(":modulos:$it:impl"))
    }
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-security-oauth2-resource-server")
    implementation("org.springframework.boot:spring-boot-starter-jackson")

    testImplementation(testFixtures(project(":plataforma")))
    testImplementation(libs.archunit)
    testImplementation(libs.postgresql)
    testImplementation(libs.snakeyaml)
    testImplementation("org.testcontainers:testcontainers-openfga")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testImplementation("org.springframework.boot:spring-boot-starter-security-test")
}

// La semilla y los contratos se empaquetan desde sus carpetas de la raíz del repositorio.
tasks.processResources {
    from(rootProject.file("../infra/local/semilla")) { into("semilla"); include("*.yaml") }
}
tasks.processTestResources {
    from(rootProject.file("../contratos")) { into("contratos"); include("openapi/**", "generado/**") }
}

tasks.test {
    // Para la prueba de que importar una clase interna de otro módulo no compila.
    dependsOn(":modulos:grupo:impl:escribirClasspath", ":modulos:grupo:impl:compileJava")
    systemProperty("mikraal.classpath.grupo-impl",
        project(":modulos:grupo:impl").layout.buildDirectory.file("classpath-compilacion.txt").get().asFile.absolutePath)
    systemProperty("mikraal.raiz", rootProject.projectDir.parentFile.absolutePath)
    // Lo que las pruebas leen directamente del repositorio: si cambia, se vuelven a ejecutar.
    val raiz = rootProject.projectDir.parentFile
    inputs.files(raiz.resolve("contratos/errores.yaml"), raiz.resolve("infra/local/keycloak/mikraal-realm.json"))
        .withPropertyName("ficherosDelRepositorio").withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.files(fileTree(rootProject.projectDir) { include("**/src/main/java/**/*.java"); exclude("**/build/**") })
        .withPropertyName("fuentesDelBackend").withPathSensitivity(PathSensitivity.RELATIVE)
}

tasks.bootJar { archiveFileName.set("mikraal-backend.jar") }
tasks.jar { enabled = false }
