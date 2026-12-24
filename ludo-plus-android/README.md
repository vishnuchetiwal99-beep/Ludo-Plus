# Ludo Plus — Android Studio Kotlin Project

Complete Android Studio compatible Kotlin WebView project bundling the production build of **Ludo Plus** (`app/src/main/assets/www/`).

## Stack & Versions
- **Android Gradle Plugin (AGP):** `9.1.1` (built-in Kotlin support)
- **Gradle:** `9.3.1`
- **Java:** `17` (Temurin recommended)
- **SDK:** `minSdk = 24`, `compileSdk = 35`, `targetSdk = 35`
- **Package / Application ID:** `com.ludoplus.app`

## Included Features
- Loads the bundled **Ludo Plus** build (`app/src/main/assets/www/index.html`) via `WebViewAssetLoader`, so the native Android sign-in bridge and web app stay in sync.
- JavaScript and DOM storage enabled.
- Internet, network state, and runtime microphone permissions (`RECORD_AUDIO`) for online Firestore multiplayer and WebRTC voice chat.
- Back navigation wired to `WebView.goBack()` via `OnBackPressedDispatcher`.
- File upload chooser (`onShowFileChooser`) and HTTP/HTTPS download support (`DownloadManager`).
- Adaptive vector launcher icon + PNG fallback mipmaps (`mdpi`–`xxxhdpi`) generated from the **Ludo Plus** crest.
- GitHub Actions workflow at `.github/workflows/build-apk.yml` that builds `app/build/outputs/apk/debug/app-debug.apk`, uploads artifact `app-debug-apk`, and publishes a unique `--latest` GitHub Release.

## Important Notes
- **No APK is claimed ready yet** — build it in Android Studio or by pushing this project to a GitHub repository on `main` (or triggering `Build and Publish Debug APK` via `workflow_dispatch`).
- **Google Sign-In:** The Android app uses Credential Manager to get a Google ID token, then signs into Firebase from the WebView. The web app continues to use Firebase popup sign-in in regular browsers. Configure an Android OAuth client in the same Google Cloud project for package `com.ludoplus.app` and the APK signing certificate SHA-1. GitHub Actions prints that fingerprint for each build. Because CI creates a temporary debug key, the fingerprint changes between runs; use the same local signing key for future builds or configure a persistent keystore in CI. Keep the web client ID in `firebase-applet-config.json`.
- **No fake keys or credentials** were added; the bundled build uses your existing app code unchanged.

## Build with Android Studio
1. Extract the ZIP and open the `ludo-plus-android` folder in Android Studio.
2. Let Gradle sync using JDK 17 and Gradle 9.3.1.
3. Click **Build > Build Bundle(s) / APK(s) > Build APK(s)**.

## Build & Publish Debug APK via GitHub Actions
1. Push the repository to the `main` branch or trigger `Build and Publish Debug APK` using `workflow_dispatch`.
2. GitHub Actions builds the web app, packages it into Android, builds `app/build/outputs/apk/debug/app-debug.apk`, uploads the `app-debug-apk` artifact, and publishes a release.
