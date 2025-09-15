import { describe, expect, it } from "bun:test";
import { Buffer } from "node:buffer";
import { Writable } from "node:stream";
import { animateToStream, createShimmerFrames, createShimmerSequence } from "../src";
import { parseColor } from "../src/color";

const ansiRegex = /\u001b\[[0-9;?]*[A-Za-z]/g;

class MemoryStream extends Writable {
  public chunks: string[] = [];

  override _write(chunk: any, _: string, callback: (error?: Error | null) => void): void {
    this.chunks.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    callback();
  }

  toString(): string {
    return this.chunks.join("");
  }
}

describe("createShimmerSequence", () => {
  it("produces the expected number of frames by default", () => {
    const sequence = createShimmerSequence("Glow", { highlightWidth: 4 });
    expect(sequence.frameCount).toBe(12);
    const frames = Array.from(sequence);
    expect(frames).toHaveLength(12);
  });

  it("embeds ANSI escape codes in frames", () => {
    const frames = createShimmerFrames("Hi", { highlightWidth: 3 });
    expect(frames[0]).toMatch(ansiRegex);
  });

  it("supports plain text output", () => {
    const frames = createShimmerFrames("Plain", { plain: true });
    for (const frame of frames) {
      expect(frame.replace(ansiRegex, "")).toBe("Plain");
      expect(frame).toBe("Plain");
    }
  });

  it("honors custom palettes", () => {
    const frames = createShimmerFrames("A", { palette: ["#000000", "#ffffff"], frames: 2, highlightWidth: 2 });
    expect(frames[0]).not.toBe(frames[1]);
  });

  it("supports bold styling", () => {
    const sequence = createShimmerSequence("Hi", { bold: true, plain: true });
    const frame = sequence.frameAt(0);
    expect(frame.startsWith("\u001b[1m")).toBe(true);
    expect(frame.endsWith("\u001b[0m")).toBe(true);
  });

  it("blends softly into the base color for smoother edges", () => {
    const sequence = createShimmerSequence("Glow", {
      highlightWidth: 4,
      frames: 12,
      palette: ["white"],
      baseColor: "black",
    });
    const frame = sequence.frameAt(6);
    const matches = [...frame.matchAll(/\u001b\[38;2;(\d+);(\d+);(\d+)m/g)];
    expect(matches.length).toBeGreaterThan(0);
    const uniqueReds = new Set(matches.map((match) => Number.parseInt(match[1]!, 10)));
    expect(uniqueReds.size).toBeGreaterThan(2);
  });
});

describe("parseColor", () => {
  it("accepts common colour names", () => {
    expect(parseColor("red")).toEqual({ r: 255, g: 0, b: 0 });
    expect(parseColor("Light Gray")).toEqual({ r: 211, g: 211, b: 211 });
  });
});

describe("animateToStream", () => {
  it("writes animated frames and restores the cursor", async () => {
    const stream = new MemoryStream();
    await animateToStream(stream as unknown as NodeJS.WriteStream, "Hi", {
      speed: 1,
      loop: false,
      iterations: 1,
      highlightWidth: 3,
    });
    const output = stream.toString();
    const plain = output.replace(ansiRegex, "");
    expect(plain).toContain("Hi");
    expect(output).toContain("\u001b[?25h");
  });
});
