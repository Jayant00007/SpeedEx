# SpeedEx — YouTube Speed Controller (0.25× – 10×)

**SpeedEx** is a lightweight Manifest V3 Chrome extension that lets you control YouTube playback speed from **0.25× up to 10×**—both on `youtube.com` and in **embedded YouTube players** on external websites (such as course portals and LMS platforms).

---

## Features

- **Wide Speed Range (`0.25×` – `10×`)**: Go beyond YouTube's built-in `2×` limit using a smooth slider, fine-tune buttons (`±0.1×`, `±0.25×`), or one-click presets (`1×`, `1.25×`, `1.5×`, `2×`, `3×`, `5×`, `8×`, `10×`).
- **Hover-Only On-Player Control**: A compact floating speed pill (`−` / `speed` / `+` + preset menu) appears in the corner of the video player only when you hover over the video, keeping the player clean while watching.
- **Embedded Video Support**: Works on `youtube.com`, `youtube-nocookie.com`, and embedded YouTube iframes on external sites.
- **Completion Time Predictor (Popup Only)**: Click the SpeedEx toolbar icon to see how much time is left to finish the current video at your selected speed, total adjusted length, time saved, and side-by-side comparisons for **`2×`**, **`3×`**, and **`5×`**.
- **Remember Speed Across Videos**: Automatically preserves your chosen playback speed when navigating between videos or playlists.
- **Keyboard Shortcuts**:
  - `[` — Decrease speed by `0.25×`
  - `]` — Increase speed by `0.25×`
  - `\` — Toggle between `1×` and your last custom speed
- **Light & Dark Mode**: Automatically adapts to your browser/system theme.

---

## Installation (Load Unpacked in Chrome)

1. **Download or clone this repository**:
   ```bash
   git clone https://github.com/Jayant00007/SpeedEx.git
   ```
   *(Or click **Code → Download ZIP** on GitHub and extract the folder.)*

2. **Open Chrome Extensions**:
   Go to `chrome://extensions` in your Chrome address bar.

3. **Enable Developer Mode**:
   Toggle **Developer mode** ON in the top-right corner.

4. **Load the Extension**:
   Click **Load unpacked** and select the `SpeedEx` folder you cloned/extracted.

5. **Pin for Easy Access (Optional)**:
   Click the puzzle-piece icon in Chrome's toolbar and pin **SpeedEx** so you can open the speed slider and **Time to finish** predictor with one click.

---

## Usage

- **On any YouTube video (or embedded YouTube player)**:
  - Hover over the video to reveal the floating speed control (`−` / `1×` / `+`).
  - Click the speed badge to open quick presets (`1×` – `10×`), or double-click it to reset to `1×`.
  - Use `[`, `]`, and `\` for fast keyboard control (ignored while typing in search/comment boxes).
- **From the Extension Icon**:
  - Click the **SpeedEx** icon in the Chrome toolbar to use the `0.25×–10×` slider, view the live **Time to finish** predictor (with `2×`, `3×`, and `5×` comparisons), and toggle preferences.

---

## Project Structure

```text
SpeedEx/
├── manifest.json          # Chrome Extension Manifest V3 configuration
├── content/
│   ├── content.js         # Video speed controller, Shadow DOM player pill, shortcuts
│   └── content.css        # Hover visibility and positioning styles
├── popup/
│   ├── popup.html         # Extension popup markup
│   ├── popup.css          # Light/dark theme and range slider styles
│   └── popup.js           # Speed controls, settings sync, and time predictor
└── icons/
    ├── icon-16.png
    ├── icon-48.png
    └── icon-128.png
```
