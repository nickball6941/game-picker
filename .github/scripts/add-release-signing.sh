#!/usr/bin/env bash
# Appends a release signing config to the prebuilt android/app/build.gradle.
# Values come from environment variables set by the workflow.
set -euo pipefail
cat >> android/app/build.gradle <<'GRADLE'

// Added by .github/scripts/add-release-signing.sh (CI only)
android {
    signingConfigs {
        ciRelease {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.ciRelease
        }
    }
}
GRADLE
