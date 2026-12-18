export interface LyricLine {
  time: number;
  text: string;
}

export interface Lyrics {
  synced: LyricLine[] | null;
  plain: string[] | null;
}

interface LrclibTrack {
  syncedLyrics: string | null;
  plainLyrics: string | null;
  instrumental?: boolean;
}

const API = "https://lrclib.net/api";
const cache = new Map<string, Promise<Lyrics | null>>();

export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const raw of lrc.split("\n")) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const text = raw.replace(/\[[^\]]*\]/g, "").trim();
    for (const [, m, s] of stamps) {
      out.push({ time: (Number(m) * 60 + Number(s)) * 1000, text });
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

function toLyrics(t: LrclibTrack): Lyrics | null {
  if (t.instrumental) return null;
  const synced = t.syncedLyrics ? parseLrc(t.syncedLyrics) : null;
  const plain = t.plainLyrics
    ? t.plainLyrics.split("\n").map((l) => l.trim()).filter(Boolean)
    : null;
  return synced?.length || plain?.length ? { synced, plain } : null;
}

async function lookup(song: string, artist: string, album: string, durationSec: number): Promise<Lyrics | null> {
  const firstArtist = artist.split(";")[0]!.trim();

  const exact = new URLSearchParams({
    track_name: song,
    artist_name: firstArtist,
    album_name: album,
    duration: String(durationSec),
  });
  try {
    const res = await fetch(`${API}/get?${exact}`);
    if (res.ok) {
      const found = toLyrics((await res.json()) as LrclibTrack);
      if (found) return found;
    }
  } catch {
  }

  try {
    const q = new URLSearchParams({ track_name: song, artist_name: firstArtist });
    const res = await fetch(`${API}/search?${q}`);
    if (!res.ok) return null;
    const list = (await res.json()) as LrclibTrack[];
    const best = list.find((t) => t.syncedLyrics) ?? list.find((t) => t.plainLyrics);
    return best ? toLyrics(best) : null;
  } catch {
    return null;
  }
}

export function getLyrics(key: string, song: string, artist: string, album: string, durationSec: number) {
  let p = cache.get(key);
  if (!p) {
    p = lookup(song, artist, album, durationSec);
    cache.set(key, p);
  }
  return p;
}

export function activeLine(lines: LyricLine[], progressMs: number): LyricLine | null {
  let lo = 0, hi = lines.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid]!.time <= progressMs) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found >= 0 ? lines[found]! : null;
}
