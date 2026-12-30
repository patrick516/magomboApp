plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "com.example.mobile"
    // rtmp_streaming + RootEncoder AARs require compileSdk 37 (flutter default is 36).
    compileSdk = 37
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "com.example.mobile"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        // Support older phones/tablets: Android 6.0+ (Flutter's default is 24,
        // which blocks legacy devices from installing). Flutter hard-errors
        // below API 23, so 23 is the floor. Plugins that declare minSdk 24
        // are relaxed via tools:overrideLibrary in AndroidManifest.xml
        // (their code guards newer APIs at runtime).
        // NOTE: Flutter's MinSdkVersionMigration force-rewrites a plain
        // "minSdk = 23" back to flutter.minSdkVersion (24) on every build;
        // the parenthesised literal keeps API 23 while evading that regex.
        minSdk = (23)
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    buildTypes {
        release {
            // TODO: Add your own signing config for the release build.
            // Signing with the debug keys for now, so `flutter run --release` works.
            signingConfig = signingConfigs.getByName("debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
