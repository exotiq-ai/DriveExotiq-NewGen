// Optional asset refresh. Keep existing WebP originals for sharing and fallbacks.
// Run with the project's installed sharp, then review the generated derivatives.
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const variants = JSON.parse(await readFile(new URL("../lib/editorial-media.json", import.meta.url)));
const root = new URL("../public/", import.meta.url);
const output = new URL("media/editorial/", root);
await mkdir(output, { recursive: true });

for (const [path, widths] of Object.entries(variants)) {
  const file = await readFile(new URL(path.slice(1), root));
  const name = path.split("/").pop().replace(/\.webp$/, "");
  const image = sharp(file);
  const { width } = await image.metadata();
  if (width !== widths.at(-1)) throw new Error("Verify the original width of " + path);
  for (const size of widths) {
    const quality = size <= 750 ? 42 : 48;
    const target = new URL(name + "-" + size + ".avif", output);
    await image.clone().resize({ width: size, withoutEnlargement: true })
      .avif({ quality, effort: 5 }).toFile(fileURLToPath(target));
  }
}
