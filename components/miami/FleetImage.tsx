"use client";

import Image from "next/image";
import { memo, useCallback, useState } from "react";
import type { MiamiCar } from "@/lib/miami/catalog";

type Props = {
  car: Pick<MiamiCar, "image">;
  photo?: string;
  alt?: string;
  priority?: boolean;
} & ({ width: number; height: number } | { sizes: string });

// Appending a page or saving a favorite leaves existing photo props unchanged.
export const FleetImage = memo(function FleetImage({
  car, photo = car.image, alt = "", priority, ...size
}: Props) {
  const [failed, setFailed] = useState("");
  const [original, setOriginal] = useState("");
  // Next Image resets img.src when its error handler changes.
  const retry = useCallback(() => {
    if (original === photo) setFailed(photo);
    else setOriginal(photo);
  }, [original, photo]);
  if (failed === photo) return <span className="dx-photo-unavailable">Photo unavailable</span>;
  return (
    <Image
      src={photo}
      alt={alt}
      priority={priority}
      {...("sizes" in size ? { fill: true, sizes: size.sizes } : size)}
      unoptimized={original === photo}
      onError={retry}
    />
  );
});
