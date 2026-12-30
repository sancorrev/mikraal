dependencies {
    api(project(":modules:treasury:api"))
    implementation(project(":platform"))
    implementation(project(":modules:access:api"))
    implementation(project(":modules:groups:api"))
    implementation(project(":modules:activities:api"))
    testImplementation(testFixtures(project(":platform")))
}
