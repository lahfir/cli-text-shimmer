export type RGB = {
  r: number;
  g: number;
  b: number;
};

const HEX_RGB = /^#?(?<hex>[0-9a-f]{6})$/i;

const COLOR_KEYWORDS: Record<string, string> = {
  black: "000000",
  white: "ffffff",
  red: "ff0000",
  green: "00ff00",
  blue: "0000ff",
  yellow: "ffff00",
  cyan: "00ffff",
  magenta: "ff00ff",
  orange: "ffa500",
  purple: "800080",
  violet: "8a2be2",
  pink: "ffc0cb",
  teal: "008080",
  lime: "32cd32",
  indigo: "4b0082",
  brown: "a52a2a",
  gray: "808080",
  grey: "808080",
  "lightgray": "d3d3d3",
  "lightgrey": "d3d3d3",
  "darkgray": "a9a9a9",
  "darkgrey": "a9a9a9",
  maroon: "800000",
  navy: "000080",
  olive: "808000",
  silver: "c0c0c0",
  gold: "ffd700",
};

const fromHex = (hex: string): RGB => {
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
};

const clamp = (value: number, min: number, max: number): number => {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
};

export const parseColor = (input: string | RGB): RGB => {
  if (typeof input === "string") {
    const normalized = input.trim().toLowerCase();
    const sanitized = normalized.replace(/\s+/g, "");
    const keyword = COLOR_KEYWORDS[sanitized];
    if (keyword) {
      return fromHex(keyword);
    }

    const match = sanitized.match(HEX_RGB);
    if (!match?.groups?.hex) {
      throw new Error(`Unsupported color format: ${input}`);
    }
    const hex = match.groups.hex;
    return fromHex(hex);
  }

  return {
    r: clamp(Math.round(input.r), 0, 255),
    g: clamp(Math.round(input.g), 0, 255),
    b: clamp(Math.round(input.b), 0, 255),
  };
};

export const mixColors = (from: RGB, to: RGB, factor: number): RGB => {
  const t = clamp(factor, 0, 1);
  return {
    r: Math.round(from.r + (to.r - from.r) * t),
    g: Math.round(from.g + (to.g - from.g) * t),
    b: Math.round(from.b + (to.b - from.b) * t),
  };
};

export const formatAnsiForeground = (color: RGB): string => {
  return `\u001b[38;2;${color.r};${color.g};${color.b}m`;
};

export const resetAnsi = "\u001b[0m";
