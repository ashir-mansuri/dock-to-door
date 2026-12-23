# Vendored anti-slop Oxlint plugin

- **Source:** the `install-anti-slop` skill bundle (`assets/anti-slop`), MIT licence, © 2026 Dillon Mulroy (see `LICENSE` here).
- **Upstream repository and commit:** unknown. The bundle carries no repository URL or commit id.
- **Pristine snapshot:** 38 files copied verbatim on 2026-12-23 with the skill's `scripts/install.mjs`. SHA-256 of the sorted per-file `sha256sum` list of the bundle: `24f771967ed0c6595fcac4adb93086b4996ccb06a570146f059e720bbf807acf`, the same copy as in brass-to-balance-sheet.
- **Installed path:** `tools/oxlint/anti-slop/`. The opt-in `effect/` plugin is copied but not registered, because this project does not use Effect.
- **Configuration:** `oxlint.config.ts` extends `@cloudflare/oxlint-config`, which already has the other rules as `quality/...`, and registers this plugin for the six the preset lacks.
- **Nested vendor code:** `vendor/eslint-stylistic/` keeps its own `LICENSE` and `UPSTREAM.md`.
- **Local deviations:** `LICENSE` added beside the plugin. No rule files were changed.
- **Dependencies:** `oxlint` and `@oxlint/plugins` are pinned to the same exact version (1.99.0). Upgrade them together.
