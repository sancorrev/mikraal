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
)
