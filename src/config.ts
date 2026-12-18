import type { IconKey } from "./icons";

export interface SocialLink {
  label: string;
  url: string;
  icon: IconKey;
}

export interface Project {
  name: string;
  description?: string;
  tags?: string[];
  url?: string;
  status?: string;
}

export const CONFIG = {
  discordId: "777170320066478101",

  displayName: "formula1" as string | null,

  handle: "@formula1._7521" as string | null,

  bio: "formula1creative.shop",

  showLyrics: true,

  links: [
    { label: "discord", url: "https://discord.com/users/777170320066478101", icon: "discord" },
    { label: "roblox", url: "https://www.roblox.com/users/1412022156/profile", icon: "roblox" },
    { label: "projects", url: "#projects", icon: "folder" },
  ] satisfies SocialLink[] as SocialLink[],

  projects: [
    {
      name: "formulas creative",
      tags: ["design", "executive"],
    },
  ] as Project[],

  portfolioApi: "/api/portfolio",

  showFooter: false,

  footer: [
    { text: "inspo from bhop" },
    { text: "presence via lanyard", url: "https://github.com/Phineas/lanyard" },
    { text: "lyrics from lrclib", url: "https://lrclib.net" },
  ] as { text: string; url?: string }[],
};

export const DEMO_MODE = !/^\d{15,21}$/.test(CONFIG.discordId);
