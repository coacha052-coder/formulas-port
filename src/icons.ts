import {
  siDiscord, siGithub, siRoblox, siSpotify, siX, siYoutube,
  siTwitch, siInstagram, siSteam, siTiktok,
} from "simple-icons";

const brand = { siDiscord, siGithub, siRoblox, siSpotify, siX, siYoutube, siTwitch, siInstagram, siSteam, siTiktok };

const svg = (inner: string, filled = true) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" ${
    filled
      ? 'fill="currentColor"'
      : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'
  }>${inner}</svg>`;

const fromBrand = (i: { path: string }) => svg(`<path d="${i.path}"/>`);

export const ICONS = {
  discord: fromBrand(brand.siDiscord),
  github: fromBrand(brand.siGithub),
  roblox: fromBrand(brand.siRoblox),
  spotify: fromBrand(brand.siSpotify),
  x: fromBrand(brand.siX),
  youtube: fromBrand(brand.siYoutube),
  twitch: fromBrand(brand.siTwitch),
  instagram: fromBrand(brand.siInstagram),
  steam: fromBrand(brand.siSteam),
  tiktok: fromBrand(brand.siTiktok),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', false),
  link: svg('<path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/>', false),
  gamepad: svg('<path d="M6 11h4M8 9v4"/><circle cx="15.5" cy="12" r=".6"/><circle cx="17.5" cy="10" r=".6"/><path d="M17.3 5H6.7a4 4 0 0 0-3.95 3.4l-.9 6.2A2.7 2.7 0 0 0 6.5 16.8L8.6 15h6.8l2.1 1.8a2.7 2.7 0 0 0 4.65-2.2l-.9-6.2A4 4 0 0 0 17.3 5z"/>', false),
  home: svg('<path d="M11.3 2.7a1 1 0 0 1 1.4 0l8.6 8.3c.6.6.2 1.7-.7 1.7H19v7.3a1 1 0 0 1-1 1h-3.5v-5.5a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1V21H6a1 1 0 0 1-1-1v-7.3H3.4c-.9 0-1.3-1.1-.7-1.7z"/>'),
  folder: svg('<path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.6c.7 0 1.3.3 1.8.8L12.2 6h6.3A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>'),
  briefcase: svg('<path d="M9 3.5A1.5 1.5 0 0 0 7.5 5v1H5a2.5 2.5 0 0 0-2.5 2.5V11h19V8.5A2.5 2.5 0 0 0 19 6h-2.5V5A1.5 1.5 0 0 0 15 3.5zm.5 2.5V5.5h5V6zM2.5 12.5v5A2.5 2.5 0 0 0 5 20h14a2.5 2.5 0 0 0 2.5-2.5v-5H13v1a1 1 0 0 1-2 0v-1z"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', false),
  image: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-9 9"/>', false),
  arrow: svg('<path d="M7 17 17 7M8 7h9v9"/>', false),
  moon:svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', false),
} as const;

export type IconKey = keyof typeof ICONS;
