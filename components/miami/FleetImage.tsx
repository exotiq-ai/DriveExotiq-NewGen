"use client";

import Image from "next/image";
import { useState } from "react";
import type { MiamiCar } from "@/lib/miami/catalog";

type Props = {
  car: Pick<MiamiCar, "image">;
  photo?: string;
  alt?: string;
  priority?: boolean;
} & ({ width: number; height: number } | { sizes: string });

export function FleetImage({ car, photo = car.image, alt = "", priority, ...size }: Props) {
  const [failed, setFailed] = useState("");
  const [original, setOriginal] = useState("");
  if (failed === photo) return <span className="dx-photo-unavailable">Photo unavailable</span>;
  return (
    <Image
      src={photo}
      alt={alt}
      priority={priority}
      {...("sizes" in size ? { fill: true, sizes: size.sizes } : size)}
      unoptimized={original === photo}
      onError={() => (original === photo ? setFailed(photo) : setOriginal(photo))}
    />
  );
}
