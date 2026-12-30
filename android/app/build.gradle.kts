import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// Build settings come from Gradle properties or environment variables (CI), never from the repo.
fun setting(name: String): String? =
    (project.findProperty(name) as String?)?.takeIf { it.isNotBlank() } ?: System.getenv(name)?.takeIf { it.isNotBlank() }

android {
    namespace = "app.nextmovie"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.nextmovie"
        minSdk = 26
        targetSdk = 36
        versionCode = setting("NEXTMOVIE_VERSION_CODE")?.toInt() ?: 1
        versionName = "1.0"
        // Web OAuth client id: Android's Credential Manager issues Google ID tokens for it.
        // Web client in the same Google Cloud project as the Android clients (nextmovie-493523). Public value.
        buildConfigField("String", "GOOGLE_SERVER_CLIENT_ID",
            "\"${setting("GOOGLE_SERVER_CLIENT_ID") ?: "940558986463-cr0ref3lhl9d5aff4b7ni84rjn66jr8o.apps.googleusercontent.com"}\"")
        buildConfigField("String", "API_BASE", "\"https://www.nextmovie.app\"")
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // Screenshots from the emulator test are kept in build/outputs/connected_android_test_additional_output.
        testInstrumentationRunnerArguments["useTestStorageService"] = "true"
    }

    signingConfigs {
        create("upload") {
            val store = setting("ANDROID_KEYSTORE_PATH")
            if (store != null) {
                storeFile = file(store)
                storePassword = setting("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = setting("ANDROID_KEY_ALIAS") ?: "upload"
                keyPassword = setting("ANDROID_KEY_PASSWORD") ?: setting("ANDROID_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            // Google's public test ads only; never the real units.
            manifestPlaceholders["admobAppId"] = "ca-app-pub-3940256099942544~3347511713"
            buildConfigField("String", "REWARDED_UNIT", "\"ca-app-pub-3940256099942544/5224354917\"")
            buildConfigField("String", "BANNER_UNIT", "\"ca-app-pub-3940256099942544/9214589741\"")
            buildConfigField("boolean", "TEST_ADS", "true")
            applicationIdSuffix = ".debug"
            // With the upload key available, the test APK is signed with it too (one SHA-1 for Google sign-in).
            if (setting("ANDROID_KEYSTORE_PATH") != null) signingConfig = signingConfigs.getByName("upload")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // Real AdMob app and rewarded unit for Next Movie (Android). Without them, no ad is offered.
            // Public ids (they ship inside the app). Secrets of the same name override them.
            manifestPlaceholders["admobAppId"] = setting("ADMOB_ANDROID_APP_ID") ?: "ca-app-pub-7449494514130870~1019771183"
            buildConfigField("String", "REWARDED_UNIT", "\"${setting("ADMOB_ANDROID_REWARDED_UNIT") ?: "ca-app-pub-7449494514130870/3362863497"}\"")
            buildConfigField("boolean", "TEST_ADS", "false")
            // Empty until the AdMob banner unit exists: no banner is shown.
            buildConfigField("String", "BANNER_UNIT", "\"${setting("ADMOB_ANDROID_BANNER_UNIT") ?: "ca-app-pub-7449494514130870/9656044763"}\"")
            if (setting("ANDROID_KEYSTORE_PATH") != null) signingConfig = signingConfigs.getByName("upload")
            // CI only: sign the release build with the debug key so the emulator can run the shrunk (R8) app.
            else if (setting("NEXTMOVIE_RELEASE_DEBUG_SIGNED") == "true") signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    packaging { resources.excludes += "/META-INF/{AL2.0,LGPL2.1}" }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.navigation:navigation-compose:2.8.5")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("io.coil-kt:coil-compose:2.7.0")
    implementation("androidx.browser:browser:1.8.0")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
    implementation("com.android.billingclient:billing-ktx:8.0.0")
    implementation("com.google.android.gms:play-services-ads:23.6.0")
    implementation("com.google.android.ump:user-messaging-platform:3.1.0")
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    debugImplementation("androidx.compose.ui:ui-tooling")
    implementation("androidx.compose.ui:ui-tooling-preview")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation(composeBom)
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test:rules:1.6.1")
    androidTestImplementation("androidx.test.services:storage:1.5.0")
    androidTestUtil("androidx.test.services:test-services:1.5.0")
}
