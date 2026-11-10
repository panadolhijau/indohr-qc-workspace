import { ImageAnalysisSchema, PROMPT_VERSION, TAXONOMY_VERSION, type ImageAnalysis } from '../../../shared/vision';
import { STORAGE_NS } from '../review/persistence';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
const CACHE_KEY = `${STORAGE_NS}:ai-cache`;
const MAX_ENTRIES = 3000;

/** Analysis results are valid only for the same image bytes AND the same analysis configuration. */
export function configKey(model: string, maxEdge: number): string {
  return [model, TAXONOMY_VERSION, PROMPT_VERSION, `e${maxEdge}`].join('|');
}
export function contentKey(entry: { crc32: number; size: number }): string {
  return `${(entry.crc32 >>> 0).toString(16)}-${entry.size}`;
}

/** Small persistent cache so re-uploading the same photos does not re-bill the provider. Every cached value is re-validated on read. */
export class AnalysisCache {
  private map: Record<string, ImageAnalysis> = {};
  private order: string[] = [];
  constructor(private storage: StorageLike | undefined = typeof window !== 'undefined' ? window.localStorage : undefined) {
    try {
      const raw = this.storage?.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { order: string[]; map: Record<string, unknown> };
        for (const k of parsed.order ?? []) {
          const v = ImageAnalysisSchema.safeParse(parsed.map?.[k]);
          if (v.success) {
            this.map[k] = v.data;
            this.order.push(k);
          }
        }
      }
    } catch {
      this.map = {};
      this.order = [];
    }
  }
  get(content: string, cfg: string): ImageAnalysis | undefined {
    return this.map[`${cfg}#${content}`];
  }
  set(content: string, cfg: string, value: ImageAnalysis): void {
    const k = `${cfg}#${content}`;
    if (!(k in this.map)) this.order.push(k);
    this.map[k] = value;
    while (this.order.length > MAX_ENTRIES) delete this.map[this.order.shift()!];
    try {
      this.storage?.setItem(CACHE_KEY, JSON.stringify({ order: this.order, map: this.map }));
    } catch {
      /* cache is best-effort */
    }
  }
}
