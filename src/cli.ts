#!/usr/bin/env bun
import { Buffer } from "node:buffer";
import { animateToStream, createShimmerSequence, type AnimationOptions } from "./index";

interface ParsedArgs {
  text?: string;
  options: (AnimationOptions & { static?: boolean });
  showHelp?: boolean;
  showVersion?: boolean;
}

const HELP = `text-shimmer <text> [options]

Options:
  --frames <number>        Total frames for the shimmer loop (default: text length + padding)
  --width <number>         Highlight width controlling the shimmer spread
  --speed <ms>             Delay between frames in milliseconds (default: 80)
  --palette <a,b,c>        Comma-separated colors (hex or names like "red") for the shimmer gradient
  --base <color>           Base color outside of the highlight (hex or name)
  --bold                   Render output in bold weight
  --plain                  Disable ANSI coloring for plain text output
  --once                   Run only a single loop and exit
  --iterations <count>     Run a fixed number of shimmering loops
  --static                 Print a single shimmer frame instead of animating
  --help                   Display this message
  --version                Display package version

Examples:
  text-shimmer "Hello"
  text-shimmer --palette "#ff00ff,#ffffff,#00ffff" "Bun + Shimmer"
  echo "Pipeline" | text-shimmer --static --width 10 --speed 40
`;

const parseNumber = (value: string, label: string): number => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Expected ${label} to be a number, received: ${value}`);
  }
  return parsed;
};

const parseArgs = (argv: string[]): ParsedArgs => {
  const result: ParsedArgs = {
    options: {},
  };

  const values: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]!;
    switch (token) {
      case "--help":
      case "-h":
        result.showHelp = true;
        break;
      case "--version":
      case "-v":
        result.showVersion = true;
        break;
      case "--frames": {
        const value = argv[++index];
        if (!value) {
          throw new Error("--frames expects a value");
        }
        result.options.frames = parseNumber(value, "frames");
        break;
      }
      case "--width": {
        const value = argv[++index];
        if (!value) {
          throw new Error("--width expects a value");
        }
        result.options.highlightWidth = parseNumber(value, "width");
        break;
      }
      case "--speed": {
        const value = argv[++index];
        if (!value) {
          throw new Error("--speed expects a value");
        }
        result.options.speed = parseNumber(value, "speed");
        break;
      }
      case "--palette": {
        const value = argv[++index];
        if (!value) {
          throw new Error("--palette expects a comma-separated list of colors");
        }
        result.options.palette = value.split(",").map((entry) => entry.trim()).filter(Boolean);
        break;
      }
      case "--base": {
        const value = argv[++index];
        if (!value) {
          throw new Error("--base expects a color value");
        }
        result.options.baseColor = value.trim();
        break;
      }
      case "--bold":
        result.options.bold = true;
        break;
      case "--plain":
        result.options.plain = true;
        break;
      case "--once":
        result.options.loop = false;
        break;
      case "--iterations": {
        const value = argv[++index];
        if (!value) {
          throw new Error("--iterations expects a value");
        }
        result.options.iterations = parseNumber(value, "iterations");
        result.options.loop = false;
        break;
      }
      case "--static":
        result.options.static = true;
        break;
      default:
        if (token.startsWith("-")) {
          throw new Error(`Unknown option: ${token}`);
        }
        values.push(token);
    }
  }

  if (values.length > 0) {
    result.text = values.join(" ");
  }

  return result;
};

const readFromStdin = async (): Promise<string | undefined> => {
  if (process.stdin.isTTY) {
    return undefined;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.from(chunk));
  }
  const input = Buffer.concat(chunks).toString("utf8").trimEnd();
  return input.length === 0 ? undefined : input;
};

const restoreCursor = () => {
  process.stdout.write("\u001b[?25h");
};

const main = async () => {
  try {
    const parsed = parseArgs(process.argv.slice(2));

    if (parsed.showHelp) {
      console.log(HELP);
      return;
    }

    if (parsed.showVersion) {
      const pkg = await import("../package.json", { assert: { type: "json" } });
      console.log(pkg.default.version);
      return;
    }

    let text = parsed.text;
    if (!text) {
      text = await readFromStdin();
    }

    if (!text) {
      console.error("No text provided. Pass text as an argument or pipe input.");
      process.exitCode = 1;
      return;
    }

    const { static: isStatic, ...shimmerOptions } = parsed.options;

    if (isStatic) {
      const sequence = createShimmerSequence(text, shimmerOptions);
      process.stdout.write(sequence.frameAt(0) + "\n");
      return;
    }

    const loop = shimmerOptions.loop ?? true;
    if (!loop && !shimmerOptions.iterations) {
      shimmerOptions.iterations = 1;
    }

    const handleInterrupt = () => {
      restoreCursor();
      process.exit();
    };

    process.on("SIGINT", handleInterrupt);
    await animateToStream(process.stdout, text, shimmerOptions);
    process.off("SIGINT", handleInterrupt);
    restoreCursor();
    process.stdout.write("\n");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    restoreCursor();
    console.error(message);
    process.exitCode = 1;
  }
};

await main();
