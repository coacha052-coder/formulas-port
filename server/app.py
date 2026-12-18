#!/usr/bin/env python3
from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import threading
import time
import uuid
from functools import wraps
from pathlib import Path

from flask import Flask, abort, jsonify, request, send_from_directory, session

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
DATA = ROOT / "data"
UPLOADS = ROOT / "uploads"
DB = DATA / "portfolio.json"

ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")
ON_VERCEL = bool(os.environ.get("VERCEL"))
USE_BLOB = bool(os.environ.get("BLOB_READ_WRITE_TOKEN") or os.environ.get("BLOB_STORE_ID"))

CONTENT_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp"}


class LocalStore:
    name = "local files (data/ and uploads/)"

    def __init__(self) -> None:
        DATA.mkdir(exist_ok=True)
        UPLOADS.mkdir(exist_ok=True)

    def load(self) -> list[dict]:
        if not DB.exists():
            return []
        return json.loads(DB.read_text(encoding="utf-8"))

    def save(self, items: list[dict]) -> None:
        tmp = DB.with_suffix(".tmp")
        tmp.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(DB)

    def put_image(self, data: bytes, ext: str) -> str:
        name = f"{uuid.uuid4().hex}{ext}"
        (UPLOADS / name).write_bytes(data)
        return f"/uploads/{name}"

    def delete_image(self, url: str | None) -> None:
        if url and url.startswith("/uploads/"):
            (UPLOADS / Path(url).name).unlink(missing_ok=True)


class BlobStore:
    name = "Vercel Blob"
    DATA_PREFIX = "portfolio/data"

    def __init__(self) -> None:
        from vercel.blob import sync as blob
        self.blob = blob
        self.access = os.environ.get("BLOB_ACCESS", "public")

    def _versions(self) -> list:
        found = [b for b in self.blob.query_blobs(prefix=self.DATA_PREFIX) if b.pathname.endswith(".json")]
        return sorted(found, key=lambda b: b.uploaded_at)

    def load(self) -> list[dict]:
        versions = self._versions()
        if not versions:
            return []
        return json.loads(self.blob.get_blob(versions[-1].url, access=self.access).body)

    def save(self, items: list[dict]) -> None:
        old = self._versions()
        self.blob.put_blob(
            f"{self.DATA_PREFIX}.json",
            json.dumps(items, ensure_ascii=False).encode(),
            access=self.access,
            content_type="application/json",
            add_random_suffix=True,
            cache_control_max_age=60,
        )
        if old:
            self.blob.delete_blob([b.url for b in old])

    def put_image(self, data: bytes, ext: str) -> str:
        result = self.blob.put_blob(
            f"portfolio/images/{uuid.uuid4().hex}{ext}",
            data,
            access=self.access,
            content_type=CONTENT_TYPES[ext],
            cache_control_max_age=60 * 60 * 24 * 365,
        )
        return result.url

    def delete_image(self, url: str | None) -> None:
        if url and url.startswith("https://") and ".blob.vercel-storage.com/" in url:
            self.blob.delete_blob(url)


def make_store():
    if USE_BLOB:
        return BlobStore()
    if ON_VERCEL:
        raise RuntimeError("No Blob store is connected. In Vercel, open Storage, create a public Blob store and connect it to this project.")
    return LocalStore()


store = make_store()


def _secret_key() -> str:
    if os.environ.get("SECRET_KEY"):
        return os.environ["SECRET_KEY"]
    try:
        DATA.mkdir(exist_ok=True)
        f = DATA / "secret.key"
        if not f.exists():
            f.write_text(secrets.token_hex(32))
            f.chmod(0o600)
        return f.read_text().strip()
    except OSError:
        return hashlib.sha256(f"formulas-portfolio:{ADMIN_PASSWORD}".encode()).hexdigest()


app = Flask(__name__)
app.config.update(
    SECRET_KEY=_secret_key(),
    MAX_CONTENT_LENGTH=(4 if ON_VERCEL else 10) * 1024 * 1024,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Strict",
    SESSION_COOKIE_SECURE=ON_VERCEL or os.environ.get("COOKIE_SECURE", "0") == "1",
    PERMANENT_SESSION_LIFETIME=60 * 60 * 24 * 7,
)

_lock = threading.Lock()

def load() -> list[dict]:
    return store.load()

def save(items: list[dict]) -> None:
    store.save(items)

MAGIC = {
    ".png": [b"\x89PNG\r\n\x1a\n"],
    ".jpg": [b"\xff\xd8\xff"],
    ".jpeg": [b"\xff\xd8\xff"],
    ".gif": [b"GIF87a", b"GIF89a"],
    ".webp": [b"RIFF"],
}

def store_image(file) -> str:
    ext = Path(file.filename or "").suffix.lower()
    if ext not in MAGIC:
        abort(400, "image must be png, jpg, gif or webp")
    data = file.read()
    head = data[:12]
    if not any(head.startswith(m) for m in MAGIC[ext]) or (ext == ".webp" and head[8:12] != b"WEBP"):
        abort(400, "file doesn't look like a real image")
    return store.put_image(data, ext)

def delete_image(url: str | None) -> None:
    store.delete_image(url)

def clean(form) -> dict:
    title = (form.get("title") or "").strip()[:120]
    if not title:
        abort(400, "title is required")
    url = (form.get("url") or "").strip()[:500]
    if url and not url.startswith(("https://", "http://")):
        abort(400, "link must start with https://")
    tags = [t.strip()[:30] for t in (form.get("tags") or "").split(",") if t.strip()][:8]
    return {
        "title": title,
        "description": (form.get("description") or "").strip()[:600],
        "year": (form.get("year") or "").strip()[:12],
        "tags": tags,
        "url": url,
    }

_fails: dict[str, list[float]] = {}

def admin_required(fn):
    @wraps(fn)
    def wrapper(*a, **kw):
        if not session.get("admin"):
            abort(401, "log in first")
        if request.headers.get("X-Requested-With") != "admin":
            abort(403, "missing admin header")
        return fn(*a, **kw)
    return wrapper

@app.post("/api/login")
def login():
    if not ADMIN_PASSWORD:
        abort(503, "admin is disabled: set ADMIN_PASSWORD on the server")
    ip = request.remote_addr or "?"
    recent = [t for t in _fails.get(ip, []) if time.time() - t < 600]
    if len(recent) >= 5:
        abort(429, "too many attempts, try again in a few minutes")
    pw = (request.get_json(silent=True) or {}).get("password", "")
    if not hmac.compare_digest(str(pw).encode(), ADMIN_PASSWORD.encode()):
        _fails[ip] = recent + [time.time()]
        abort(401, "wrong password")
    _fails.pop(ip, None)
    session.clear()
    session["admin"] = True
    session.permanent = True
    return jsonify(ok=True)

@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)

@app.get("/api/me")
def me():
    return jsonify(admin=bool(session.get("admin")), enabled=bool(ADMIN_PASSWORD))

@app.get("/api/portfolio")
def list_items():
    return jsonify(load())

@app.post("/api/portfolio")
@admin_required
def create_item():
    item = {"id": uuid.uuid4().hex[:12], **clean(request.form), "image": None, "created": int(time.time())}
    if (f := request.files.get("image")) and f.filename:
        item["image"] = store_image(f)
    with _lock:
        items = load()
        items.insert(0, item)
        save(items)
    return jsonify(item), 201

@app.put("/api/portfolio/<item_id>")
@admin_required
def update_item(item_id: str):
    with _lock:
        items = load()
        item = next((i for i in items if i["id"] == item_id), None)
        if not item:
            abort(404)
        item.update(clean(request.form))
        if (f := request.files.get("image")) and f.filename:
            delete_image(item.get("image"))
            item["image"] = store_image(f)
        elif request.form.get("remove_image") == "1":
            delete_image(item.get("image"))
            item["image"] = None
        save(items)
    return jsonify(item)

@app.post("/api/portfolio/<item_id>/move")
@admin_required
def move_item(item_id: str):
    step = -1 if (request.get_json(silent=True) or {}).get("dir") == "up" else 1
    with _lock:
        items = load()
        idx = next((n for n, i in enumerate(items) if i["id"] == item_id), None)
        if idx is None:
            abort(404)
        j = idx + step
        if 0 <= j < len(items):
            items[idx], items[j] = items[j], items[idx]
            save(items)
    return jsonify(ok=True)

@app.delete("/api/portfolio/<item_id>")
@admin_required
def delete_item(item_id: str):
    with _lock:
        items = load()
        item = next((i for i in items if i["id"] == item_id), None)
        if not item:
            abort(404)
        delete_image(item.get("image"))
        save([i for i in items if i["id"] != item_id])
    return jsonify(ok=True)

@app.errorhandler(400)
@app.errorhandler(401)
@app.errorhandler(403)
@app.errorhandler(404)
@app.errorhandler(413)
@app.errorhandler(429)
@app.errorhandler(503)
def err(e):
    if request.path.startswith("/api/"):
        return jsonify(error=getattr(e, "description", "error")), e.code
    return e

@app.get("/")
def index():
    return send_from_directory(DIST, "index.html")

@app.get("/admin")
def admin_page():
    resp = send_from_directory(DIST, "admin.html")
    resp.headers["X-Robots-Tag"] = "noindex"
    return resp

@app.get("/uploads/<path:name>")
def uploads(name: str):
    if not isinstance(store, LocalStore):
        abort(404)
    resp = send_from_directory(UPLOADS, name)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    return resp

if __name__ == "__main__":
    if not ADMIN_PASSWORD:
        print("⚠  ADMIN_PASSWORD isn't set, so the admin login is disabled.")
    port = int(os.environ.get("PORT", "5173"))
    print(f"formulas portfolio → http://localhost:{port}  (admin: /admin)")
    print(f"storage: {store.name}")
    app.run(host="0.0.0.0", port=port, debug=False)
