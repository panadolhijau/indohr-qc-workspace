import { useEffect, useRef, useState } from 'react';
import type JSZip from 'jszip';
import { readEntryBlob } from './readEntry';
import type { InventoryEntry } from '../../types';

interface PreviewState {
  url?: string;
  loading: boolean;
  error?: string;
}

/**
 * Lazily reads one archive entry's bytes and exposes an object URL, only
 * while the component using this hook is mounted and `enabled` is true.
 * The object URL is revoked on cleanup so previews do not leak memory when
 * the operator moves on to other slots.
 */
export function useEntryPreview(zip: JSZip | undefined, entry: InventoryEntry | undefined, enabled: boolean): PreviewState {
  const [state, setState] = useState<PreviewState>({ loading: false });
  const urlRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;

    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = undefined;
    }

    if (!enabled || !zip || !entry) {
      setState({ loading: false });
      return;
    }

    setState({ loading: true });

    readEntryBlob(zip, entry.path, entry.extension)
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        setState({ loading: false, url });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setState({ loading: false, error: err.message || 'Could not load preview.' });
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zip, entry?.id, enabled]);

  useEffect(() => {
    return () => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
      }
    };
  }, []);

  return state;
}
