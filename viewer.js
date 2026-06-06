"use strict";

const MD_EXT = /\.(md|markdown|mdown|mkd)$/i;

const els = {
  start: document.getElementById("start"),
  startError: document.getElementById("start-error"),
  browseBtn: document.getElementById("browse-btn"),
  app: document.getElementById("app"),
  folderName: document.getElementById("folder-name"),
  changeFolder: document.getElementById("change-folder"),
  tree: document.getElementById("file-tree"),
  search: document.getElementById("file-search"),
  content: document.getElementById("reader-content"),
  reader: document.querySelector(".reader"),
  tocList: document.getElementById("toc-list"),
  editToggle: document.getElementById("edit-toggle"),
  reloadBtn: document.getElementById("reload-btn"),
  saveBtn: document.getElementById("save-btn"),
  saveStatus: document.getElementById("save-status"),
  editorPane: document.getElementById("editor-pane"),
  editor: document.getElementById("editor"),
  gutter: document.getElementById("gutter"),
  editorFilename: document.getElementById("editor-filename"),
  resizer: document.getElementById("resizer"),
  stack: document.querySelector(".stack"),
};

let activeFileEl = null;
let currentFile = null; // { name, handle }
let editing = false;
let dirty = false;

marked.setOptions({ gfm: true, breaks: false });

/* ----- Theme ----- */
const THEME_KEY = "mdfb-theme";
const hljsLight = document.getElementById("hljs-light");
const hljsDark = document.getElementById("hljs-dark");

function applyTheme(theme) {
  const dark = theme === "dark";
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  hljsLight.disabled = dark;
  hljsDark.disabled = !dark;
  const label = dark ? "☀️" : "🌙"; // sun / moon
  const startLabel = dark ? "Light mode" : "Dark mode";
  const tt = document.getElementById("theme-toggle");
  const tts = document.getElementById("theme-toggle-start");
  if (tt) tt.textContent = label;
  if (tts) tts.textContent = startLabel;
}

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
}

(function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(saved || (prefersDark ? "dark" : "light"));
  document.getElementById("theme-toggle").addEventListener("click", toggleTheme);
  document.getElementById("theme-toggle-start").addEventListener("click", toggleTheme);
})();

els.browseBtn.addEventListener("click", pickFolder);
els.changeFolder.addEventListener("click", pickFolder);
els.search.addEventListener("input", () => filterTree(els.search.value.trim().toLowerCase()));

async function pickFolder() {
  if (!window.showDirectoryPicker) {
    showStartError("This browser does not support direct folder access. Use Chrome, Edge, or Brave.");
    return;
  }
  let dirHandle;
  try {
    dirHandle = await window.showDirectoryPicker({ mode: "readwrite" });
  } catch (err) {
    if (err && err.name === "AbortError") return; // user cancelled
    console.error("[MDFB] picker failed", err);
    showStartError("Could not open folder: " + err.message);
    return;
  }
  try {
    const tree = await walkDir(dirHandle);
    renderTree(tree, dirHandle.name);
  } catch (err) {
    console.error("[MDFB] failed to read folder", err);
    showStartError("Could not read folder: " + err.message);
  }
}

// Recursively collect dirs + .md files, storing file handles for read/write.
async function walkDir(dirHandle) {
  const dirs = [];
  const files = [];
  for await (const entry of dirHandle.values()) {
    if (entry.kind === "directory") {
      const sub = await walkDir(entry);
      if (sub.children.length > 0) dirs.push(sub);
    } else if (entry.kind === "file" && MD_EXT.test(entry.name)) {
      files.push({ kind: "file", name: entry.name, handle: entry });
    }
  }
  const byName = (a, b) => a.name.localeCompare(b.name);
  dirs.sort(byName);
  files.sort(byName);
  return { kind: "dir", name: dirHandle.name, children: [...dirs, ...files] };
}

function renderTree(root, folderName) {
  els.folderName.textContent = folderName;
  els.folderName.title = folderName;
  els.tree.innerHTML = "";
  els.search.value = "";
  els.content.innerHTML = '<p class="placeholder">Select a file from the left to read it.</p>';
  els.tocList.innerHTML = "";
  tocEntries = [];
  activeFileEl = null;
  currentFile = null;
  els.editor.value = "";
  setDirty(false);
  setEditing(false);
  els.editToggle.disabled = true;
  els.reloadBtn.disabled = true;

  if (root.children.length === 0) {
    const li = document.createElement("li");
    li.className = "tree-empty";
    li.textContent = "No markdown files found in this folder.";
    els.tree.appendChild(li);
  } else {
    for (const child of root.children) {
      els.tree.appendChild(buildNode(child));
    }
  }

  els.start.hidden = true;
  els.app.hidden = false;
}

function buildNode(node) {
  const li = document.createElement("li");

  if (node.kind === "dir") {
    li.className = "tree-dir";
    const label = document.createElement("span");
    label.className = "tree-label";
    label.textContent = "\u{1F4C1} " + node.name;
    const children = document.createElement("ul");
    children.className = "tree-children";
    for (const child of node.children) children.appendChild(buildNode(child));
    label.addEventListener("click", () => children.classList.toggle("collapsed"));
    li.appendChild(label);
    li.appendChild(children);
  } else {
    li.className = "tree-file";
    li.textContent = node.name;
    li.title = node.name;
    li.addEventListener("click", () => openFile(node, li));
  }
  return li;
}

async function openFile(node, liEl) {
  if (activeFileEl) activeFileEl.classList.remove("active");
  liEl.classList.add("active");
  activeFileEl = liEl;
  currentFile = node;
  els.editToggle.disabled = false;
  els.reloadBtn.disabled = false;

  try {
    const text = await readFile(node.handle);
    els.editor.value = text;
    els.editorFilename.textContent = node.name;
    updateGutter();
    renderMarkdown(text);
    setDirty(false);
    els.reader.scrollTop = 0;
  } catch (err) {
    console.error("[MDFB] failed to read file", err);
    els.content.innerHTML = "";
    const p = document.createElement("p");
    p.className = "reader-error";
    p.textContent = "Could not read file: " + err.message;
    els.content.appendChild(p);
    els.tocList.innerHTML = "";
    tocEntries = [];
  }
}

async function readFile(handle) {
  const file = await handle.getFile();
  return file.text();
}

function renderMarkdown(text) {
  const cleanHtml = DOMPurify.sanitize(marked.parse(text));
  els.content.innerHTML = cleanHtml;
  els.content.querySelectorAll("pre code").forEach((block) => hljs.highlightElement(block));
  buildToc();
}

/* ----- Edit / Save / Reload ----- */
function setEditing(on) {
  editing = on;
  document.body.classList.toggle("editing", on);
  els.editorPane.hidden = !on;
  els.resizer.hidden = !on;
  els.saveBtn.hidden = !on;
  els.editToggle.textContent = on ? "Done" : "Edit";
  els.editToggle.classList.toggle("active", on);
  if (on) {
    updateGutter();
    els.editor.focus();
  } else {
    els.reader.style.flex = "";
    els.editorPane.style.flex = "";
  }
}

function updateGutter() {
  const lines = els.editor.value.split("\n").length;
  let out = "";
  for (let i = 1; i <= lines; i++) out += i + "\n";
  els.gutter.textContent = out;
  els.gutter.scrollTop = els.editor.scrollTop;
}

els.editor.addEventListener("scroll", () => { els.gutter.scrollTop = els.editor.scrollTop; });

function setDirty(on) {
  dirty = on;
  els.saveBtn.disabled = !on;
  els.saveStatus.textContent = on ? "Unsaved changes" : "";
}

els.editToggle.addEventListener("click", () => {
  if (!currentFile) return;
  setEditing(!editing);
});

let renderTimer = null;
els.editor.addEventListener("input", () => {
  setDirty(true);
  updateGutter();
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => renderMarkdown(els.editor.value), 200);
});

/* Drag the divider to resize preview vs editor height */
els.resizer.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  els.resizer.setPointerCapture(e.pointerId);
  const move = (ev) => {
    const rect = els.stack.getBoundingClientRect();
    let top = ev.clientY - rect.top;
    const min = 80;
    top = Math.max(min, Math.min(rect.height - min, top));
    els.reader.style.flex = "0 0 " + top + "px";
    els.editorPane.style.flex = "1 1 auto";
  };
  const up = (ev) => {
    els.resizer.releasePointerCapture(e.pointerId);
    els.resizer.removeEventListener("pointermove", move);
    els.resizer.removeEventListener("pointerup", up);
  };
  els.resizer.addEventListener("pointermove", move);
  els.resizer.addEventListener("pointerup", up);
});

els.editor.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "s") {
    e.preventDefault();
    saveFile();
  }
});

els.saveBtn.addEventListener("click", saveFile);

async function saveFile() {
  if (!currentFile || !dirty) return;
  els.saveStatus.textContent = "Saving…";
  try {
    const handle = currentFile.handle;
    if (handle.queryPermission) {
      let perm = await handle.queryPermission({ mode: "readwrite" });
      if (perm !== "granted") perm = await handle.requestPermission({ mode: "readwrite" });
      if (perm !== "granted") throw new Error("write permission denied");
    }
    const writable = await handle.createWritable();
    await writable.write(els.editor.value);
    await writable.close();
    setDirty(false);
    els.saveStatus.textContent = "Saved";
    setTimeout(() => { if (!dirty) els.saveStatus.textContent = ""; }, 1500);
  } catch (err) {
    console.error("[MDFB] save failed", err);
    els.saveStatus.textContent = "Save failed: " + err.message;
  }
}

els.reloadBtn.addEventListener("click", reloadFile);

async function reloadFile() {
  if (!currentFile) return;
  try {
    const text = await readFile(currentFile.handle);
    els.editor.value = text;
    updateGutter();
    renderMarkdown(text);
    setDirty(false);
    els.saveStatus.textContent = "Reloaded";
    setTimeout(() => { if (!dirty) els.saveStatus.textContent = ""; }, 1500);
  } catch (err) {
    console.error("[MDFB] reload failed", err);
    els.saveStatus.textContent = "Reload failed: " + err.message;
  }
}

/* ----- Table of contents ----- */
let tocEntries = [];

function slugify(text) {
  return text.toLowerCase().trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");
}

function buildToc() {
  els.tocList.innerHTML = "";
  tocEntries = [];
  const heads = [...els.content.querySelectorAll("h1, h2, h3")];

  if (heads.length === 0) {
    const li = document.createElement("li");
    li.className = "toc-empty";
    li.textContent = "No headings";
    els.tocList.appendChild(li);
    return;
  }

  const used = new Set();
  heads.forEach((h, i) => {
    let id = h.id || slugify(h.textContent) || "section-" + i;
    let base = id, n = 1;
    while (used.has(id)) id = base + "-" + n++;
    used.add(id);
    h.id = id;

    const lvl = Number(h.tagName[1]);
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.className = "toc-link lvl-" + lvl;
    a.textContent = h.textContent;
    a.href = "#" + id;
    a.title = h.textContent;
    a.addEventListener("click", (e) => {
      e.preventDefault();
      h.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveTocLink(a);
    });
    li.appendChild(a);
    els.tocList.appendChild(li);
    tocEntries.push({ h, link: a });
  });
}

function setActiveTocLink(link) {
  els.tocList.querySelectorAll(".toc-link").forEach((l) => {
    l.classList.toggle("active", l === link);
  });
}

function onReaderScroll() {
  if (tocEntries.length === 0) return;
  const top = els.reader.getBoundingClientRect().top;
  let active = tocEntries[0];
  for (const e of tocEntries) {
    if (e.h.getBoundingClientRect().top - top <= 8) active = e;
    else break;
  }
  setActiveTocLink(active.link);
}

els.reader.addEventListener("scroll", onReaderScroll, { passive: true });

function filterTree(q) {
  const filterNode = (li) => {
    if (li.classList.contains("tree-file")) {
      const match = !q || li.textContent.toLowerCase().includes(q);
      li.hidden = !match;
      return match;
    }
    const childrenUl = li.querySelector(":scope > .tree-children");
    let any = false;
    childrenUl.querySelectorAll(":scope > li").forEach((c) => {
      if (filterNode(c)) any = true;
    });
    li.hidden = !any;
    if (q) childrenUl.classList.toggle("collapsed", !any); // auto-expand matches
    return any;
  };
  els.tree.querySelectorAll(":scope > li").forEach(filterNode);
}

function showStartError(msg) {
  els.startError.textContent = msg;
  els.startError.hidden = false;
}
