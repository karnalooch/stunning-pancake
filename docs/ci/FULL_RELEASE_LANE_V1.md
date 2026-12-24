# Full / Release Validation lane

Status: **ACTIVE**

## Purpose

Routine pull requests use the lane-based change classifier and should pay only
for the checks their diff can affect. Heavyweight whole-system evidence lives
in one explicit Full / Release Validation workflow instead of being charged to
every PR.

The canonical workflow is `.github/workflows/full-release.yml`.

## Triggers

The lane runs:

- manually through `workflow_dispatch`;
- nightly on schedule;
- for release tags matching `v*.*.*`.

The ordinary `4VELO CI/CD Pipeline` no longer owns a nightly schedule. Pushes
to `main` may still retain broad/full non-native regression during staged
rollout, but an ordinary merge/push must not rebuild an Android APK.

## Heavyweight evidence

The lane is fail-closed and requires all five proofs:

1. **Full monorepo regression** — canonical repository quality baseline on
   PostgreSQL/PostGIS + Redis with Python and pnpm dependencies installed, plus
   the real `backend/test_rls.py` tenant-isolation integration gate. The RLS
   proof is blocking and fail-closed: it has no SQLite fallback, conditional
   skip, or `continue-on-error`. The existing limited `fourvelo_rls_test`
   role remains the behavioral proof boundary so the Postgres service's
   superuser does not bypass RLS during the isolation assertions.
2. **Telemetry durable ingest integration** — authenticated/scoped pilot batch
   ingest against real PostgreSQL/PostGIS-compatible storage and Redis. The T20
   proof verifies transactional GPS + receipt persistence, exact retry/dedupe,
   privacy-drop accounting, and fail-closed behavior when receipt storage is
   unavailable. The job checks out the exact requested source SHA; T92 inherits
   it by reusing this Full Release workflow.
3. **Full Android native smoke** — reusable Mobile Native Smoke, including
   clean Expo prebuild and APK packaging. On pull requests this heavyweight
   proof is intentionally **deferred** by the Gumball CI Cost Governor; it is
   required on manual/nightly/tag/reusable release execution.
4. **Home Lab configuration proof** — reusable home-lab control/crypto tests and
   layered Compose validation.
5. **Kubernetes + release proof** — reusable K8s manifest/build/release gate.

A final job named **Full Release Gate** succeeds only when every proof above
succeeds.

## Security boundaries

- The orchestrator has `contents: read` only.
- It does not inherit or request deployment secrets.
- It always calls the Kubernetes release workflow with `deploy_target: none`.
- The Kubernetes validation workflow itself does not need registry write access
  because its Docker builds use `push: false`.
- Production deployment and post-deploy Live Map smoke remain separate,
  explicit operational actions.

## Ownership of periodic checks

Periodic Android drift validation is owned by this nightly Full / Release lane.
The standalone Mobile Native Smoke remains:

- path-aware on pull requests, with the heavy Android job deferred;
- path-filtered on relevant pushes to `main`, but limited to cheap routing and
  reporting — the APK build is deferred there too;
- manually runnable as an explicit native proof;
- reusable by Full / Release Validation, whose release caller explicitly forces
  the exact-SHA APK proof.

This prevents duplicate scheduled Gradle builds.

## Relationship to PR CI

`Aggregate CI gate` remains the authoritative merge gate for normal pull
requests. `Full Release Gate` is release/nightly evidence and must not become
an excuse to weaken change-classified PR coverage.

CI-core, unknown runtime, or ambiguous configuration changes still fail closed
to broad/full PR coverage.


## Gumball Proof Broker

Routine pull requests and ordinary pushes/merges to `main` never compile an
Android APK automatically.

When exact native/release evidence is actually needed for a PR, an authorized
repository writer requests it from the PR conversation:

```text
/gumball proof android-native-release
```

The trusted broker runs from the default branch, resolves the current PR head
SHA, validates the allow-listed workflow contract, derives a deterministic
request id, rejects duplicate queued/running work and dispatches
`mobile-native-smoke.yml` with that exact SHA and `release=true`.

The same proof can be requested by applying the
`proof:android-native-release` label. GitHub `workflow_dispatch` remains an
operator fallback.

For `pull_request` events the Full Release orchestrator expects the Android
job to be `skipped`; that is a deliberate Gumball `DEFER`, not a missing
proof. For manual, scheduled, tagged and reusable release execution the Android
proof remains required and the final Full Release Gate still fails closed if it
does not succeed.

## Ordering a native build proof for a pull request (#851)

A proof takes about 50 minutes of CI and counts only for one head SHA. The rules of
the gate are in the [Mobile runbook](../en/operations/MOBILE.md) ("Native build
proof gate") and in `scripts/check_native_build_proof.py`; the commands are
printed by the failing gate itself. This is only the order of work.

1. **Is a proof needed?** Open the log of the `Native build proof` job for the
   current head. "No native changes" ends here. Do not decide from the planner
   lane alone: the gate always compares with `main`, the planner with the base
   of the pull request.
2. **Is there a valid one already?** The same log names an accepted build or says
   why none counts (still running, failed, debug only, expired, another SHA).
   Only the exact head SHA counts; an equal native fingerprint does not. An
   expired artifact is renewed by rerunning that build.
3. **Order once, at the end.** Only after the review of the change says GO,
   after `main` has been merged into the branch, and when this pull request is
   the next one to merge: `main` requires an up-to-date branch, so any merge
   before yours changes the SHA and voids the proof. Push nothing until the pull
   request is merged. Order with the broker comment shown above; then rerun the
   failed gate.
4. **When the build fails,** read its log first. Retry the same SHA only for an
   environment error (a dependency download, the runner). An error of the change
   needs a fix, a new GO and a new SHA. A newer failed build of a SHA overrides
   an earlier successful one.
5. **Several native changes** go into one final pull request: each pull request
   with a native change, stacked ones too, needs its own proof.
