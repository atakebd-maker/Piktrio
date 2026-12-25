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

// 2. Register UnityAdsPlugin inside MainActivity.java
const mainActivityPath = path.join(javaPkgDir, 'MainActivity.java');
if (fs.existsSync(mainActivityPath)) {
  let content = fs.readFileSync(mainActivityPath, 'utf-8');
  if (!content.includes('registerPlugin(UnityAdsPlugin.class)')) {
    if (content.includes('onCreate(')) {
      content = content.replace(
        'super.onCreate(savedInstanceState);',
        'registerPlugin(UnityAdsPlugin.class);\n        super.onCreate(savedInstanceState);'
      );
    } else {
      content = content.replace(
        /public class MainActivity extends BridgeActivity\s*\{/,
        `import android.os.Bundle;\n\npublic class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        registerPlugin(UnityAdsPlugin.class);\n        super.onCreate(savedInstanceState);\n    }\n`
      );
      // Avoid duplicate import location by placing import before class declaration safely
      content = content
        .replace('package app.piktrio.prompts;\n', 'package app.piktrio.prompts;\n\nimport android.os.Bundle;\n')
        .replace('\nimport android.os.Bundle;\n\npublic class MainActivity', '\npublic class MainActivity');
    }
    fs.writeFileSync(mainActivityPath, content, 'utf-8');
    console.log('[prepare-android-apk] Registered UnityAdsPlugin in MainActivity.java');
  }
}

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
