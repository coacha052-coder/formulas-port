import type { LanyardData } from "./types";
import type { LyricLine } from "./lyrics";

const art = (a: string, b: string) =>
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><circle cx="64" cy="38" r="18" fill="#fff" fill-opacity=".18"/></svg>`,
  );

const AVATAR = art("#2b2b33", "#6d6d7a");
const user = { id: "0", username: "formula1._7521", global_name: "formula1", avatar: AVATAR };

export const DEMO_LYRICS: LyricLine[] = [
  "(intro)", "the city hums in lowercase", "streetlights blinking out of time",
  "i left my thoughts on airplane mode", "and let the static fill the lines",
  "we're glass hours, glass hours", "everything is see-through now",
  "(instrumental)",
].map((text, i) => ({ time: i * 6_000, text }));

export function demoFrames(): (() => LanyardData)[] {
  const now = Date.now();
  return [
    () => ({
      discord_user: user,
      discord_status: "online",
      listening_to_spotify: true,
      activities: [{ id: "c", name: "Custom Status", type: 4, state: "shipping side projects", emoji: { name: "🌙" } }],
      spotify: {
        track_id: "demo",
        song: "Glass Hours",
        artist: "Nightline; Paper Moons",
        album: "Low Light",
        album_art_url: art("#1d1f3a", "#8a6cff"),
        timestamps: { start: now - 12_000, end: now - 12_000 + 198_000 },
      },
    }),
    () => ({
      discord_user: user,
      discord_status: "dnd",
      listening_to_spotify: false,
      spotify: null,
      activities: [
        { id: "c", name: "Custom Status", type: 4, state: "deep in the code" },
        { id: "v", name: "Visual Studio Code", type: 0, details: "Editing main.ts", state: "Workspace: bio", timestamps: { start: now - 4_980_000 } },
      ],
    }),
    () => ({
      discord_user: user,
      discord_status: "idle",
      listening_to_spotify: false,
      spotify: null,
      activities: [],
    }),
  ];
}
