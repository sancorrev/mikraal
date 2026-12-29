pluginManagement {
    repositories { gradlePluginPortal(); mavenCentral() }
}

dependencyResolutionManagement {
    repositories { mavenCentral() }
}

rootProject.name = "mikraal-backend"

include(
    "platform",
    "modules:access:api", "modules:access:impl",
    "modules:groups:api", "modules:groups:impl",
    "modules:treasury:api", "modules:treasury:impl",
    "modules:activities:api", "modules:activities:impl",
    "app",
    "keycloak-extension",
)

// Not part of the backend: what the local Keycloak needs to look like mikraal. It is here to be built and tested with it.
project(":keycloak-extension").projectDir = file("../infra/local/keycloak/extension")
