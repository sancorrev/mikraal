dependencies {
    api(project(":modules:activities:api"))
    implementation(project(":platform"))
    implementation(project(":modules:access:api"))
    implementation(project(":modules:groups:api"))
    testImplementation(testFixtures(project(":platform")))
}
