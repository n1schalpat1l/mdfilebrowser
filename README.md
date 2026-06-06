# MD File Browser

Chrome extension to browse and view local Markdown files from a folder on your Mac.

## Features

- Pick a folder, browse all `.md` files in a sidebar tree (nested folders supported).
- Filter files with the sidebar search box.
- GitHub-flavored Markdown rendering (tables, task lists, fenced code) + syntax-highlighted code.
- Clickable table of contents (h1-h3) for the open file.
- Light / dark mode (follows system, toggle persisted).
- **Edit mode**: split view (preview above, source below), live preview, **save back to the file**, reload from disk.
- Rendered HTML sanitized with DOMPurify.
- Fully offline — no network calls, libraries vendored in `lib/`.

## Install (unpacked)

1. Open `chrome://extensions` in Chrome, Edge, or Brave.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select this folder.
4. Click the extension's toolbar icon to open the viewer in a new tab.

## Usage

1. Click **Browse Files** and pick a folder. Chrome will ask to allow access (read + edit).
2. Click any file in the sidebar to read it. Use the search box to filter, **Change** to pick another folder.
3. Click **Edit** to open the source pane. Type to see live preview. **Save** (or Cmd+S) writes to the file; **Reload** re-reads it from disk.

## Notes

- Folder access uses the File System Access API (`showDirectoryPicker`) with read-write, so edits save to the original files. Chromium browsers only (Chrome, Edge, Brave).

## Structure

| File | Purpose |
|------|---------|
| `manifest.json` | MV3 manifest |
| `background.js` | Opens `viewer.html` on toolbar click |
| `viewer.html` / `viewer.css` | Full-page UI (sidebar + reader) |
| `viewer.js` | Folder walk, tree, render pipeline |
| `lib/` | Vendored marked, highlight.js, DOMPurify |

## License

MIT — see [LICENSE](LICENSE). Vendored libraries in `lib/` retain their own
licenses (marked: MIT, highlight.js: BSD-3-Clause, DOMPurify: Apache-2.0 / MPL-2.0).
