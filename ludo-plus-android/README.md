# Ludo Plus — Android Studio Kotlin Project

Complete Android Studio compatible Kotlin WebView project bundling the production build of **Ludo Plus** (`app/src/main/assets/www/`).

## Stack & Versions
- **Android Gradle Plugin (AGP):** `9.1.1` (built-in Kotlin support)
- **Gradle:** `9.3.1`
- **Java:** `17` (Temurin recommended)
- **SDK:** `minSdk = 24`, `compileSdk = 35`, `targetSdk = 35`
- **Package / Application ID:** `com.ludoplus.app`

## Included Features
- Loads your live website URL **`https://ludo-plus.ai.studio/`** inside Android WebView, and automatically falls back to the bundled **Ludo Plus** build (`app/src/main/assets/www/index.html`) via `WebViewAssetLoader` if the device is offline or the live URL fails to load.
- JavaScript and DOM storage enabled.
- Internet, network state, and runtime microphone permissions (`RECORD_AUDIO`) for online Firestore multiplayer and WebRTC voice chat.
- Back navigation wired to `WebView.goBack()` via `OnBackPressedDispatcher`.
- File upload chooser (`onShowFileChooser`) and HTTP/HTTPS download support (`DownloadManager`).
- Adaptive vector launcher icon + PNG fallback mipmaps (`mdpi`–`xxxhdpi`) generated from the **Ludo Plus** crest.
- GitHub Actions workflow at `.github/workflows/build-apk.yml` that builds `app/build/outputs/apk/debug/app-debug.apk`, uploads artifact `app-debug-apk`, and publishes a unique `--latest` GitHub Release.

## Important Notes
- **No APK is claimed ready yet** — build it in Android Studio or by pushing this project to a GitHub repository on `main` (or triggering `Build and Publish Debug APK` via `workflow_dispatch`).
- **Google Sign-In inside WebView:** Google blocks OAuth inside embedded WebViews under its secure-browser policy, so offline/bot/local modes run out-of-the-box in the APK while Google Sign-In (`signInWithPopup`) opens in the external browser and cannot automatically pass auth tokens back into an embedded WebView. For full native Google Sign-In on Android, add Android Credential Manager / native Firebase Auth.
- **No fake keys or credentials** were added; the bundled build uses your existing app code unchanged.

## Build with Android Studio
1. Extract the ZIP and open the `ludo-plus-android` folder in Android Studio.
2. Let Gradle sync using JDK 17 and Gradle 9.3.1.
3. Click **Build > Build Bundle(s) / APK(s) > Build APK(s)**.

## Build & Publish Debug APK via GitHub Actions
1. Create a new GitHub repository and push the contents of `ludo-plus-android/` (including `.github/workflows/build-apk.yml`) to the `main` branch.
2. GitHub Actions will automatically build `app/build/outputs/apk/debug/app-debug.apk`, upload the `app-debug-apk` backup artifact, and publish a GitHub Release tagged `debug-apk-build-<run>-<attempt>`.
