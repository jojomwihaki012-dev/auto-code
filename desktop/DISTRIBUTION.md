# CodeBona AI — signing & distribution

Everything needed to ship a signed desktop release is prepared in
this repo. **Nothing is signed yet** — there are no Apple Developer
certificates, no Windows code-signing certificate, and no Apple ID
here, and nothing has been bought. This guide is the checklist to
run the moment those exist.

## Current status

| Piece | Status |
|---|---|
| Tauri updater plugin (Rust + JS) | Wired in. The app checks GitHub Releases on launch (desktop only) and shows an in-app banner when a newer signed version exists. |
| Updater keypair | **Generated.** Public key is in `src-tauri/tauri.conf.json`. The **private key is NOT in the repo** — it is at `~/workspace/codebona-tauri-updater-private.key` (chmod 600) on the machine that generated it. Back it up somewhere safe (password manager / encrypted backup). **If it is lost, old installs can never trust a new key** — you would have to generate a new keypair, update the public key in the config, and ship it in a release users install manually. |
| GitHub Actions release workflow | `.github/workflows/release.yml` — builds macOS / Windows / Ubuntu on a `v*` tag, signs when secrets are present, uploads installers + `SHA256SUMS.txt` (+ signed `latest.json` for the updater when the updater key is present). Unsigned builds still succeed and are labelled unsigned. |
| macOS entitlements | `src-tauri/entitlements.plist` — network client (webview + updater), network server (the sidecar binds 127.0.0.1), WebKit JIT (`allow-jit` + `allow-unsigned-executable-memory`). |
| Windows signing config | `tauri.conf.json` → `bundle.windows`: SHA-256 digest, DigiCert timestamp server, WiX `en-US`, NSIS per-user install. `certificateThumbprint` is `null` until a certificate exists. |
| Linux checksums | `scripts/checksums.mjs` — generates `SHA256SUMS.txt` for every bundle; the release workflow runs it automatically. |
| Release notes template | `.github/RELEASE_TEMPLATE.md` — the workflow fills in the version and date. |

## ⚠️ Blocker: the Tauri icons are missing from PR #10

The 5 binary icons (`src-tauri/icons/*.png`, `*.ico`) and the 2
`src-tauri/resources/next-app/` placeholders could not be pushed
through the GitHub connector (it rejects non-UTF-8 content), so
they are **not on the `feature/desktop-tauri` branch on GitHub**.
`cargo tauri build` from the PR branch **fails** until they are
added. Fix, from a machine with GitHub push access:

```sh
git checkout feature/desktop-tauri
git pull   # or fetch the snapshot head
cp /path/to/local/src-tauri/icons/* src-tauri/icons/   # from this checkout
git add src-tauri/icons src-tauri/resources/next-app/
git commit -m "Add Tauri icons and packaging placeholders"
git push origin feature/desktop-tauri
```

or regenerate them in the PR checkout with `npx @tauri-apps/cli icon
/path/to/icon.png` (needs a 1024×1024 source PNG).

Do not tag a release until the icons are in — the release workflow
would fail the same way.

## 1. What to set up (before the first signed release)

### Apple — Developer ID + notarisation (macOS)
1. Enrol in the **Apple Developer Program** (US$99/year at time of
   writing — check current pricing at developer.apple.com). A free
   Apple ID cannot sign for distribution.
2. In Xcode (or the Developer site → Certificates): create a
   **Developer ID Application** certificate. This is the identity
   that signs the `.app` / `.dmg` so Gatekeeper trusts it.
3. Export it as a `.p12` (Keychain Access → right-click the
   certificate → Export), with a strong password.
4. Create an **app-specific password** for your Apple ID
   (appleid.apple.com → Sign-In and Security → App-Specific
   Passwords) — this is what notarisation uses, not your Apple ID
   password.
5. Note your **Team ID** (Developer site → Membership).

### Windows — code signing
Two realistic routes; both need a certificate, and prices change,
so check current pricing before buying:

- **Standard (OV) code-signing certificate** from a public CA
  (e.g. DigiCert, Sectigo, SSL.com). Cheapest route. The `.pfx`
  signs the `.msi`/`.exe`. SmartScreen may still warn until the
  certificate builds reputation — that is normal for a new
  publisher and fades as more people install.
- **Azure Trusted Signing** (Microsoft's cloud signing service).
  No certificate file to guard — signing happens in Azure, billed
  per signature. Better if you do not want to store a `.pfx`, but
  it needs an Azure subscription, a Trusted Signing account, and
  the workflow would need the Azure credentials wired in (not done
  yet — the current workflow uses the `.pfx` route).

Either way, you end up with a `.pfx` file + password (OV route) or
an Azure setup (Trusted Signing route).

### Updater key
Already generated (see status table). No purchase needed. The
public key is committed; the private key stays outside the repo.

## 2. GitHub secrets to add

Repo → Settings → Secrets and variables → Actions → New repository
secret. Add only the ones for the platforms you are signing; the
rest stay unset and those builds stay unsigned.

| Secret | Value |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | The **contents** of `~/workspace/codebona-tauri-updater-private.key` (the whole file, including the `untrusted comment` lines). |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Only if the key has a password. Ours was generated without one — leave unset. |
| `APPLE_CERTIFICATE` | Base64 of the Developer ID `.p12`: `base64 -i cert.p12 \| pbcopy` (macOS) or `base64 -w0 cert.p12` (Linux). |
| `APPLE_CERTIFICATE_PASSWORD` | The `.p12` export password. |
| `APPLE_SIGNING_IDENTITY` | e.g. `Developer ID Application: Your Name (TEAMID)`. |
| `APPLE_ID` | Apple ID email for notarisation. |
| `APPLE_PASSWORD` | The app-specific password from step 1. |
| `APPLE_TEAM_ID` | Your Team ID. |
| `WINDOWS_CERTIFICATE` | Base64 of the `.pfx`: `certutil -encode` / `base64 -w0 cert.pfx`. |
| `WINDOWS_CERTIFICATE_PASSWORD` | The `.pfx` password. |

Never put any of these in the repo, in a PR description, or in chat.

## 3. Trigger a release

1. Merge PR #9 (productive phase) and PR #10 (desktop shell) into
   `main` first — the workflow builds whatever the tag points at,
   and a release should come from `main`, not a feature branch.
2. Bump the version in `src-tauri/tauri.conf.json` (and
   `package.json`) if the release is not 0.1.0 — the workflow
   **fails** if the tag does not match the config version.
3. Tag and push — from a machine with GitHub push access (this
   machine has none):
   ```sh
   git checkout main && git pull
   git tag v0.1.0
   git push origin v0.1.0
   ```
4. Watch Actions → "Release desktop app". Each OS builds in
   parallel; the first job creates the release, the others add
   their assets to it. The logs print a signing-status summary at
   the start of each job.
5. When green, check the release page: `.dmg`, `.msi`/`.exe`,
   `.deb`/`.rpm`/`.AppImage`, `SHA256SUMS.txt`, and (only if the
   updater key secret was set) `latest.json`.

## 4. Verify a signed build

**macOS**
```sh
codesign -dv --verbose=4 "/Applications/CodeBona AI.app"   # Authority should show Developer ID Application
spctl -a -vv "/Applications/CodeBona AI.app"                # should say "accepted"
xcrun stapler validate "/Applications/CodeBona AI.app"      # notarisation ticket
```

**Windows** — right-click the installer → Properties → Digital
Signatures (should list your publisher), or:
```powershell
Get-AuthenticodeSignature ".\CodeBona AI_0.1.0_x64-setup.exe"
```

**Linux / any OS** — verify the download against the checksums:
```sh
sha256sum -c SHA256SUMS.txt
```

**Updater** — install the previous release, then publish a new
one: the desktop app should show the "Update available" banner on
launch. If `latest.json` is missing from the release, the app
simply finds no update — that is expected until the updater key
secret is set.

## 5. What still blocks a signed release today

1. **The missing icons** (see the blocker above) — the release
   workflow fails on macOS/Windows/Linux without them.
2. **No Apple Developer enrolment / certificate** — nobody can
   sign or notarise macOS builds until this exists.
3. **No Windows certificate** (or Azure Trusted Signing account).
4. **No GitHub secrets added** — the workflow builds unsigned
   until they are.
5. **PR #9 and PR #10 are unmerged** — a release should be tagged
   from `main` after they land.
6. **Pushing a tag needs git credentials** — this machine cannot
   push to GitHub at all (direct `git push` fails for auth); tags
   and the icon fix must come from a machine with push access.
7. **Linux is the only platform tested here** — the macOS and
   Windows jobs in the workflow are written from the Tauri docs
   and have never run; the first signed release should be treated
   as a trial run (consider `releaseDraft: true` for the first
   one, by editing the workflow, so nothing goes public until
   the artefacts are checked).
