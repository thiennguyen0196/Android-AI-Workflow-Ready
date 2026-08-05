plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "fixture.compose"
    buildTypes { release { isMinifyEnabled = true } }
    flavorDimensions += "environment"
    productFlavors { create("demo") { dimension = "environment" } }
}
dependencies {
    implementation("androidx.compose.ui:ui:1.7.0")
    implementation("androidx.navigation:navigation-compose:2.8.0")
    testImplementation("junit:junit:4.13.2")
}
