import { useEffect, useState } from 'react';
import { readImageDimensions } from './readEntry';

/**
 * Reads pixel dimensions for an already-loaded image preview URL. This is
 * the only "image quality" signal this release implements beyond basic
 * decodability -- see spec section 7. It never judges photo correctness.
 */
export function useImageDimensions(url: string | undefined): { width: number; height: number } | undefined {
  const [dims, setDims] = useState<{ width: number; height: number } | undefined>();

  useEffect(() => {
    setDims(undefined);
    if (!url) return;
    let cancelled = false;
    readImageDimensions(url)
      .then((d) => {
        if (!cancelled) setDims(d);
      })
      .catch(() => {
        if (!cancelled) setDims(undefined);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  return dims;
}

/** Below this, a photo is likely a thumbnail-sized or corrupted capture rather than a usable evidence photo. */
export const SMALL_IMAGE_THRESHOLD_PX = 400;

export function isUnusuallySmall(dims: { width: number; height: number } | undefined): boolean {
  if (!dims) return false;
  return dims.width < SMALL_IMAGE_THRESHOLD_PX || dims.height < SMALL_IMAGE_THRESHOLD_PX;
}
