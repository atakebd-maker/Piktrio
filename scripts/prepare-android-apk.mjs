import fs from 'fs';
import path from 'path';

const root = process.cwd();
const androidDir = path.join(root, 'android');
const appDir = path.join(androidDir, 'app');
const javaPkgDir = path.join(appDir, 'src', 'main', 'java', 'app', 'piktrio', 'prompts');

if (!fs.existsSync(appDir)) {
  console.error('[prepare-android-apk] android/app directory not found. Run `npx cap add android` first.');
  process.exit(1);
}

// 1. Copy pure Java UnityAdsPlugin into app package
fs.mkdirSync(javaPkgDir, { recursive: true });
const pluginSrc = path.join(root, 'native-android-unity-ads', 'UnityAdsPlugin.java');
const pluginDest = path.join(javaPkgDir, 'UnityAdsPlugin.java');
fs.copyFileSync(pluginSrc, pluginDest);
console.log('[prepare-android-apk] Copied UnityAdsPlugin.java');

// 2. Write clean MainActivity.java with UnityAdsPlugin + Android 15 edge-to-edge safe-area insets
const mainActivityPath = path.join(javaPkgDir, 'MainActivity.java');
const mainActivityJava = `package app.piktrio.prompts;

import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(UnityAdsPlugin.class);
        super.onCreate(savedInstanceState);

        // Keep WebView cleanly below the Android status bar/notch and above system nav bar
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }
    }
}
`;
fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf-8');
console.log('[prepare-android-apk] Updated MainActivity.java with UnityAdsPlugin and system-bar safe insets');

// 3. Add Unity Ads SDK dependency to android/app/build.gradle
const buildGradlePath = path.join(appDir, 'build.gradle');
if (fs.existsSync(buildGradlePath)) {
  let gradle = fs.readFileSync(buildGradlePath, 'utf-8');
  const depLine = "    implementation 'com.unity3d.ads:unity-ads:4.12.5'";
  if (!gradle.includes('com.unity3d.ads:unity-ads')) {
    gradle = gradle.replace(/dependencies\s*\{/, `dependencies {\n${depLine}`);
    fs.writeFileSync(buildGradlePath, gradle, 'utf-8');
    console.log('[prepare-android-apk] Added Unity Ads dependency to build.gradle');
  }
}

// 4. Add INTERNET & AD_ID permissions to AndroidManifest.xml (required by Unity Ads on Android 13+)
const manifestPath = path.join(appDir, 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf-8');
  const permissionsToAdd = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'com.google.android.gms.permission.AD_ID',
  ];
  for (const perm of permissionsToAdd) {
    if (!manifest.includes(perm)) {
      manifest = manifest.replace(
        '</manifest>',
        `    <uses-permission android:name="${perm}" />\n</manifest>`
      );
    }
  }
  fs.writeFileSync(manifestPath, manifest, 'utf-8');
  console.log('[prepare-android-apk] Ensured AndroidManifest permissions (INTERNET, ACCESS_NETWORK_STATE, AD_ID)');
}

// 5. Remove default Capacitor adaptive icon XML overrides so Piktrio PNG mipmaps always display
const anydpiDir = path.join(appDir, 'src', 'main', 'res', 'mipmap-anydpi-v26');
if (fs.existsSync(anydpiDir)) {
  for (const file of fs.readdirSync(anydpiDir)) {
    if (file.startsWith('ic_launcher')) {
      fs.unlinkSync(path.join(anydpiDir, file));
    }
  }
  console.log('[prepare-android-apk] Removed default Capacitor adaptive icon XMLs');
}
