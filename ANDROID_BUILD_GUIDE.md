# Piktrio Android Build & Direct APK Download Guide

## Quickest Way: Automatic GitHub APK Download Link (`atakebd-maker/Piktrio`)

This project includes a ready-to-run **GitHub Actions workflow** (`.github/workflows/build-android-apk.yml`) that automatically:
1. Embeds the **Piktrio app icon / favicon** (`public/assets/aistudio/image_bad50ca2.png`) into all Android launcher icon sizes.
2. Connects **live Firebase Firestore** real-time sync (new posts appear automatically inside the app with zero rebuilds).
3. Integrates **live Unity Ads** (`800557383` — `BP_Banner_Android`, `BP_Interstitial_Android`, `BP_Rewarded_Android`, `testMode: false`) using the pure Java plugin `native-android-unity-ads/UnityAdsPlugin.java`.
4. Publishes the compiled APK directly to **GitHub Releases**.

Once you push this code to **`https://github.com/atakebd-maker/Piktrio`** (`main` branch), GitHub will build the APK automatically in ~3–5 minutes and serve it at your permanent direct download link:

```text
https://github.com/atakebd-maker/Piktrio/releases/latest/download/Piktrio.apk
```

*(You can put that exact URL on any download button on your website.)*

---

> **Local Alternative:** If you prefer building on your own computer instead of GitHub Actions, follow the Android Studio steps below.

---

## 1. Install Capacitor & Add Android Platform

Run these commands locally inside the project folder after downloading/cloning the code:

```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
```

The included `capacitor.config.json` already configures:
- **App Name:** `Piktrio`
- **Package ID:** `app.piktrio.prompts`
- **Web Directory:** `dist`
- **HTTPS scheme** for smooth Firestore sync and clipboard access.

---

## 2. Set the App Icon & Splash Screen

Use the existing Piktrio square icon at:
`assets/aistudio/image_bad50ca2.png`

Inside **Android Studio** (`npx cap open android`):
1. Right-click `app` → **New → Image Asset**.
2. Select **Launcher Icons (Adaptive and Legacy)**.
3. Point the foreground/source image to `assets/aistudio/image_bad50ca2.png` and set a crisp background color.
4. Click **Next → Finish**.

---

## 3. Build Release APK (Direct Install) & AAB (Google Play Store)

1. Open the Android project:
   ```bash
   npx cap open android
   ```
2. Wait for Gradle sync to finish.
3. Go to **Build → Generate Signed Bundle / APK...**
   - Choose **APK** to install directly on Android devices for testing.
   - Choose **Android App Bundle (AAB)** to publish on the Google Play Store.
4. Create or select your upload keystore (keep a safe backup of this `.jks` file and passwords!).
5. Select **release** build variant and finish.

Whenever you update web code later:
```bash
npm run build
npx cap sync android
```

---

## 4. Automatic Content Sync (Zero App Rebuild Needed)

Piktrio automatically stays in sync with your website in two ways:
- **Real-time Firestore read-only sync** (`src/services/promptService.ts`) connects to your existing Firebase database (`prompts` and `categories` collections). Whenever a new prompt or category is published on your site:
  - It appears automatically under **All**.
  - **Trending** automatically updates to keep strictly the **12 newest posts** sorted by upload date.
  - Any new category automatically appears in the horizontal category bar.
  - Duplicate records sharing the same `imageUrl` are deduplicated cleanly.
- **Static JSON feed backup** (`https://piktrio.vercel.app/prompts.json`) is automatically regenerated on every `npm run build` via `scripts/generate-sitemap.ts`.

---

## 5. Unity Ads Integration (LIVE Mode — Ready for GitHub Actions & Android Studio)

Your Piktrio **live** Unity Ads credentials are active inside `src/services/unityAds.ts` and `native-android-unity-ads/UnityAdsPlugin.java` (`testMode: false` — **no test ads**):
- **Game ID:** `800557383`
- **Organization Core ID:** `18968578355669` *(dashboard reference only)*
- **Banner (`BP_Banner_Android`):** Persistent live banner docked cleanly above the fixed Bottom Navigation Bar (`58dp` offset) across Home, Favorites, and Details with automatic clearance padding so nothing overlaps images or `Copy Prompt`.
- **Interstitial (`BP_Interstitial_Android`):** Automatically preloaded in native Java and shown every 3rd prompt return (with a 45-second cooldown) so image taps and `Copy Prompt` stay instant.
- **Rewarded (`BP_Rewarded_Android`):** Optional **"Watch a Short Ad to Support Piktrio"** button placed below `Copy Prompt` inside the Android APK (never blocks copying).

### Before generating your downloadable APK
1. In **Unity Dashboard → Monetization → Settings → Test Mode**, verify **Test Mode is OFF** so live ads serve directly.
2. Add the Unity Ads SDK dependency to `android/app/build.gradle`:
   ```groovy
   dependencies {
       implementation 'com.unity3d.ads:unity-ads:4.12.5'
   }
   ```
3. Copy `native-android-unity-ads/UnityAdsPlugin.java` into:
   `android/app/src/main/java/app/piktrio/prompts/UnityAdsPlugin.java`
   *(Or run `node scripts/prepare-android-apk.mjs` to do steps 2–3 + permissions automatically. `UnityAdsPlugin.kt` is also included if your Android project uses Kotlin.)*
4. Register the plugin inside `MainActivity.java`: add `registerPlugin(UnityAdsPlugin.class);` before `super.onCreate(savedInstanceState);`
5. Build your APK (automatically via `.github/workflows/build-android-apk.yml` on GitHub, or manually via **Build → Generate Signed Bundle / APK... → APK** in Android Studio).

> **Important Note on Inline Banners:** Unity Ads allows one live `BannerView` instance per placement ID on screen at a time. Docking `BP_Banner_Android` persistently above the bottom navigation bar ensures maximum live visibility with zero scroll lag, flickering, or accidental overlap over images and buttons. If you later create separate banner Placement IDs for mid-feed slots, you can bind them independently inside `UnityAdsPlugin.java`.
> **Account safety:** Do not click your own live ads on your personal phone, as invalid clicks can limit or suspend your Unity Ads account.
