// One colour per stage, the same in the programme, on the map and in the details. They keep clear of the crowd scale (lime,
// green, yellow, orange, red), so a stage never looks like a crowd, and stay apart for colour-blind eyes too (checked:
// OKLab distance of at least 10 between any two, also with protanopia and deuteranopia). The stage is always named as well.
import type { CSSProperties } from "react";

/** Mark on light, mark on dark, text on light, text on dark (4.5:1 or more on the card and on its own tint), and what is
    written on the mark itself, light and dark. */
const TONES: Record<string, string[]> = {
  "loc-a": ["#fc76a5", "#f56198", "#9c4966", "#f5679c", "#101014", "#101014"],
  "loc-b": ["#6736f5", "#6633f4", "#6334eb", "#9a78f8", "#FFFFFF", "#FFFFFF"],
  "loc-c": ["#803200", "#b16929", "#803200", "#c18754", "#FFFFFF", "#101014"],
  "loc-d": ["#262833", "#5f5f5f", "#262833", "#8f8f8f", "#FFFFFF", "#FFFFFF"],
  "exp-i": ["#5aaffd", "#0097fa", "#366998", "#0f9dfa", "#101014", "#101014"],
  "music-t": ["#0e1ea1", "#9ebef8", "#0e1ea1", "#9ebef8", "#FFFFFF", "#101014"],
  "music-r": ["#276067", "#48fcfc", "#276067", "#48fcfc", "#FFFFFF", "#101014"],
  "music-v": ["#ad57b3", "#9e2fa6", "#8e4793", "#bf76c4", "#FFFFFF", "#FFFFFF"],
  "music-s": ["#957b44", "#f2bc97", "#746035", "#f2bc97", "#101014", "#101014"],
};
const OTHER = TONES["loc-d"];

/** Put next to the class `st` (css/map.css), which picks the theme's pair: --s the mark, --st the text,
    --si what is written on the mark. */
export function stageVars(id: string): CSSProperties {
  const [sl, sd, tl, td, il, id2] = TONES[id] ?? OTHER;
  return { "--sl": sl, "--sd": sd, "--tl": tl, "--td": td, "--il": il, "--id": id2 };
}

/** The outline of the stages that have one on the official map (data/cameras/scene.json), in map pixels. */
export const OUTLINES: Record<string, string> = {
  "loc-a": "2368,1374 2367,1572 2215,1573 2217,1731 2800,1742 2805,1669 2813,1370",
  "loc-b": "3179,598 3138,655 3275,752 3315,694",
  "loc-c": "1688,620 1689,851 1867,851 1867,620",
  "loc-d": "2841,1234 2841,1301 2946,1300 2945,1233",
  "exp-i": "2911,1201 2911,1058 2871,1058 2871,1201",
  "music-s": "2217,625 2266,625 2266,597 2217,597",
};
/** The others are a circle around their pin. */
export const RING = 52;
