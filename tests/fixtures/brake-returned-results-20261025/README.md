# Historical brake publication acceptance inputs

This acceptance test replays the 25 October 2026 publication plan against its original before snapshot, reviewed candidates and supplier evidence. These inputs are not stored in this repository.

Restore every path listed in `required-files.json` from the original execution backup into the repository root. Preserve the original bytes and source provenance. Do not regenerate a before snapshot from the current database, replace evidence with synthetic HTML, or change expected counts to make the test pass.

Run from the repository root:

```sh
node --import tsx --test tests/brake-returned-results-publish-20261025.test.mjs
```

Acceptance remains: 22 approvals, 20 restored relationships, 2 insertions, 4 already published, 158 pending and 61 additional application-years. `npm test` continues to run this test and fails when required evidence is missing. No production import command is needed to run this test.
