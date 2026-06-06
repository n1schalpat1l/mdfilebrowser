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
  content: document.getElementById("reader-content"),
};

let activeFileEl = null;

marked.setOptions({ gfm: true, breaks: false });

els.browseBtn.addEventListener("click", pickFolder);
els.changeFolder.addEventListener("click", pickFolder);

async function pickFolder() {
  if (!window.showDirectoryPicker) {
    showStartError("This browser does not support folder access. Use Chrome, Edge, or Brave.");
    return;
  }
  let dirHandle;
  try {
    dirHandle = await window.showDirectoryPicker();
  } catch (err) {
    // User cancelled the picker; stay where we are.
    if (err && err.name === "AbortError") return;
    showStartError("Could not open folder: " + err.message);
    return;
  }

  const tree = await walkDir(dirHandle);
  renderTree(tree, dirHandle.name);
}

// Recursively collect directories and .md files, sorted dirs-first then alpha.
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
  const sortByName = (a, b) => a.name.localeCompare(b.name);
  dirs.sort(sortByName);
  files.sort(sortByName);
  return { kind: "dir", name: dirHandle.name, children: [...dirs, ...files] };
}

function renderTree(root, folderName) {
  els.folderName.textContent = folderName;
  els.folderName.title = folderName;
  els.tree.innerHTML = "";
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
    const file = await node.handle.getFile();
    const text = await file.text();
    const dirtyHtml = marked.parse(text);
    const cleanHtml = DOMPurify.sanitize(dirtyHtml);
    els.content.innerHTML = cleanHtml;
    els.content.querySelectorAll("pre code").forEach((block) => {
      hljs.highlightElement(block);
    });
    els.content.scrollTop = 0;
    els.content.parentElement.scrollTop = 0;
  } catch (err) {
    els.content.innerHTML = "";
    const p = document.createElement("p");
    p.className = "reader-error";
    p.textContent = "Could not read file: " + err.message;
    els.content.appendChild(p);
  }
}

function showStartError(msg) {
  els.startError.textContent = msg;
  els.startError.hidden = false;
}
