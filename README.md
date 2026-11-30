# JBook.MosaicBuilder.Themer — User Manual

**JBook.MosaicBuilder.Themer** is a WordPress plugin that enhances the **MosaicBuilder Editor** with two productivity tools:

- **Breakpoint Icons** — One-click responsive breakpoint buttons right in the editor's top bar.
- **Color Variable Generator** — A visual color system builder inside MosaicBuilder's **Style variables** panel for creating organized color palettes, shades, tints, transparency stops, and Dark Mode variants.

---

## Requirements

- WordPress **6.5** or higher
- PHP **8.0** or higher
- **Mosaic Pro** (MosaicBuilder) installed and active

---

## Installation

1. Download the plugin `.zip` file.
2. In your WordPress dashboard, go to **Plugins → Add New Plugin → Upload Plugin**.
3. Choose the `.zip` file and click **Install Now**.
4. Once installed, click **Activate Plugin**.

---

## Enabling or Disabling Features

You can turn each feature on or off independently at any time:

1. Go to **WP Admin → Plugins**.
2. Find **JBook.MosaicBuilder.Themer** and click **Settings**.
3. On the **JBook** settings screen, toggle either feature:
   - **Themer** — Enables or disables the Color Variable Generator and its optional frontend styles. Turning this off hides the feature **without** deleting your saved color setup.
   - **Breakpoint Icons** — Enables or disables the quick-switch breakpoint buttons in the editor top bar.
4. Click **Save Changes**.

---

## Using Breakpoint Icons

When enabled, **Breakpoint Icons** places individual buttons for each of your breakpoints directly to the left of MosaicBuilder's default **Breakpoints** button in the editor top bar.

- **Switch with one click**: Click any device icon to jump straight to that breakpoint.
- **See breakpoint names**: Hover over any icon to view its name in a tooltip.
- **Track your active view**: The currently selected breakpoint is highlighted automatically.
- **Always up to date**: Whenever you add, rename, edit, or delete breakpoints in MosaicBuilder, the top bar icons update automatically to match.

---

## Using the Color Variable Generator

### 1. Opening the Generator

1. Open any page or template in the **MosaicBuilder Editor**.
2. Open the **Style variables** sidebar and select the **Color** collection.
3. Click the **Color Variable Generator** palette icon next to the **`+`** button in the Variables section.

> **Tip:** You can drag the left, right, bottom, or corner edges of the Color Variable Generator window to resize it (your preferred size is remembered automatically). Double-click any resize edge to reset to the default size. Press `Esc` or click outside the window to close it.

---

### 2. Organizing Color Groups and Colors

The generator includes three ready-to-use starter groups—**Brand**, **Surface & Text**, and **Status**—which you can customize or replace:

- **Turn groups or colors on/off**: Use the checkbox next to any group or color to include or exclude it without deleting it.
- **Add a new group**: Enter a name in the **New group name...** box at the bottom of the left sidebar and click **Add**.
- **Rename a group**: Double-click a group's name or click the **✎** (pencil) button next to it.
- **Add a color**: Click the **`+`** button on any group row.
- **Delete a group or color**: Click the **`×`** button next to it.
- **Restore deleted colors**: Click **Restore** in the confirmation banner right after deleting, click **↺ Restore Deleted** at the bottom of the left sidebar, or switch to the **Deleted Colors** tab to restore individual colors (or **Restore All**) with their full shades, tints, opacity stops, and Dark Mode settings. Deleted colors are saved with your configuration so you can recover them even after applying or reloading.
- **Start fresh**: Click **Reset** in the top-right header to restore the default starter groups and settings.

---

### 3. Configuring a Color

Click any color in the left sidebar to edit its settings:

- **Token Name**: The base name for your color (for example, `primary` or `bg-surface`).
- **Output Format**: Choose how color values are formatted—**HSLA**, **HEX**, or **RGB**.
- **Base Light Color**: Use the visual color picker or type a Hex, RGB, or HSL color value.
- **Shades (Darker)**: Turn on to automatically generate between **1 and 10** darker steps (`-d-1` through `-d-10`).
- **Tints (Lighter)**: Turn on to automatically generate between **1 and 10** lighter steps (`-l-1` through `-l-10`).
- **Transparent Variants**: Turn on and click any opacity stops (`5%` through `90%`) to create semi-transparent versions of your color.
- **Dark Mode Override**: Turn on and pick a Dark Mode base color. Matching dark shades, tints, and transparent stops are generated automatically.
- **Utility Classes**: Choose whether to generate background, text, and border helper classes for this color, and optionally include helper classes for its shades, tints, and transparent variants.

---

### 4. Global Options

Across the top of the **Color Generator** tab, you can configure site-wide preferences:

- **Var Prefix**: Optional prefix added to all generated variable names (for example, `site`).
- **Class Prefix**: Optional prefix added to generated helper and theme class names (for example, `site`).
- **Dark Mode CSS**: Choose how optional Dark Mode CSS overrides are generated when **Enqueue CSS on Frontend** is enabled:
  - **Mosaic Modes only (no extra CSS)** *(Default)* — Relies on MosaicBuilder's built-in Color Collection Modes (Style panel Modes, custom `(prefers-color-scheme: dark)` Breakpoints, or Interactions) without emitting extra `:root` dark-mode CSS rules.
  - **System (`@media prefers-color-scheme`)** — Automatically switches `:root` variables when the visitor's OS/browser prefers dark mode.
  - **Attribute (`[data-theme="dark"]`)** — Activates dark variables on elements with `data-theme="dark"` (compatible with Mosaic's HTML Attributes panel or custom JS toggles).
  - **Attribute + System (`[data-theme="dark"]` + `@media`)** — Follows OS dark mode automatically while allowing explicit `data-theme="dark"` or `data-theme="light"` overrides.
  - **Class (`.theme-dark`)** — Activates dark variables on elements with `.theme-dark` (or `.<prefix>-theme-dark` when a Class Prefix is set).
  - **Class + System (`.theme-dark` + `@media`)** — Follows OS dark mode automatically while allowing explicit `.theme-dark` or `.theme-light` class overrides.
- **Existing Match**: Decide what happens if a generated variable already exists in MosaicBuilder:
  - **Update existing** — Updates matching variables in place with your new values.
  - **Skip existing** — Keeps your existing MosaicBuilder variables unchanged.
- **Sync Mosaic Dark Mode**: Automatically creates or updates a **Dark** mode inside MosaicBuilder's Color collection for colors with Dark Mode overrides.
- **Enqueue CSS on Frontend**: Off by default. Enable this if you want the plugin to automatically load your generated Dark Mode and helper-class styles on your live WordPress site.

---

### 5. Previewing Swatches & Checking Contrast

The **Live Swatch Preview** panel on the right updates in real time as you adjust your colors:

- Switch between **Selected** (current color only) and **All** (your entire palette).
- Toggle between **Light** and **Dark** preview backgrounds to check how your colors look in both modes.
- Review **WCAG contrast ratings** (`AA`, `AA+`, `AAA`, or `Fail`) displayed on solid swatches to verify text legibility.
- Transparent stops are displayed over a checkerboard pattern so you can see their opacity clearly.
- **Click any swatch** to copy its color value to your clipboard.

---

### 6. Working with Existing MosaicBuilder Colors

Switch to the **Existing Colors** tab at the top of the dialog to inspect all color variables currently in MosaicBuilder's Color collection:

- See all existing variables organized by their MosaicBuilder group, along with active collection modes.
- Variables that match names in your generator are badged with **Update** or **Skip** based on your **Existing Match** setting.
- Click **+ Import** on any existing color to bring it into the Color Generator so you can build shades, tints, transparent stops, or Dark Mode overrides for it.
- Click **Refresh** at any time to re-read your latest MosaicBuilder variables.

---

### 7. Applying Your Colors to MosaicBuilder

When you are ready to sync your palette:

1. Check the summary at the bottom of the dialog to see how many groups and variables will be created, updated, skipped, or removed.
2. Click **Apply Now**.

Your color groups and variables are created or updated directly inside MosaicBuilder's **Style variables → Color** collection, and your generator configuration is saved automatically.

#### Handling Deleted Colors or Groups

If you deleted any colors or groups from the generator before clicking **Apply Now**, a confirmation prompt will appear so nothing is removed unexpectedly:

- **Retain existing color variables** *(Default)* — Removes the item from the Color Generator only, leaving existing MosaicBuilder variables untouched.
- **Auto-delete existing color variables** — Also removes the matching color variables and groups from MosaicBuilder when applying.
- **Restore Deleted** — Click **↺ Restore Deleted** in the confirmation dialog to jump to the **Deleted Colors** tab and recover deleted colors before applying.
