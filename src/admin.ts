import type { PortfolioItem } from "./portfolio";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const loginForm = $<HTMLFormElement>("#login");
const panel = $("#panel");
const editor = $<HTMLFormElement>("#editor");

let items: PortfolioItem[] = [];
let editingId: string | null = null;

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: { "X-Requested-With": "admin", ...(init.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 401 && path !== "/api/login") showLogin();
    throw new Error(body.error ?? `request failed (${res.status})`);
  }
  return body;
}

function msg(el: string, text: string, ok = false): void {
  const m = $(el);
  m.textContent = text;
  m.classList.toggle("ok", ok);
}

function showLogin(): void {
  panel.hidden = true;
  loginForm.hidden = false;
  loginForm.querySelector("input")!.focus();
}

async function showPanel(): Promise<void> {
  loginForm.hidden = true;
  panel.hidden = false;
  await refresh();
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const password = new FormData(loginForm).get("password");
  try {
    await api("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    loginForm.reset();
    msg("#login-msg", "");
    await showPanel();
  } catch (err) {
    msg("#login-msg", (err as Error).message);
  }
});

$("#logout").addEventListener("click", async () => {
  await api("/api/logout", { method: "POST" }).catch(() => {});
  showLogin();
});

async function refresh(): Promise<void> {
  items = await api<PortfolioItem[]>("/api/portfolio");
  $("#count").textContent = String(items.length);
  $("#items").innerHTML = items.length
    ? items
        .map(
          (p, i) => `
      <div class="card admin-item" data-id="${p.id}">
        <div class="thumb">${p.image ? `<img src="${esc(p.image)}" alt="">` : ""}</div>
        <div class="meta">
          <div class="title">${esc(p.title)}</div>
          <div class="sub dim">${esc([p.year, p.tags.join(", ")].filter(Boolean).join(" · ") || "—")}</div>
        </div>
        <div class="actions">
          <button class="btn icon" data-act="up" ${i === 0 ? "disabled" : ""} title="move up">↑</button>
          <button class="btn icon" data-act="down" ${i === items.length - 1 ? "disabled" : ""} title="move down">↓</button>
          <button class="btn ghost" data-act="edit">edit</button>
          <button class="btn danger" data-act="delete">delete</button>
        </div>
      </div>`,
        )
        .join("")
    : `<p class="sub dim center">no work yet. Add your first piece above.</p>`;
}

$("#items").addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-act]");
  const row = btn?.closest<HTMLElement>("[data-id]");
  if (!btn || !row) return;
  const id = row.dataset.id!;
  const item = items.find((i) => i.id === id)!;

  switch (btn.dataset.act) {
    case "edit":
      startEdit(item);
      break;
    case "delete":
      if (!confirm(`Delete "${item.title}"? This can't be undone.`)) return;
      await api(`/api/portfolio/${id}`, { method: "DELETE" });
      if (editingId === id) resetEditor();
      await refresh();
      break;
    case "up":
    case "down":
      await api(`/api/portfolio/${id}/move`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dir: btn.dataset.act }),
      });
      await refresh();
      break;
  }
});

const MAX_UPLOAD = 3.5 * 1024 * 1024;
const MAX_SIDE = 2400;

async function shrink(file: File): Promise<File> {
  if (file.size <= MAX_UPLOAD) return file;
  if (file.type === "image/gif") throw new Error("gif is too big (max 3.5 MB)");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.9, 0.82, 0.74, 0.65, 0.55]) {
    const out = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", quality));
    if (out && out.size <= MAX_UPLOAD) {
      return new File([out], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
    }
  }
  throw new Error("image is too big, try a smaller one");
}

function field(name: string): HTMLInputElement {
  return editor.elements.namedItem(name) as HTMLInputElement;
}

function startEdit(p: PortfolioItem): void {
  editingId = p.id;
  field("title").value = p.title;
  field("description").value = p.description;
  field("year").value = p.year;
  field("tags").value = p.tags.join(", ");
  field("url").value = p.url;
  field("image").value = "";
  field("remove_image").checked = false;
  $("#remove-wrap").hidden = !p.image;
  $("#editor-title").textContent = `editing “${p.title}”`;
  $("#save").textContent = "save changes";
  $("#cancel-edit").hidden = false;
  msg("#editor-msg", "");
  editor.scrollIntoView({ behavior: "smooth" });
}

function resetEditor(): void {
  editingId = null;
  editor.reset();
  $("#remove-wrap").hidden = true;
  $("#editor-title").textContent = "add work";
  $("#save").textContent = "add to portfolio";
  $("#cancel-edit").hidden = true;
}

$("#cancel-edit").addEventListener("click", () => {
  resetEditor();
  msg("#editor-msg", "");
});

editor.addEventListener("submit", async (e) => {
  e.preventDefault();
  const save = $<HTMLButtonElement>("#save");
  save.disabled = true;
  try {
    const body = new FormData(editor);
    const image = body.get("image");
    if (image instanceof File && image.size > 0) {
      msg("#editor-msg", image.size > MAX_UPLOAD ? "shrinking image…" : "uploading…", true);
      const ready = await shrink(image);
      body.set("image", ready, ready.name);
    }
    if (editingId) {
      await api(`/api/portfolio/${editingId}`, { method: "PUT", body });
      msg("#editor-msg", "saved ✓", true);
    } else {
      await api("/api/portfolio", { method: "POST", body });
      msg("#editor-msg", "added ✓", true);
    }
    resetEditor();
    await refresh();
  } catch (err) {
    msg("#editor-msg", (err as Error).message);
  } finally {
    save.disabled = false;
  }
});

api<{ admin: boolean; enabled: boolean }>("/api/me")
  .then((me) => {
    if (!me.enabled) msg("#login-msg", "Admin is off. Set ADMIN_PASSWORD on the server.");
    return me.admin ? showPanel() : showLogin();
  })
  .catch(() => {
    showLogin();
    msg("#login-msg", "Can't reach the server. Run: python3 server/app.py");
  });
