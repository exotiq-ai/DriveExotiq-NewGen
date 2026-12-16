import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const files = JSON.parse(await readFile(new URL("../lib/editorial-media.json", import.meta.url)));

test("editorial AVIF variants match their width descriptors, aspect ratio and mobile budgets", async () => {
  const names = new Set();
  for (const [path, widths] of Object.entries(files)) {
    const source = await sharp(await readFile(new URL("../public" + path, import.meta.url))).metadata();
    assert.equal(widths.at(-1), source.width);
    assert.deepEqual(widths, [...new Set(widths)].sort((a, b) => a - b));
    const stem = path.split("/").pop().replace(/\.webp$/, "");
    assert.ok(!names.has(stem));
    names.add(stem);
    for (const width of widths) {
      const file = new URL("../public/media/editorial/" + stem + "-" + width + ".avif", import.meta.url);
      const buf = await readFile(file);
      const image = await sharp(buf).metadata();
      assert.equal(image.compression, "av1");
      assert.equal(image.width, width);
      assert.ok(Math.abs(image.height - source.height * width / source.width) <= 1);
      if (width <= 750) assert.ok(buf.length < 64 * 1024, stem + " mobile budget");
    }
  }
});
