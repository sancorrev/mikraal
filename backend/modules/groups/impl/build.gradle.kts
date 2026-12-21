dependencies {
    api(project(":modules:groups:api"))
    implementation(project(":platform"))
    implementation(project(":modules:access:api"))
    implementation(libs.snakeyaml)
    implementation(libs.pdfbox)
    testImplementation(testFixtures(project(":platform")))
}

// Compile classpath of this module, for the app test that checks that importing another module's
// internal class does not compile.
val writeClasspath by tasks.registering {
    val output = layout.buildDirectory.file("compile-classpath.txt")
    val cp = configurations.named("compileClasspath")
    inputs.files(cp)
    outputs.file(output)
    doLast { output.get().asFile.writeText(cp.get().asPath) }
}
