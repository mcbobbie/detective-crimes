# Engine and offline architecture

## Case generation

Cases are deterministic for a versioned seed and the chosen profile. The daily seed uses the device’s local calendar date. Custom case codes carry the input profile. Case identifiers beginning with `dc1/` are tied to this version of the generator. Preserve that generator or add version dispatch if future releases change its output.

A seeded process grows rooms from distinct centers using four-neighbor expansion. Each room remains connected. It places characters on distinct squares, assigns furniture to other squares and selects an investigator’s rule that names exactly one culprit in the proposed reconstruction. Different settings supply connected room labels with their own naming conventions. Different seeds produce distinct room geometries, character assignments and clues.

Candidate clues are true of the proposed reconstruction. The generator prefers ordinary room, object and spatial statements, with coordinate alternatives for advanced witness deductions. Expert cases construct overlapping candidate domains that force a reserved pair. Master cases use arc-consistent cycles of spatial relations. Each choice has support in the individual relations, while tracing a particular choice through the cycle produces a contradiction. The generator samples different geometries and relations, with a constructed row/column/distance pattern available when sampling does not find a suitable cycle.

The generator discards any candidate outside the requested reasoning tier, then tries removing individual clues and repeats validation. Failed candidate generation has both attempt and elapsed-time limits. Unsupported settings cannot be requested from the custom form.

## Validation and proof

| Solver | Method |
| --- | --- |
| Exhaustive | Enumerates assignments using minimum remaining values, forward-checks the remaining domains after each assignment and stops on a second solution or its node budget. |
| Human-style | Removes candidates using direct evidence, assigned occupancy, binary spatial support, reserved squares and a bounded hypothetical deduction with a recorded contradiction. |

The solvers share the formal meaning of the clues. They use different solving algorithms and neither receives the proposed solution while solving. Generation accepts a case only when independent enumeration finds one reconstruction and the deduction engine finishes without an unproven placement. An additional check requires advanced cases to stall when their target technique is unavailable.

Difficulty uses the following profiles. Board size organizes the presentation and the available custom options.

| Level | Required reasoning |
| --- | --- |
| Beginner | Direct evidence and occupancy |
| Easy | One spatial relation |
| Medium | Multiple spatial relations with short dependency chains |
| Hard | At least three spatial relations and a multi-step support chain |
| Expert | A reserved pair is required |
| Master | A supported hypothetical placement must be disproved |

Deduction records contain the clue, technique, character, removed squares and dependency depth. Hints rerun this solver under the player’s placements. A conflicting marker can be tested in isolation and reported as a failed placement assumption. Marks and notes are the detective’s annotations. The checker verifies every clue, all occupancy restrictions and the investigator’s rule.

## Offline operation and data

- New investigations run in a cancellable module Web Worker. While the app is visible and idle, it prepares at most one ready case per difficulty. The validated reserve is stored in IndexedDB so it is available after an offline restart.
- The build hashes the assets, then generates a service worker that installs only after all assets have cached. The previous asset cache remains available while an already-open window still uses it. The app verifies the active cache before reporting **Offline ready**.
- Progress uses IndexedDB with a small, synchronous local storage recovery copy for ordinary saves. Snapshots include a monotonic revision and a format version. The active board, cases, history, completed results and preferences live inside the same portable backup format.
- The Android shell serves its APK assets under a fixed private HTTPS origin inside the WebView. It intercepts asset loads locally and omits Android’s internet permission. The platform file picker handles backup import and export.
