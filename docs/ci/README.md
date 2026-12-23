# CI/CD documentation

| | |
|--|--|
| **Status** | ✅ Active |
| **Document class** | REFERENCE |
| **Owner role** | Platform / CI maintainer |
| **Last reviewed** | 2026-12-22 |

Current CI/CD contracts and policies:

- [Affected test execution](AFFECTED_TEST_EXECUTION_V1.md)
- [Change classifier](CHANGE_CLASSIFIER_V1.md)
- [Full release lane](FULL_RELEASE_LANE_V1.md)
- [Auto-merge policy](AUTO_MERGE_POLICY_V1.md) — **disabled since 2026-12-23**; every merge is manual
- [Auto-merge live proof](AUTO_MERGE_LIVE_PROOF_V1.md) — evidence, not policy
- [Project status automation](PROJECT_STATUS_AUTOMATION_V1.md)

Gates described elsewhere: native build proof ([how to order one](FULL_RELEASE_LANE_V1.md#ordering-a-native-build-proof-for-a-pull-request-851), [Mobile runbook](../en/operations/MOBILE.md), `scripts/check_native_build_proof.py`), pilot evidence and T92 ([Pre-release verification](../en/operations/PRE_RELEASE_VERIFICATION.md)), driving APK ([DRIVING_APK](../en/operations/DRIVING_APK.md)).

Known open defects: the auto-merge workflow ends in `startup_failure` on `pull_request_target` events (#764); a workflow contract test is not run and the test planner skips deleted files (#765).

Workflow YAML remains the executable source for job wiring. Documents explain the contract; when docs and workflow disagree, fix them in the same PR.