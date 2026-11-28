# Verification report

## Puzzle validation

The final sweep passed **1,698 of 1,698 cases**, a **0.00% case failure rate**. The sweep covered the 108 shipped campaign cases, 900 additional seeded cases, 42 daily dates, and one case for each of the 648 custom option combinations.

For each case the sweep checked room connectivity, legal placement, consistent clues, a unique exhaustive solution, completion by documented deductions, the requested difficulty, hint eliminations, and recovery guidance for an incorrect placement. The sweep also regenerated a sample of seeds to test reproducibility and compared every campaign entry against the build catalog.

Generation measurements below include candidate retries and both solvers. They were measured with Node 24.22.3 in Codex Cloud while other test processes were running. These are workstation measurements.

| Level | Validated cases | Median | 95th percentile | Slowest |
| --- | ---: | ---: | ---: | ---: |
| Beginner | 282 | 0.50 ms | 5.51 ms | 42.28 ms |
| Easy | 288 | 0.68 ms | 5.33 ms | 44.07 ms |
| Medium | 285 | 1.70 ms | 10.48 ms | 43.18 ms |
| Hard | 285 | 22.24 ms | 113.97 ms | 306.16 ms |
| Expert | 280 | 14.40 ms | 86.12 ms | 370.82 ms |
| Master | 278 | 215.18 ms | 791.22 ms | 2,119.69 ms |

## Automated checks

- ESLint, TypeScript checks, six unit tests and GitHub workflow syntax validation passed.
- All ten Playwright tests passed in Chromium 156. Coverage included placement, notes, undo and redo, pause, tutorials, custom seed sharing, campaign progression, cold cases, backup export and restore, and IndexedDB recovery.
- Portrait browser tests passed at 320 × 720, 360 × 800, 393 × 873 and 430 × 932. They exercised zoom and clue-panel navigation and measured horizontal page bounds.
- The PWA test verified the active offline cache, disabled networking, closed and reopened the app, generated and solved a new case with hints, reopened to confirm progress, and generated a new Master case and a daily mystery without reconnecting.
- A separate service-worker update test activated a new cached shell and verified that a placement survived opening it offline.
- The Android preview APK built with platform 35 and build-tools 35.0.0. It passed APK signature and alignment verification. Its manifest declares no Android permissions and declares application ID `com.deductivecrimes.casebook.preview`, minimum API 26 and target API 35.
