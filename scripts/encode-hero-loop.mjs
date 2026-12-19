#!/usr/bin/env node
// Offline only. Run node scripts/encode-hero-loop.mjs with FFmpeg (x264, libaom,
// libwebp) and the approved motion study and master in the parent workspace.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const site = resolve(import.meta.dirname, "..");
const output = join(site, "public/media/v4");
const study = resolve(site, "../output/hero-motion");
const square = join(study, "mclaren-return-loop.mp4");
const landscape = resolve(site, "../assets/conversion-upgrade/masters/hero-camera-orbit-4k.mp4");
const timeMap = readFileSync(join(study, "return-loop.csv"), "utf8")
  .trim().split("\n").slice(1).map(row => Number(row.split(",")[2]));
const fps = 24;
assert.equal(timeMap.length, 18 * fps);
timeMap.forEach((frame, i) => {
  assert(frame >= 0 && frame <= 144 && frame === timeMap[(timeMap.length - i) % timeMap.length]);
  if (i >= 8 * fps && i <= 10 * fps) assert.equal(frame, 144);
});

const work = mkdtempSync(join(tmpdir(), "driveexotiq-loop-"));
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { maxBuffer: 512 * 1024 ** 2 });

// Keep the full landscape composition. Use the same fractional source frames
// as the square study, including its gentle stops before changing direction.
function renderLandscape() {
  const size = 1920 * 1080 * 3 / 2;
  const source = ffmpeg("-i", landscape, "-vf", "scale=1920:1080:flags=lanczos",
    "-frames:v", "145", "-pix_fmt", "yuv420p", "-f", "rawvideo", "-");
  assert.equal(source.length, 145 * size);
  const raw = join(work, "desktop.yuv");
  const fd = openSync(raw, "w");
  const blend = Buffer.alloc(size);
  try {
    for (const frame of timeMap) {
      const a = Math.floor(frame) * size;
      const b = Math.ceil(frame) * size;
      const w = Math.round((frame % 1) * 1024);
      if (!w) {
        writeFileSync(fd, source.subarray(a, a + size));
        continue;
      }
      for (let i = 0; i < size; i++) {
        blend[i] = (source[a + i] * (1024 - w) + source[b + i] * w + 512) >> 10;
      }
      writeFileSync(fd, blend);
    }
  } finally {
    closeSync(fd);
  }
  return ["-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", "1920x1080", "-framerate", String(fps), "-i", raw];
}

function encode(input, name, bitrate) {
  const args = [...input, "-an", "-c:v", "libx264", "-preset", "slow", "-threads", "4",
    "-b:v", bitrate, "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_trc", "bt709",
    "-color_primaries", "bt709", "-g", "96", "-passlogfile", join(work, name)];
  ffmpeg(...args, "-pass", "1", "-f", "null", "-");
  ffmpeg(...args, "-pass", "2", "-movflags", "+faststart", join(output, name + ".mp4"));
}

try {
  mkdirSync(output, { recursive: true });
  for (const width of [540, 720, 1080]) {
    const base = join(output, "hero-square-" + width);
    const scale = "scale=" + width + ":" + width + ":flags=lanczos";
    const first = ["-i", square, "-frames:v", "1"];
    ffmpeg(...first, "-vf", scale, "-c:v", "libaom-av1", "-still-picture", "1",
      "-crf", "24", "-cpu-used", "4", base + ".avif");
    ffmpeg(...first, "-vf", scale, "-c:v", "libwebp", "-quality", "86", base + ".webp");
  }
  encode(["-i", square], "hero-square-1080", "985k");
  encode(["-i", square, "-vf", "scale=720:720:flags=lanczos"], "hero-square-720", "640k");
  encode(renderLandscape(), "hero-landscape-1080", "1940k");
} finally {
  rmSync(work, { recursive: true, force: true });
}
