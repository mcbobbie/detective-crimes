# Install and update on Android

## Web app

1. Open the deployed GitHub Pages site in Chrome on your Pixel.
2. Wait for **Offline ready**. The app has checked that the complete game, worker, puzzle engine, campaign and artwork are cached.
3. In Chrome’s menu choose **Install app** or **Add to Home screen**. The game also offers **Install app** in Settings.
4. Open the game from your launcher. Unlimited and daily generation work in airplane mode.

When an update finishes caching, the new version opens at the next launch. **Reload for update** switches to it immediately. Saved games stay in the browser profile on that same site. Export a backup before clearing Chrome’s storage or moving to another browser or GitHub Pages address.

## APK

1. Download the APK from the repository’s **Releases** page for a stable build. During development, get the **deductive-crimes-android-preview** artifact from a successful GitHub Actions run and open the APK inside its ZIP.
2. Tap the APK in Android’s Files or Downloads app. If Android asks, allow installs from that app and then tap **Install**.
3. Open **Deductive Crimes**. It can launch and generate cases in airplane mode from first install.

Stable builds use `com.deductivecrimes.casebook`. Install a newer stable APK over the existing installation. Android keeps progress when the application ID and signing certificate match. The version code derives from the three numeric components in `package.json`.

Preview builds use `com.deductivecrimes.casebook.preview` and a temporary signing key. For a different preview build, export your backup before uninstalling the previous preview. To move to a stable build, install it and restore the backup. The stable and preview app IDs can coexist.

To transfer progress between Android and the web, use **Settings → Export backup**, choose a folder on the device and use **Settings → Import backup** in the other edition. The import screen shows the number of investigations and asks before replacing local progress.

## GitHub setup for maintainers

After the repository is connected, select **GitHub Actions** under **Settings → Pages → Source**. The build workflow deploys Pages on pushes to `main` and also supports **Run workflow**. The preview APK is available in the successful run’s **Artifacts** section. A `preview-<major>.<minor>.<patch>` tag publishes a public prerelease after its offline emulator test passes.

For stable release signing, a maintainer provisions one Android signing keystore and adds four repository Actions secrets. Use the same keystore and alias for every release and keep a private recovery copy.

| Actions secret | Value |
| --- | --- |
| `DC_ANDROID_KEYSTORE_BASE64` | Base64-encoded signing keystore |
| `DC_ANDROID_KEY_ALIAS` | Key alias |
| `DC_ANDROID_STORE_PASSWORD` | Keystore password |
| `DC_ANDROID_KEY_PASSWORD` | Signing key password |

Keep signing material out of the repository, patches and build artifacts. Tag a tested commit `v<major>.<minor>.<patch>` to match `package.json`. The release job signs and verifies the APK after its preview counterpart passes the offline emulator test, then attaches the APK and SHA-256 checksum to the GitHub release.

For local or automated packaging outside Actions, the Android build expects Java 21, SDK platform 35, Android build-tools 35.0.0 and an existing `dist/`. It assembles resources with AAPT2, converts Java bytecode with D8, and verifies alignment, signing and the absence of an internet permission. The local SDK path can be supplied through `ANDROID_HOME`.
