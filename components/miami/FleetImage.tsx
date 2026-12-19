"use client";

import Image from "next/image";
import { memo, useCallback, useState } from "react";
import type { MiamiCar } from "@/lib/miami/catalog";
import styles from "./Collection.module.css";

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
  const [loaded, setLoaded] = useState("");
  const ready = useCallback(() => setLoaded(photo), [photo]);
  // Next Image resets img.src when its error handler changes.
  const retry = useCallback(() => {
    if (original === photo) setFailed(photo);
    else setOriginal(photo);
  }, [original, photo]);
  if (failed === photo) return <span className="dx-photo-unavailable">Photo unavailable</span>;
  return (
    <>
      {"sizes" in size && loaded !== photo && (
        <span aria-hidden="true" className={styles.photoLoading} key={photo} />
      )}
      <Image
        src={photo}
        alt={alt}
        priority={priority}
        {...("sizes" in size ? { fill: true, sizes: size.sizes } : size)}
        unoptimized={original === photo}
        onLoad={"sizes" in size ? ready : undefined}
        onError={retry}
      />
    </>
  );
});
