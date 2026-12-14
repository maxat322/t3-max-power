<div align="center">

# ⚡ t3-max-power

**An unofficial power-user fork based on the MIT-licensed T3 Code source code**

**English** · [Русский](./README.ru.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Unofficial Fork](https://img.shields.io/badge/Status-Unofficial%20Community%20Fork-orange.svg)](#trademark--attribution)

<br />

<img src="./docs/screenshots/hero-galaxy-backdrop.png" width="100%" alt="t3-max-power empty draft thread with interactive Galaxy ASCII backdrop in dark mode" />

</div>

> [!IMPORTANT]
> **Unofficial Fork Notice:** `t3-max-power` is an independent, unofficial community fork derived from the MIT-licensed source code of [pingdotgg/t3code](https://github.com/pingdotgg/t3code). It is **not affiliated with, endorsed by, or maintained by T3 Tools, Inc.** See [TRADEMARK.md](./TRADEMARK.md) for trademark details.

---

## ✨ What's New in `t3-max-power`

`t3-max-power` keeps the full multi-agent, multi-surface architecture of the upstream codebase (Claude Code, Codex, OpenCode, Grok Build, Antigravity, Kiro, Pi, Muse Code, fx, and ACP agents across web, desktop, and mobile) and adds a dedicated **MAX-POWER** suite of workflow, UI, notification, and automation upgrades:

| Feature                                      | Description                                                                                                                                                                                                                                                   |
| :------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 🎨 **18 Interactive ASCII Backdrops**        | Procedural, mouse-reactive ASCII scenes rendered at up to 24 FPS behind empty draft threads, with dark & light theme palettes, random rotation, corner quick-switcher pill, and a standalone web demo (`apps/web/ascii-demo`).                                |
| ⚡ **Thread Header Quick Actions**           | One-click **Snooze** (with preset menu) / **Wake**, **Settle** / **Un-settle**, **Archive**, and **Delete** buttons directly beside the thread title.                                                                                                         |
| 🧩 **Custom Thread Actions Card**            | Drag-and-drop reorderable card in the right-hand thread details panel featuring a split button for instant agent commit workflows (**Commit & Organize**, **Commit & Archive**, **Commit & Delete**) with a configurable default action.                      |
| 🔍 **One-Click PR Review Handoff**           | Direct **Review** button in the Pull Request header that opens or attaches to a thread and automatically dispatches a full review prompt to the agent.                                                                                                        |
| 🔴 **PR & Issue Sidebar Badges**             | Periodic background polling (configurable from **1m** to **30m**, or **Off**) displaying live unread notification dots and new item counts on the Pull Requests and Issues sidebar links.                                                                     |
| 🔔 **Notification Duration & Rich Previews** | Control how long desktop notifications stay visible (**System default**, **5s**, **10s**, **15s**, **30s**, or **Until dismissed**, keeping Windows notifications clickable until closed) plus markdown-cleaned response previews right inside notifications. |
| 🧹 **Auto-Cleanup for Old Settled Threads**  | Automatically archive and/or permanently delete old settled threads after `N` days (1–3650 days), per environment or per project, with server-side RPC scheduling, client-side fallback for upstream servers, and a one-click **Run now** trigger.            |
| 🎛️ **Dedicated `MAX-POWER` Settings Panel**  | Centralized settings page (`Settings → MAX-POWER` / `/settings/max-power`) with full settings search integration and translations across all 11 supported locales.                                                                                            |

---

## 📸 Screenshots

### Interactive ASCII Backdrops (18 Scenes · Dark & Light)

Empty draft threads come alive with mouse-interactive procedural ASCII art. Pick a favorite scene, rotate randomly on every new draft, or switch/hide on the fly from the bottom-left corner pill.

<p align="center">
  <img src="./docs/screenshots/ascii-backdrop-aquarium.png" width="100%" alt="Aquarium interactive ASCII backdrop in light theme with corner switcher" />
</p>

<details>
<summary><strong>View all 18 included ASCII scenes</strong></summary>

`Galaxy` · `Aquarium` · `Cats` · `Cherry blossoms` · `Turtles` · `Northern lights` · `Bees` · `Meteors` · `Bats` · `Digital rain` · `Fireflies` · `Cranes` · `Koi carp` · `Butterflies` · `Jellyfish` · `Dragonflies` · `Frogs` · `Crabs`

</details>

---

### Thread Header Quick Actions & Custom Commit Workflow Card

Triage active threads directly from the header (**Snooze**, **Settle**, **Archive**, **Delete**) and trigger one-click commit prompts (**Commit & Organize**, **Commit & Archive**, **Commit & Delete**) from the reorderable right-hand actions card.

<p align="center">
  <img src="./docs/screenshots/thread-quick-actions.png" width="100%" alt="Active thread with header quick actions and Custom Thread Actions Card commit presets dropdown" />
</p>

---

### `MAX-POWER` Settings Panel

Every `t3-max-power` addition can be toggled, scoped (global, per-environment, or per-project), and reset from `Settings → MAX-POWER`.

<p align="center">
  <img src="./docs/screenshots/max-power-settings.png" width="100%" alt="MAX-POWER Settings panel showing Interface, Draft backdrop, and Notifications sections" />
</p>

<p align="center">
  <img src="./docs/screenshots/max-power-cleanup-notifications.png" width="100%" alt="MAX-POWER Settings panel showing Notification duration, PR & issue polling interval, and Old settled threads auto-cleanup" />
</p>

---

## 🚀 Getting Started (Build from Source)

### Prerequisites

- **Node.js** `26.14.0+` (see `engines` in [package.json](./package.json))
- **pnpm** `12.26.0+`
- At least one supported coding agent CLI installed and signed in (e.g., Claude Code, Codex CLI, OpenCode, Antigravity, etc.)

### Install & Run in Development

```bash
git clone https://github.com/maxat322/t3-max-power.git
cd t3-max-power
pnpm install
```

Start the local server and web client together:

```bash
pnpm run dev
```

Or run against an isolated local data directory (recommended so development state stays separate from your main install):

```bash
node scripts/dev-runner.ts dev --home-dir ./.t3
```

### Build Production Bundles

```bash
# Build all apps
pnpm run build

# Build desktop app bundle
pnpm run build:desktop
```

### Standalone ASCII Backdrops Demo

You can preview and tweak all 18 ASCII scenes independently inside [`apps/web/ascii-demo`](./apps/web/ascii-demo):

```bash
cd apps/web/ascii-demo
npx vite
```

---

## 🌍 Localization

All `t3-max-power` settings, tooltips, actions, and labels are localized across all 11 supported languages:
`en` · `ru` · `de` · `es` · `fr` · `ja` · `ko` · `pl` · `pt-BR` · `sv` · `zh`.

---

## 📄 License & Attribution

### License

The source code in this repository is licensed under the [MIT License](./LICENSE).

### Trademark & Attribution

- This project is an **unofficial fork** based on the MIT-licensed source code of [pingdotgg/t3code](https://github.com/pingdotgg/t3code) (base snapshot `64fe9a63cd`).
- `t3-max-power` is **not affiliated with, sponsored by, endorsed by, or maintained by T3 Tools, Inc.**
- The MIT License applies strictly to the source code and does not grant rights to T3 Tools, Inc.'s trademarks, logos, or brand assets. Please review [TRADEMARK.md](./TRADEMARK.md) before redistributing builds.
