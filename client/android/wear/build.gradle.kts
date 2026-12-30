plugins { id("com.android.application") }

android {
    namespace = "in.myear.wear"
    compileSdk = 35
    defaultConfig {
        applicationId = "in.myear.wear"
        minSdk = 28
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
}

dependencies { testImplementation("junit:junit:4.13.2") }
