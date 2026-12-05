# CodeBona AI — release notes template
#
# Copy this into the GitHub Release body (the release workflow does
# it automatically from this file when a tag is pushed). Fill in the
# version, the date, and the "What's changed" list from the merged
# PRs since the last tag. Keep the checksum line — the workflow
# uploads SHA256SUMS.txt as a release asset.

## CodeBona AI v0.1.0 — YYYY-MM-DD

### What's changed
- …

### Downloads
- **macOS:** `CodeBona AI_0.1.0_aarch64.dmg` (Apple silicon) / `CodeBona AI_0.1.0_x64.dmg` (Intel)
- **Windows:** `CodeBona AI_0.1.0_x64-setup.exe` (NSIS) / `CodeBona AI_0.1.0_x64_en-US.msi` (WiX)
- **Linux:** `CodeBona AI_0.1.0_amd64.deb` / `CodeBona AI-0.1.0-1.x86_64.rpm` / `CodeBona AI_0.1.0_amd64.AppImage`

Verify a download against `SHA256SUMS.txt`:
```sh
sha256sum -c SHA256SUMS.txt
```

### Signing status
- macOS: signed with Developer ID + notarised (or: **unsigned** — Gatekeeper will warn; see desktop/DISTRIBUTION.md)
- Windows: signed (or: **unsigned** — SmartScreen will warn; see desktop/DISTRIBUTION.md)
- Linux: unsigned, as usual — verify the SHA256 checksum above.

### Known issues
- …
