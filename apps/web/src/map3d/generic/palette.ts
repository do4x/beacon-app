// Colours of the generic models. Order of preference: what the photos / official screenshots show, then the colour the
// official widget gives to that id, then a palette by category varied deterministically by the building id.
import { hashId, shade } from "../kit.ts";
import type { Building } from "../types.ts";

export interface Colors { body: string; accent: string; roof: string }

/** Colour seen in a real photo (wins over everything else). */
const PHOTO: Record<string, [string, string]> = {
  "nib-164": ["#e8940f", "#f2c21a"], // Cartofisserie, photo "promenada zona cu mancare"
};

/** Body / accent per id, from the official widget's own style table. null = not given. */
const OFFICIAL: Record<string, [string, string | null]> = {
  "nib-013": ["#1a0d10", "#c81e2e"], "nib-016": ["#141518", null], "nib-029": ["#caa64b", "#d12a72"], "nib-030": ["#9ed3cd", "#27405e"],
  "nib-059": ["#17181c", null], "nib-062": ["#2b2f36", "#d97a2b"], "nib-079": ["#f5f2ec", "#c3231a"], "nib-080": ["#e8681c", "#b84a10"],
  "nib-085": ["#f0efeb", "#c8a04a"], "nib-122": ["#f0ede6", "#d94a6a"], "nib-142": ["#17181c", null], "nib-143": ["#e8f4fa", "#c0271e"],
  "nib-151": ["#9a6b3e", "#c8a06a"], "nib-152": ["#16181d", "#d21f28"], "nib-163": ["#cf2028", "#a4161d"], "nib-165": ["#eceae4", "#1f5fbf"],
  "nib-166": ["#23293a", "#e0a24a"], "nib-179": ["#141518", "#f0c018"], "nib-180": ["#2050b8", "#1a3a80"], "nib-181": ["#9a7ab8", "#e07020"],
  "nib-185": ["#f2f3f5", "#a02818"], "nib-186": ["#e8ce7a", "#c8a06a"], "nib-187": ["#1a1b1f", "#1d3a6e"], "nib-192": ["#6a3bd0", "#e8621c"],
  "nib-213": ["#1b1e23", "#c0392b"], "nib-219": ["#f0b8cc", "#c8288e"], "nib-220": ["#c8288e", "#a01c72"], "nib-221": ["#e8d4a8", "#6a4a2a"],
  "nib-222": ["#c81e28", "#a01620"], "nib-224": ["#d0231c", "#a81813"], "nib-228": ["#3a3f45", null], "nib-235": ["#9ed3cd", "#b5372a"],
  "nib-236": ["#3a3f45", null], "nib-237": ["#2b2f36", "#e8842a"], "nib-240": ["#23272c", "#27405e"], "nib-254": ["#e8d4a8", "#6a4a2a"],
  "nib-256": ["#f2f2ee", "#e8b21f"], "nib-258": ["#f5f2ea", "#e8681c"], "nib-259": ["#1a1b1f", "#f0c018"], "nib-263": ["#1e2126", "#b5372a"],
  "nib-264": ["#20242a", "#d2622a"], "nib-265": ["#e89ab8", "#e06a9a"], "nib-269": ["#c2c6cb", "#c8102e"], "nib-270": ["#3a3d43", "#f0c018"],
  "nib-271": ["#141518", "#d6259e"], "nib-272": ["#d6259e", "#b01c82"], "nib-273": ["#141518", "#e07020"], "nib-275": ["#8a2f7a", "#5e1f52"],
  "nib-276": ["#a03cb0", "#7c2a8c"], "nib-277": ["#d8c8a0", "#2f8a3c"], "nib-278": ["#e07020", "#d8b98a"], "nib-279": ["#e0308a", "#c22071"],
  "nib-280": ["#17181c", "#7a2456"], "nib-282": ["#1c2a7a", "#e8c020"], "nib-283": ["#e89ab8", "#c87898"], "nib-285": ["#1b1e23", null],
  "nib-289": ["#e0487e", "#c23768"], "nib-290": ["#c81e28", "#a01620"], "nib-291": ["#e8eaec", "#e0489a"], "nib-046": ["#2fa8a0", "#f2f4f4"], "nib-309": ["#a9a49b", "#cf2a80"],
  "nib-311": ["#2fa837", "#f0c018"], "nib-312": ["#0d1660", "#2338b8"], "nib-316": ["#121316", "#c9a227"], "nib-317": ["#0c0c10", "#2f7d4f"],
};

/** Fashion Street (nib-226…249, 260, 261, 307, 308…): front style from the official table, mint body by default. */
export const SHOP_STYLE: Record<string, string> = {
  "nib-229": "glass", "nib-230": "shutter", "nib-231": "open", "nib-232": "glass", "nib-233": "glass", "nib-241": "open", "nib-242": "glass",
  "nib-243": "glass", "nib-244": "open", "nib-246": "open", "nib-247": "open", "nib-248": "slats", "nib-249": "slats", "nib-260": "panels",
  "nib-261": "glass", "nib-238": "shutter", "nib-239": "shutter", "nib-226": "glass", "nib-227": "glass", "nib-234": "open", "nib-307": "glass",
  "nib-308": "glass", "nib-026": "glass", "nib-255": "glass", "nib-037": "glass", "nib-091": "open",
};
const FASHION_MINT = new Set(["nib-229", "nib-230", "nib-231", "nib-232", "nib-233", "nib-243", "nib-244", "nib-246", "nib-247", "nib-248", "nib-249", "nib-260", "nib-261", "nib-226", "nib-227", "nib-234", "nib-307", "nib-308", "nib-026", "nib-255", "nib-037", "nib-091", "nib-242", "nib-241", "nib-238", "nib-239"]);

const FOOD = ["#c8481e", "#d98a1e", "#2f7d4f", "#b02a3c", "#e0a020", "#3a3f45", "#8a3a22", "#1f5f8f", "#d65a2a"];
const DRINK = ["#7c5ac2", "#2a6f8f", "#c8481e", "#2f8a6a", "#3a3f45", "#b02a6c"];
const SHOP = ["#9ed3cd", "#d9d0c9", "#c9b8a2", "#3a3f45", "#e8d4a8", "#b5c8d8", "#a8b8a0"];
const BRAND = ["#4f8fd6", "#e8e4dc", "#d65a8c", "#2b2f36", "#9ed3cd", "#e0a020", "#6a5acd"];
const LOUNGE = ["#b05fbf", "#2b2230", "#d65a8c", "#6a3bd0"];
const ACCENT = ["#f0c018", "#e8621c", "#d6259e", "#2fa8a0", "#e8e4dc", "#c8102e", "#27405e"];

/** Wall and accent colours of a stall. */
export function stallColors(b: Building): Colors {
  const h = hashId(b.id);
  const photo = PHOTO[b.id];
  const off = OFFICIAL[b.id];
  let body: string, accent: string;
  if (photo) [body, accent] = photo;
  else if (off) { body = off[0]; accent = off[1] ?? ACCENT[h % ACCENT.length]; }
  else {
    const pool = b.categorie === "f" ? FOOD : b.categorie === "b" ? DRINK : b.categorie === "s" ? SHOP : b.categorie === "r" ? BRAND : b.categorie === "l" ? LOUNGE : SHOP;
    body = pool[(h >>> 3) % pool.length];
    accent = ACCENT[(h >>> 7) % ACCENT.length];
    if (FASHION_MINT.has(b.id)) { body = b.id === "nib-242" || b.id === "nib-241" || b.id === "nib-238" || b.id === "nib-239" ? "#23272c" : "#9ed3cd"; if (b.id === "nib-242") accent = "#d52e8a"; }
    if (accent === body) accent = ACCENT[((h >>> 7) + 1) % ACCENT.length];
  }
  return { body, accent, roof: shade(body, -0.55) };
}

export const isDark = (c: string) => {
  const n = parseInt(c.slice(1), 16);
  return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) < 80;
};

/** Container colours of technical / storage units. */
export const TECH = ["#59636b", "#46525e", "#6b6f63", "#4f5a52", "#7a7f85", "#3f4a58"];
