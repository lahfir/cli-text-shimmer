import { formatAnsiForeground, mixColors, parseColor, resetAnsi, type RGB } from "./color";

export type EasingName = "linear" | "ease-in-out" | "ease-out";

export interface ShimmerOptions {
  palette?: Array<string | RGB>;
  highlightWidth?: number;
  frames?: number;
  easing?: EasingName;
  baseColor?: string | RGB | null;
  plain?: boolean;
  bold?: boolean;
}

export interface AnimationOptions extends ShimmerOptions {
  speed?: number;
  loop?: boolean;
  iterations?: number;
}


interface ResolvedShimmerOptions {
  palette: RGB[];
  highlightWidth: number;
  frames: number;
  easing: EasingName;
  baseColor?: RGB;
  plain: boolean;
  bold: boolean;
}
const DEFAULT_PALETTE: RGB[] = [
  parseColor("#3b82f6"),
  parseColor("#ec4899"),
  parseColor("#fbbf24"),
];

const ease = (mode: EasingName, value: number): number => {
  switch (mode) {
    case "ease-in-out":
      return value < 0.5
        ? 4 * value * value * value
        : 1 - Math.pow(-2 * value + 2, 3) / 2;
    case "ease-out":
      return 1 - Math.pow(1 - value, 3);
    default:
      return value;
  }
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const smoothStep = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

const samplePalette = (palette: RGB[], position: number): RGB => {
  if (palette.length === 0) {
    return parseColor("#ffffff");
  }
  if (palette.length === 1) {
    return palette[0];
  }
  const t = clamp01(position);
  const scaled = t * (palette.length - 1);
  const index = Math.floor(scaled);
  const nextIndex = Math.min(index + 1, palette.length - 1);
  const localT = scaled - index;
  return mixColors(palette[index]!, palette[nextIndex]!, localT);
};

const resolveOptions = (
  text: string,
  options: ShimmerOptions = {}
): ResolvedShimmerOptions => {
  const tokens = Array.from(text);
  const highlightWidth = Math.max(options.highlightWidth ?? Math.ceil(tokens.length * 0.3), 2);
  const frames = Math.max(options.frames ?? tokens.length + highlightWidth * 2, 1);
  const paletteInput: Array<string | RGB> = options.palette ?? DEFAULT_PALETTE;
  const palette: RGB[] = paletteInput.map((entry) => parseColor(entry));
  const easing = options.easing ?? "ease-in-out";
  const baseColor = options.baseColor === null ? undefined : parseColor(options.baseColor ?? "#9ca3af");
  const plain = options.plain ?? false;
  const bold = options.bold ?? false;
  return { palette, highlightWidth, frames, easing, baseColor, plain, bold };
};

export class ShimmerSequence {
  private readonly tokens: string[];
  private readonly options: ResolvedShimmerOptions;

  constructor(private readonly text: string, options: ShimmerOptions = {}) {
    this.tokens = Array.from(text);
    this.options = resolveOptions(text, options);
  }

  get frameCount(): number {
    return this.options.frames;
  }

  frameAt(index: number): string {
    const { frames } = this.options;
    const normalizedIndex = ((index % frames) + frames) % frames;
    return this.renderFrame(normalizedIndex);
  }

  *[Symbol.iterator](): IterableIterator<string> {
    for (let index = 0; index < this.options.frames; index += 1) {
      yield this.frameAt(index);
    }
  }

  private renderFrame(frame: number): string {
    const { highlightWidth, palette, easing, baseColor, plain, bold } = this.options;
    if (plain) {
      if (bold) {
        return "\u001b[1m" + this.text + resetAnsi;
      }
      return this.text;
    }

    const center = frame - highlightWidth;
    const stylePrefix = bold ? "\u001b[1m" : "";
    let result = stylePrefix;
    for (let index = 0; index < this.tokens.length; index += 1) {
      const char = this.tokens[index]!;

      if (char === "\n") {
        result += resetAnsi + "\n" + stylePrefix;
        continue;
      }

      const distance = Math.abs(index - center);
      const normalized = clamp01(1 - distance / highlightWidth);
      if (normalized <= 0) {
        if (baseColor) {
          result += formatAnsiForeground(baseColor) + char;
        } else {
          result += char;
        }
        continue;
      }

      const softened = smoothStep(normalized);
      const intensity = ease(easing, softened);
      const color = samplePalette(palette, intensity);
      const finalColor = baseColor ? mixColors(baseColor, color, intensity) : color;
      result += formatAnsiForeground(finalColor) + char;
    }

    return result + resetAnsi;
  }
}

export const createShimmerSequence = (
  text: string,
  options: ShimmerOptions = {}
): ShimmerSequence => new ShimmerSequence(text, options);

export const createShimmerFrames = (
  text: string,
  options: ShimmerOptions = {}
): string[] => {
  const sequence = createShimmerSequence(text, options);
  return Array.from(sequence);
};

export const animateToStream = async (
  stream: NodeJS.WriteStream,
  text: string,
  options: AnimationOptions = {}
): Promise<void> => {
  const { speed = 80, loop = true, iterations } = options;
  const sequence = createShimmerSequence(text, options);
  const maxIterations = iterations ?? (loop ? Infinity : 1);
  const lineCount = Math.max(text.split(/\r?\n/).length, 1);
  let iteration = 0;
  let isFirstFrame = true;

  stream.write("\u001b[?25l");

  const writeFrame = (frameIndex: number) => {
    const frame = sequence.frameAt(frameIndex);
    if (!isFirstFrame) {
      stream.write(`\u001b[${lineCount - 1}F`);
    } else {
      isFirstFrame = false;
    }
    stream.write("\u001b[0G");
    stream.write("\u001b[0J");
    stream.write(frame);
  };

  return new Promise((resolve) => {
    let frameIndex = 0;
    const timer = setInterval(() => {
      writeFrame(frameIndex);
      frameIndex = (frameIndex + 1) % sequence.frameCount;
      if (frameIndex === 0) {
        iteration += 1;
        if (iteration >= maxIterations) {
          clearInterval(timer);
          stream.write(resetAnsi + "\u001b[?25h");
          resolve();
        }
      }
    }, speed);
  });
};
