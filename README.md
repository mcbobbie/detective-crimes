# Deductive Crimes

Deductive Crimes is a spatial logic game for Android and the web. Reconstruct a scene from witness statements, then apply the investigator’s rule to identify the murderer. The game generates and verifies new cases on your device.

## Play

- **Campaign** has 108 cases across six chapters.
- **Unlimited** generates a new case at your chosen difficulty.
- **Daily** generates a case from your local calendar date.
- **Custom** lets you adjust the floor plan size, number of people, clue profile, setting and seed.
- **Training** offers four interactive lessons and targeted practice cases.
- **Cold cases** lets you replay cases from your completed records.

Drag a portrait onto an empty square to note a possible location. To place someone, select their portrait and hold an empty square until it has a solid outline, then release. A quick tap adds or removes a note in **Notes** mode. Choose **Place** for tap or keyboard placement, **Mark** to rule a square out, and **Erase** to clear a square. Tap clue text to highlight relevant objects or people. Tap the numbered control beside a clue to cross it out.

The **Case rules** tab defines all spatial measurements. **Get hint** advances through a clue, an explanation and the exact deduction. **Check case** asks for your accusation after all people are placed.

[Phone installation and updating](docs/INSTALL.md) · [Puzzle engine and storage](docs/ENGINE.md) · [Test results](docs/VERIFICATION.md)

## Develop

Node 24 is used in CI. All browser dependencies are development tooling or files bundled at build time. The shipped game uses browser ES modules and Web APIs with no third-party runtime code.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run test:puzzles
npx playwright install chromium
npm run test:browser
npm run preview
```

The browser tests serve the build under a repository-style subpath. The production build is in `dist/`. Data and engines are precached by a versioned service worker, and the Android build bundles the same files inside a native WebView shell. The [GitHub workflow](.github/workflows/build.yml) runs tests, publishes Pages from the default branch, builds a preview APK, runs its offline emulator test and publishes signed release builds from tags.

Game code, original illustrations and documentation use the [MIT license](LICENSE). The bundled Cormorant Garamond and DM Sans fonts use the SIL Open Font License. Their license notices travel with the fonts in each build.
