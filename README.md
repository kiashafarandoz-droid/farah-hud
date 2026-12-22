# FARAH HUD

An Android-first Expo app prototype for a bilingual FARAH assistant. It includes a dark HUD interface, six configurable agent workspaces, on-device preference storage, secure local storage for an optional Gemini API key, Gemini text replies, Android speech recognition, and Android text-to-speech.

## Run and build

```sh
npm ci
npm start
```

Push to `main` or run **Build FARAH Android APK** manually in GitHub Actions. The debug APK is published as the `farah-hud-debug-apk` workflow artifact.

## Important capability boundaries

- Add your own Google AI Studio API key under Settings. It stays in Android secure storage and is not included in the repository or APK. Google API quotas and pricing are controlled by Google; free use is not guaranteed.
- Speech output uses Android's installed voices. Persian output requires a Persian TTS voice on the device.
- Speech input opens Android's system speech-recognition UI while the app is in use. It is not an always-on background listener.
- The agent workspaces currently share the configured Gemini service with different role instructions. They are not independent third-party assistants or services.
- Gmail OAuth/admin approvals, cloud profiles and channels, live market feeds, social-account OAuth, an animated portrait asset, and background overlay listening are not configured. They require credentials, verified integrations, reference assets, and/or explicit Android permissions. The app does not pretend these features are connected.
- Android does not permit unrestricted always-on microphone listening in the background. Overlay display and foreground voice services require a dedicated Android implementation and clear user consent.
