import Image, { type ImageProps } from "next/image";
import { preload } from "react-dom";
import variants from "@/lib/editorial-media.json";

type Props = Omit<ImageProps, "src" | "sizes" | "loading" | "fetchPriority" | "priority"> & {
  src: string;
  sizes: string;
  priority?: boolean;
};

// Only the fixed editorial archive uses these renditions. Keep changing fleet
// photography on its own path. A future story can fall back to Next Image.
export default function EditorialImage({ src, alt, sizes, priority = false, ...rest }: Props) {
  const widths = (variants as Record<string, number[]>)[src];
  if (!widths) return <Image {...rest} src={src} alt={alt} sizes={sizes} priority={priority} />;

  const stem = "/media/editorial/" + src.split("/").pop()!.replace(/\.webp$/, "");
  const url = (width: number) => stem + "-" + width + ".avif";
  const srcSet = widths.map((width) => url(width) + " " + width + "w").join(", ");
  // A priority Next Image inside <picture> would preload the fallback too.
  if (priority) preload(url(widths[0]), {
    as: "image", type: "image/avif", imageSrcSet: srcSet, imageSizes: sizes, fetchPriority: "high",
  });
  return (
    <picture>
      <source type="image/avif" srcSet={srcSet} sizes={sizes} />
      <Image {...rest} src={src} alt={alt} sizes={sizes}
        loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} />
    </picture>
  );
}
