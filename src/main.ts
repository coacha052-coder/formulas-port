import { CONFIG, DEMO_MODE } from "./config";
import { ICONS } from "./icons";
import { LanyardClient } from "./lanyard";
import { activeLine, getLyrics, type Lyrics } from "./lyrics";
import { DEMO_LYRICS, demoFrames } from "./demo";
import { DEMO_PORTFOLIO, type PortfolioItem } from "./portfolio";
import type { Activity, DiscordStatus, DiscordUser, LanyardData, Spotify } from "./types";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const fmtClock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const fmtElapsed = (since: number) => {
  const m = Math.max(0, Math.floor((Date.now() - since) / 60_000));
  if (m < 1) return "just started";
  const h = Math.floor(m / 60);
  return h ? `for ${h}h ${m % 60}m` : `for ${m}m`;
};

const STATUS_LABEL: Record<DiscordStatus, string> = {
  online: "online", idle: "idle", dnd: "do not disturb", offline: "offline",
};

const ACTIVITY_VERB: Record<number, string> = {
  0: "playing", 1: "streaming", 2: "listening to", 3: "watching", 5: "competing in",
};

function avatarUrl(u: DiscordUser): string {
  if (u.avatar?.startsWith("data:")) return u.avatar;
  if (!u.avatar) {
    const idx = Number((BigInt(u.id) >> 22n) % 6n);
    return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
  }
  const ext = u.avatar.startsWith("a_") ? "gif" : "webp";
  return `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.${ext}?size=256`;
}

function assetUrl(a: Activity, key?: string): string | null {
  if (!key) return null;
  if (key.startsWith("mp:external/")) return `https://media.discordapp.net/external/${key.slice(12)}`;
  if (key.startsWith("mp:")) return `https://media.discordapp.net/${key.slice(3)}`;
  if (key.startsWith("spotify:")) return `https://i.scdn.co/image/${key.slice(8)}`;
  if (a.application_id) return `https://cdn.discordapp.com/app-assets/${a.application_id}/${key}.png`;
  return null;
}

let current: LanyardData | null = null;
let lyrics: Lyrics | null = null;
let lyricKey = "";
let shownLine = "";

function renderProfile(d: LanyardData): void {
  const u = d.discord_user;
  const img = $<HTMLImageElement>("#avatar");
  const url = avatarUrl(u);
  if (img.src !== url) img.src = url;
  img.alt = `${u.global_name ?? u.username}'s avatar`;

  const dot = $("#status-dot");
  dot.dataset.status = d.discord_status;
  dot.title = STATUS_LABEL[d.discord_status];

  $("#name").textContent = CONFIG.displayName ?? u.global_name ?? u.username;
  $("#handle").textContent = CONFIG.handle ?? `@${u.username}`;

  const custom = d.activities.find((a) => a.type === 4);
  const emoji = custom?.emoji
    ? custom.emoji.id
      ? `<img class="emoji" alt="" src="https://cdn.discordapp.com/emojis/${custom.emoji.id}.${custom.emoji.animated ? "gif" : "webp"}?size=32">`
      : esc(custom.emoji.name) + " "
    : "";
  const text = custom?.state ? esc(custom.state) : "";
  const status = $("#custom-status");
  status.innerHTML = emoji || text ? `${emoji}${text}` : esc(CONFIG.bio);
  status.hidden = !status.innerHTML;
}

function spotifyCard(s: Spotify): string {
  const artists = s.artist.split("; ").join(", ");
  const href = s.track_id && s.track_id !== "demo" ? `https://open.spotify.com/track/${s.track_id}` : null;
  const title = href
    ? `<a href="${href}" target="_blank" rel="noopener">${esc(s.song)}</a>`
    : esc(s.song);
  return `
    <div class="label"><span class="pulse"></span>${ICONS.spotify} listening on spotify</div>
    <div class="row">
      ${s.album_art_url ? `<img class="art" src="${s.album_art_url}" alt="${esc(s.album)} cover">` : ""}
      <div class="meta">
        <div class="title">${title}</div>
        <div class="sub">${esc(artists)}</div>
        <div class="sub dim">${esc(s.album)}</div>
      </div>
    </div>
    <div class="progress"><div class="bar" id="bar"></div></div>
    <div class="times"><span id="t-now">0:00</span><span id="t-end">${fmtClock(s.timestamps.end - s.timestamps.start)}</span></div>`;
}

function activityCard(a: Activity): string {
  const big = assetUrl(a, a.assets?.large_image);
  const small = assetUrl(a, a.assets?.small_image);
  const verb = ACTIVITY_VERB[a.type] ?? "using";
  return `
    <div class="label"><span class="pulse"></span>${verb}</div>
    <div class="row">
      <div class="art-wrap">
        ${big ? `<img class="art" src="${big}" alt="">` : `<div class="art art-fallback">${ICONS.gamepad}</div>`}
        ${small ? `<img class="art-small" src="${small}" alt="">` : ""}
      </div>
      <div class="meta">
        <div class="title">${esc(a.name)}</div>
        ${a.details ? `<div class="sub">${esc(a.details)}</div>` : ""}
        ${a.state ? `<div class="sub dim">${esc(a.state)}</div>` : ""}
        ${a.timestamps?.start ? `<div class="sub dim" id="elapsed" data-start="${a.timestamps.start}">${fmtElapsed(a.timestamps.start)}</div>` : ""}
      </div>
    </div>`;
}

function emptyCard(status: DiscordStatus): string {
  const msg = status === "offline" ? "currently offline" : "chilling — nothing running";
  const sub = status === "offline" ? "probably asleep or touching grass" : "check back in a bit";
  return `
    <div class="empty">
      ${ICONS.moon}
      <div><div class="title">${msg}</div><div class="sub dim">${sub}</div></div>
    </div>`;
}

function renderActivity(d: LanyardData): void {
  const card = $("#activity");
  const game = d.activities.find((a) => a.type !== 4 && !(a.type === 2 && a.name === "Spotify"));

  if (d.listening_to_spotify && d.spotify) {
    card.dataset.kind = "spotify";
    card.innerHTML = spotifyCard(d.spotify);
    void loadLyrics(d.spotify);
  } else {
    card.dataset.kind = game ? "game" : "empty";
    card.innerHTML = game ? activityCard(game) : emptyCard(d.discord_status);
    lyrics = null;
    lyricKey = "";
    setLyric("");
  }
  tick();
}

async function loadLyrics(s: Spotify): Promise<void> {
  if (!CONFIG.showLyrics) return;
  const key = s.track_id ?? `${s.song}|${s.artist}`;
  if (key === lyricKey) return;
  lyricKey = key;
  lyrics = null;
  setLyric("");

  if (DEMO_MODE) {
    lyrics = { synced: DEMO_LYRICS, plain: null };
    return;
  }
  const durationSec = Math.round((s.timestamps.end - s.timestamps.start) / 1000);
  const found = await getLyrics(key, s.song, s.artist, s.album, durationSec);
  if (lyricKey === key) lyrics = found;
}

function setLyric(text: string): void {
  if (text === shownLine) return;
  shownLine = text;
  const el = $("#lyric");
  el.classList.remove("in");
  window.setTimeout(() => {
    el.textContent = text;
    el.classList.toggle("in", !!text);
  }, 180);
}

function tick(): void {
  const d = current;
  if (!d) return;

  const elapsed = document.getElementById("elapsed");
  if (elapsed) elapsed.textContent = fmtElapsed(Number(elapsed.dataset.start));

  if (!(d.listening_to_spotify && d.spotify)) return;
  const { start, end } = d.spotify.timestamps;
  const total = end - start;
  const progress = Math.min(total, Date.now() - start);

  const bar = document.getElementById("bar");
  if (bar) bar.style.width = `${(progress / total) * 100}%`;
  const now = document.getElementById("t-now");
  if (now) now.textContent = fmtClock(progress);

  if (lyrics?.synced) {
    setLyric(activeLine(lyrics.synced, progress)?.text || "♪");
  } else if (lyrics?.plain) {
    const i = Math.floor((progress / total) * lyrics.plain.length);
    setLyric(lyrics.plain[Math.min(i, lyrics.plain.length - 1)]!);
  }
}

function update(d: LanyardData): void {
  current = d;
  document.body.classList.remove("loading");
  renderProfile(d);
  renderActivity(d);
}

function renderStatic(): void {
  $("#links").innerHTML = CONFIG.links
    .map(
      (l) => `<a class="link" href="${esc(l.url)}"${l.url.startsWith("#") ? "" : ' target="_blank" rel="noopener me"'}>
        ${ICONS[l.icon]}<span>${esc(l.label)}</span></a>`,
    )
    .join("");

  $("#footer").hidden = !CONFIG.showFooter;
  if (CONFIG.showFooter) {
    $("#footer").innerHTML = CONFIG.footer
      .map((f) => (f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.text)}</a>` : esc(f.text)))
      .join('<span class="sep">·</span>') +
      `<span class="sep">·</span><a href="/admin" class="admin-link" title="admin" aria-label="admin">${ICONS.lock}</a>`;
  }

  $("#projects").innerHTML = CONFIG.projects
    .map((p) => {
      const tag = p.url ? "a" : "div";
      const attrs = p.url ? ` href="${esc(p.url)}" target="_blank" rel="noopener"` : "";
      return `<${tag} class="card project"${attrs}>
        <div class="project-top">
          <span class="title">${esc(p.name)}</span>
          ${p.status ? `<span class="badge" data-status="${esc(p.status)}">${esc(p.status)}</span>` : ""}
          ${p.url ? `<span class="go">${ICONS.arrow}</span>` : ""}
        </div>
        ${p.description ? `<p class="sub">${esc(p.description)}</p>` : ""}
        ${p.tags?.length ? `<div class="tags">${p.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
      </${tag}>`;
    })
    .join("");

  if (DEMO_MODE) $("#demo-badge").hidden = false;
}

function portfolioCard(p: PortfolioItem): string {
  const tag = p.url ? "a" : "div";
  const attrs = p.url ? ` href="${esc(p.url)}" target="_blank" rel="noopener"` : "";
  return `<${tag} class="card work"${attrs}>
    ${p.image ? `<div class="work-img"><img src="${esc(p.image)}" alt="" loading="lazy"></div>` : ""}
    <div class="work-body">
      <div class="project-top">
        <span class="title">${esc(p.title)}</span>
        ${p.year ? `<span class="year">${esc(p.year)}</span>` : ""}
        ${p.url ? `<span class="go">${ICONS.arrow}</span>` : ""}
      </div>
      ${p.description ? `<p class="sub">${esc(p.description)}</p>` : ""}
      ${p.tags.length ? `<div class="tags">${p.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
    </div>
  </${tag}>`;
}

async function loadPortfolio(): Promise<void> {
  const el = $("#portfolio");
  let items: PortfolioItem[];
  try {
    const res = await fetch(CONFIG.portfolioApi);
    if (!res.ok) throw new Error(String(res.status));
    items = (await res.json()) as PortfolioItem[];
  } catch {
    items = DEMO_MODE ? DEMO_PORTFOLIO : [];
  }
  el.innerHTML = items.length
    ? items.map(portfolioCard).join("")
    : `<div class="card empty"><div><div class="title">nothing here yet</div><div class="sub dim">past work will show up here soon</div></div></div>`;
}

const TABS = [
  { id: "home", label: "home", icon: ICONS.home },
  { id: "projects", label: "projects", icon: ICONS.folder },
  { id: "portfolio", label: "portfolio", icon: ICONS.briefcase },
] as const;
type TabId = (typeof TABS)[number]["id"];

function showTab(id: TabId): void {
  for (const t of TABS) {
    $(`#view-${t.id}`).hidden = t.id !== id;
    const btn = $(`#tab-${t.id}`);
    btn.classList.toggle("active", t.id === id);
    btn.setAttribute("aria-current", t.id === id ? "page" : "false");
  }
}

function initTabs(): void {
  $("#tabs").innerHTML = TABS.map(
    (t) => `<a id="tab-${t.id}" class="tab" href="#${t.id === "home" ? "" : t.id}" title="${t.label}">
      ${t.icon}<span>${t.label}</span></a>`,
  ).join("");

  const fromHash = (): TabId =>
    TABS.find((t) => t.id !== "home" && `#${t.id}` === location.hash)?.id ?? "home";
  window.addEventListener("hashchange", () => showTab(fromHash()));
  showTab(fromHash());
}

renderStatic();
initTabs();
void loadPortfolio();
window.setInterval(tick, 250);

if (DEMO_MODE) {
  const frames = demoFrames();
  let i = 0;
  const durations = [24_000, 9_000, 6_000];
  const next = () => {
    update(frames[i]!());
    window.setTimeout(next, durations[i]);
    i = (i + 1) % frames.length;
  };
  next();
} else {
  void new LanyardClient(CONFIG.discordId, update).start();
}
