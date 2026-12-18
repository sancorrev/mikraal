pluginManagement {
    repositories { gradlePluginPortal(); mavenCentral() }
}

dependencyResolutionManagement {
    repositories { mavenCentral() }
}

rootProject.name = "mikraal-backend"

include(
    "plataforma",
    "modulos:acceso:api", "modulos:acceso:impl",
    "modulos:grupo:api", "modulos:grupo:impl",
    "modulos:tesoreria:api", "modulos:tesoreria:impl",
    "modulos:actividades:api", "modulos:actividades:impl",
    "app",
)
