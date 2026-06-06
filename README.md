# MD File Browser

Chrome extension to browse and view local Markdown files from a folder on your Mac.

## Features

- Pick a folder, browse all `.md` files in a sidebar tree (nested folders supported).
- GitHub-flavored Markdown rendering (tables, task lists, fenced code).
- Syntax-highlighted code blocks.
- Rendered HTML sanitized with DOMPurify.
- Fully offline — no network calls, libraries vendored in `lib/`.

## Install (unpacked)

1. Open `chrome://extensions` in Chrome, Edge, or Brave.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select this folder.
4. Click the extension's toolbar icon to open the viewer in a new tab.

## Usage

1. Click **Browse Files** and pick a folder.
2. Click any file in the sidebar to read it. Use **Change** to pick another folder.

## Notes

- Folder access uses a `webkitdirectory` file input (the native folder picker). Read-only.
- No editing, search, or themes.

## Structure

| File | Purpose |
|------|---------|
| `manifest.json` | MV3 manifest |
| `background.js` | Opens `viewer.html` on toolbar click |
| `viewer.html` / `viewer.css` | Full-page UI (sidebar + reader) |
| `viewer.js` | Folder walk, tree, render pipeline |
| `lib/` | Vendored marked, highlight.js, DOMPurify |
