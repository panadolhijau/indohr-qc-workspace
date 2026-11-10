import { useEffect, useRef, useState } from 'react';
import type JSZip from 'jszip';
import { ImageOff } from 'lucide-react';
import type { InventoryEntry } from '../types';
import { useEntryPreview } from '../lib/zip/useEntryPreview';

interface Props {
  zip: JSZip | undefined;
  entry: InventoryEntry;
  size?: number;
  className?: string;
}

/**
 * Thumbnail that only starts reading its archive entry once it has
 * scrolled into the viewport, so opening a gallery of 100+ images does not
 * decompress all of them at once.
 */
export function LazyThumb({ zip, entry, size = 44, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '150px' }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const { url, loading, error } = useEntryPreview(zip, entry, visible);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        width: size,
        height: size,
        borderRadius: 4,
        background: 'var(--surface-sunken)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      {error ? (
        <ImageOff size={14} color="var(--text-tertiary)" />
      ) : url ? (
        <img src={url} alt={entry.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : loading ? (
        <div
          className="spin"
          style={{ width: 12, height: 12, border: '2px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%' }}
        />
      ) : null}
    </div>
  );
}
