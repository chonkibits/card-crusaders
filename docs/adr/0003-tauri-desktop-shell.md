# 0003 — Ship the game as a desktop app via a Tauri shell, keeping the web build

Date: 2026-06-16
Status: accepted

## Context

The game is a self-contained, client-side web app (Vite + TypeScript, no
backend, localStorage for run stats). We wanted to also run it as a desktop
application on Windows — launched like a normal program, in its own window —
**without abandoning the web version**. The web build had to stay the single
source of truth so `npm run dev` / a hosted `dist/` keep working unchanged.

Because the app is pure static client-side code, any webview wrapper can load
it as-is. The candidates:

- **Tauri** — bundles the OS's native webview (WebView2 on Windows), not its
  own browser. Tiny output (single-digit MB), fast, produces a real installer.
  Cost: the desktop *build* needs a Rust toolchain + the MSVC C++ Build Tools
  installed once on the dev machine.
- **Electron** — bundles its own Chromium. Zero extra toolchain (just npm), but
  ~100MB+ per app and heavier at runtime.
- **PWA install** — add a manifest + service worker, "install" from the browser.
  Lightest touch, but it is still the browser engine in a window and is awkward
  to launch fully offline as a native program.

## Decision

Wrap the existing web build with a **Tauri v2 shell** living in `src-tauri/`,
as a sibling to the untouched web app. The shell consumes the same Vite
pipeline rather than forking it:

- `beforeDevCommand: npm run dev`, `devUrl: http://localhost:5173` — `tauri dev`
  opens the game in a native window with full Vite hot-reload.
- `beforeBuildCommand: npm run build`, `frontendDist: ../dist` — `tauri build`
  bundles the normal production build into a native installer/exe.

Vite is pinned to a fixed port (`strictPort`) so the dev window can't load a
blank page if 5173 drifts. The web app's own code is unchanged; the desktop
target is purely additive.

## Consequences

- Two ways to run one codebase: `npm run dev` (browser, as before) and
  `npm run tauri dev` / `npm run tauri build` (desktop). The web architecture is
  preserved exactly — `base: "./"` already made the bundle host-agnostic, which
  Tauri's asset protocol relies on too.
- The desktop **build** now requires Rust + MSVC C++ Build Tools on the machine
  (a multi-GB one-time install). WebView2 ships with Windows 11, so end users
  need nothing extra. This toolchain cost is the price paid for Tauri's tiny
  output vs Electron's zero-setup-but-fat tradeoff.
- `src-tauri/target/` is large and gitignored; the Rust crate is otherwise small
  (default scaffold — it just opens the window).
- Distribution (signed installers, auto-update, other OSes) is not set up yet;
  the current bar is "runs on one Windows machine." Cross-platform builds are
  a later, additive step since the shell is config, not code.
