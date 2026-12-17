# Hear direct-build component caches

Direct builds restore independently keyed myserver (Whisper/SenseVoice), Qwen,
LGPL FFmpeg and Cargo caches. Application commit/version changes alone do not
invalidate engine binaries. Keys include actual component adapters and pinned
upstream revisions, compiler/toolchain versions, runner image, architecture,
backend settings and CUDA redistribution lock. FFmpeg also records its MinGW
runtime inputs. Cache implementation changes and key rotation invalidate keys.

Only AES-256-GCM ciphertext and an envelope are stored in GitHub Actions cache.
Configure repository secret `HEAR_BUILD_CACHE_KEY` as base64 of 32 random bytes.
Private Rust compiler metadata, source checkouts and credentials must never be
uploaded as plaintext cache paths. A missing key disables caching; rejected or
unavailable caches fall back to normal builds. Plaintext staging is temporary.

Runtime caches accept exact keys only. Authentication, archive paths, all file
hashes, upstream/adapter receipts and CUDA runtime hashes pass before destination
files are copied or cached code is run. Their original build source is retained
in the encrypted manifest. Existing staging/audit checks still validate the
runtime against the application sources and final package manifests.

Cargo may restore an older source snapshot with the same lock/toolchain prefix.
It always runs the real native build and lifecycle tests afterward; a Cargo hit
never attests native compilation, installation or ASR acceptance. Application
assembly, signing, notarization, artifact manifests and installed-candidate QA
remain mandatory.

`component-cache-check.yml` exercises cold save and authenticated warm restore
on separate Linux and Windows runners, plus corruption/source/toolchain rejection
tests. Its tiny public fixture verifies transport, not an ASR engine or GPU.
Actual production cache hit rates and saved build time must be measured after a
successful cached production build; the first build populates these caches.

Use the stable `ci/hear-direct` workflow ref for subsequent direct releases.
GitHub caches are scoped to workflow branches; a new per-version branch cannot
reuse another non-default branch's cache. Keep the private source input pinned
to its complete commit SHA and record the exact public workflow commit:

```sh
gh workflow run direct-release-candidates.yml --repo lwtlab/hear \
  --ref ci/hear-direct -f source_ref=<complete-private-source-sha> -f target=all
```

Adopting this workflow does not change already running builds or their recorded
workflow/source identities. A delivery-only gitlink update does not change the
compiled candidate's original source SHA or permit skipping its release gates.
