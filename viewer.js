"use strict";

const MD_EXT = /\.(md|markdown|mdown|mkd)$/i;

const els = {
  start: document.getElementById("start"),
  startError: document.getElementById("start-error"),
  browseBtn: document.getElementById("browse-btn"),
  dirInput: document.getElementById("dir-input"),
  app: document.getElementById("app"),
  folderName: document.getElementById("folder-name"),
  changeFolder: document.getElementById("change-folder"),
  tree: document.getElementById("file-tree"),
  search: document.getElementById("file-search"),
  content: document.getElementById("reader-content"),
  reader: document.querySelector(".reader"),
  tocList: document.getElementById("toc-list"),
};

let activeFileEl = null;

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

els.browseBtn.addEventListener("click", () => els.dirInput.click());
els.changeFolder.addEventListener("click", () => els.dirInput.click());
els.search.addEventListener("input", () => filterTree(els.search.value.trim().toLowerCase()));
els.dirInput.addEventListener("change", () => {
  const files = [...els.dirInput.files];
  els.dirInput.value = ""; // allow re-picking the same folder
  console.log("[MDFB] change fired, files:", files.length,
    "sample path:", files[0] && files[0].webkitRelativePath,
    "sample name:", files[0] && files[0].name);
  if (files.length === 0) {
    showStartError("Picker returned no files. On macOS pick a folder and click Upload.");
    return;
  }
  try {
    handleFiles(files);
  } catch (err) {
    console.error("[MDFB] failed to build tree", err);
    showStartError("Could not read folder: " + err.message);
  }
});

function handleFiles(files) {
  const mdFiles = files.filter((f) => MD_EXT.test(f.name));
  console.log("[MDFB] markdown files matched:", mdFiles.length,
    mdFiles.slice(0, 5).map((f) => f.webkitRelativePath || f.name));
  const firstPath = files[0].webkitRelativePath || "";
  const rootName = firstPath.split("/")[0] || "Folder";
  const tree = buildTree(mdFiles);
  renderTree(tree, rootName);
}

// Build a nested {dirs, files} tree from flat webkitRelativePath strings.
// Paths look like "Root/sub/file.md"; first segment (root) is dropped.
function buildTree(mdFiles) {
  const root = { kind: "dir", name: "", dirs: new Map(), files: [] };

  for (const file of mdFiles) {
    const rel = file.webkitRelativePath || file.name;
    const parts = rel.split("/").slice(1); // drop root segment
    const fileName = parts.pop() || file.name;
    let node = root;
    for (const seg of parts) {
      if (!node.dirs.has(seg)) {
        node.dirs.set(seg, { kind: "dir", name: seg, dirs: new Map(), files: [] });
      }
      node = node.dirs.get(seg);
    }
    node.files.push({ kind: "file", name: fileName, file });
  }

  return normalize(root);
}

// Convert Maps to sorted arrays: dirs first (alpha), then files (alpha).
function normalize(node) {
  const sortByName = (a, b) => a.name.localeCompare(b.name);
  const dirs = [...node.dirs.values()].map(normalize).sort(sortByName);
  const files = node.files.sort(sortByName);
  return { kind: "dir", name: node.name, children: [...dirs, ...files] };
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

  try {
    const text = await node.file.text();
    const dirtyHtml = marked.parse(text);
    const cleanHtml = DOMPurify.sanitize(dirtyHtml);
    els.content.innerHTML = cleanHtml;
    els.content.querySelectorAll("pre code").forEach((block) => {
      hljs.highlightElement(block);
    });
    buildToc();
    els.reader.scrollTop = 0;
  } catch (err) {
    console.error("MD File Browser: failed to read file", err);
    els.content.innerHTML = "";
    const p = document.createElement("p");
    p.className = "reader-error";
    p.textContent = "Could not read file: " + err.message;
    els.content.appendChild(p);
    buildToc();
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
