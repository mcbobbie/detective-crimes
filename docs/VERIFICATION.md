# Verification report

## Puzzle validation

The final sweep passed **1,698 of 1,698 cases**, a **0.00% case failure rate**. The sweep covered the 108 shipped campaign cases, 900 additional seeded cases, 42 daily dates, and one case for each of the 648 custom option combinations.

For each case the sweep checked room connectivity, legal placement, consistent clues, a unique exhaustive solution, completion by documented deductions, the requested difficulty, hint eliminations, and recovery guidance for an incorrect placement. The sweep also regenerated a sample of seeds to test reproducibility and compared every campaign entry against the build catalog.

Generation measurements below include candidate retries and both solvers. They were measured with Node 24.22.3 in Codex Cloud while other test processes were running. These are workstation measurements.

| Level | Validated cases | Median | 95th percentile | Slowest |
| --- | ---: | ---: | ---: | ---: |
| Beginner | 282 | 0.54 ms | 1.73 ms | 30.77 ms |
| Easy | 288 | 0.45 ms | 2.65 ms | 34.71 ms |
| Medium | 285 | 1.11 ms | 3.96 ms | 34.09 ms |
| Hard | 285 | 10.61 ms | 88.33 ms | 157.33 ms |
| Expert | 280 | 25.88 ms | 126.35 ms | 402.64 ms |
| Master | 278 | 208.09 ms | 659.48 ms | 2,957.66 ms |

## Automated checks

- ESLint, TypeScript checks, six unit tests and GitHub workflow syntax validation passed.
- All eleven Playwright tests passed in Chromium 156. Coverage included placement, notes, undo and redo, pause, tutorials, custom seed sharing, campaign progression, cold cases, backup export and restore, IndexedDB recovery, and using a reserved case after an offline restart.
- Portrait browser tests passed at 320 × 720, 360 × 800, 393 × 873 and 430 × 932. They exercised zoom and clue-panel navigation and measured horizontal page bounds.
- The PWA test verified the active offline cache, disabled networking, closed and reopened the app, generated and solved a new case with hints, reopened to confirm progress, and generated a new Master case and a daily mystery without reconnecting.
- A separate service-worker update test activated a new cached shell and verified that a placement survived opening it offline.
- The Android 1.0.1 preview APK built with platform 35 and build-tools 35.0.0. It passed APK signature and alignment verification. Its manifest declares no Android permissions and declares application ID `com.deductivecrimes.casebook.preview`, minimum API 26 and target API 35.
- An Android 15 software emulator installed the 1.0.1 APK, started its activity in airplane mode with Wi-Fi disabled, and reported the bundled WebView URL. The software emulator's debugger and screen capture timed out before gameplay could be verified. The workflow includes a first-launch, generation, hint, completion and restart check for a hardware-accelerated Android runner.
