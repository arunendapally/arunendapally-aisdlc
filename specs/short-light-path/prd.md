# PRD: short-light-path

## Intent

- Change: productivity: keep improving the product (Arun, 2026-12-25). The work picked under that ask: a small feature takes about three times as long with ai-sdlc as without it, and most of the extra is writing.
- Smallest: a small feature writes only what the light lane requires
- Drop if: not stated in the request

## Requirements

- R1. (must) A small feature starts with documents that hold only what the light lane requires; the full lane starts with the full ones. Needs: which lane the work is in.
- R2. (must) Whoever starts a small feature is told the whole path to a raised PR at once. Needs: nothing new.
- R3. (must) A small feature passes Build with its approach written down and no task list; a task list that is there is still checked, and the full lane still needs one. Needs: which lane the work is in.
- R4. (must) What a small feature leaves out of its PRD is named in one warning, not one each. Needs: nothing new.
- R5. (must) Every check that proves the change stays: criteria with tests, tests that fail on the old code, the review, and what was not verified. Needs: nothing new.

## Out of scope

- When a separate reviewer runs (30 code lines or more): it finds real test gaps, so it stays.
- The full lane, and the bug and task documents: unchanged.
- Dropping acceptance.feature: it is what ties each requirement to a test.
