# JBook.MosaicBuilder.Themer

A modular WordPress plugin that enhances the **MosaicBuilder Editor UI**, starting with a Core Framework–inspired **Color Variable Generator** directly inside Mosaic's **Style variables** panel.

## Features

- **WordPress Admin Settings**:
  - Adds a **Settings** link to the plugin entry on **WP Admin → Plugins** opening the **JBook** settings screen to independently enable or disable **Themer** (Color Variable Generator) and **Breakpoint Icons** without losing saved settings.
- **Breakpoint Icons (Top Bar Quick-Switcher)**:
  - Displays individual breakpoint icon buttons directly to the left of MosaicBuilder's default Breakpoints button in the editor top bar.
  - Uses MosaicBuilder's own breakpoint icons, display order, active state highlight, and native hover tooltips showing each breakpoint's name.
  - Clicking any icon switches directly to that breakpoint (same action as MosaicBuilder's built-in breakpoint menu) and stays live-synced when breakpoints are added, edited, renamed, or deleted.
- **MosaicBuilder Editor Integration**:
  - Hooks into `mosaic_editor_enqueue_scripts` (priority `1010`) with zero edits to Mosaic core.
  - Injects a **Color Variable Generator** icon button directly to the right of the `+` button in the Variables section whenever the **Color** collection is active.
  - Opens a floating inline dialog box adjacent to the Style variables sidebar.
- **Existing Variables Inspector**:
  - Reads live existing Mosaic color variables and groups (`Background`, `Text`, etc.), highlights matches (`Update` / `Skip`), and allows one-click **+ Import** into the generator.
- **Core Framework Color System**:
  - Toggleable starter groups (`Brand`, `Surface & Text`, `Status`) with full add/rename/enable/disable/delete for groups and tokens.
  - Global CSS variable prefix and class prefix normalization.
  - Per-token visual color picker + Hex/RGB/HSL input, output format (`hsla`, `hex`, `rgb`), **Shades** (`-d-1..10`), **Tints** (`-l-1..10`), **Transparent stops** (`5, 10, 20, 30, 40, 50, 60, 70, 80, 90`), **Dark Mode override** (auto-generating dark shades/tints/alphas), and **Utility classes** (`.bg-*`, `.text-*`, `.border-*`, with optional variant utilities).
  - Dark mode CSS output strategies: `.cf-theme-dark`, `@media (prefers-color-scheme: dark)` (`:root:not(.cf-theme-light)`), or **Both**.
- **Live Interactive Swatch Preview**:
  - Light / Dark surface preview toggle, checkerboard alpha swatches, WCAG 2.1 contrast ratios (`AA` / `AAA` indicators), and click-to-copy values.
- **Dedicated Colors Generated CSS Card**:
  - Live-updating stylesheet with **Full CSS / Vars Only** and **Readable / Minified** toggles, variable/rule/byte metadata, **Copy CSS**, and **Download `.css`** (`core-colors.css` / `core-colors.min.css`).
- **Live MosaicBuilder Sync & Opt-in Frontend CSS**:
  - Clicking **Generate Variables** automatically creates/updates Mosaic `CollectionGroup`s, `CollectionVariable`s (updating matching custom properties in place by default), and optionally a Mosaic `Dark` collection mode.
  - Persists configuration via WordPress REST API (`/wp-json/jbook-mosaicbuilder-themer/v1/color-config`) with an opt-in toggle (off by default) to enqueue the generated dark-mode/utility CSS on the frontend.

## Installation in WordPress

Copy or symlink this folder into your WordPress plugins directory (excluding `node_modules` if packaging a zip):

```bash
ln -s /path/to/jbook-mosaicbuilder-themer /path/to/wp-content/plugins/jbook-mosaicbuilder-themer
```

Activate **JBook.MosaicBuilder.Themer** in **WP Admin → Plugins** (requires **Mosaic Pro** to be active).

## Development & Verification

```bash
npm install
npm run verify   # Runs TypeScript typecheck, Vitest unit tests, and Vite production build
npm run dev      # Opens a standalone dev harness mocking Mosaic's Style variables sidebar
```
