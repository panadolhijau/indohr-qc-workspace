/**
 * Shared vision contract used by BOTH the browser app and the server-side
 * endpoint. One source of truth for what an "image analysis" looks like.
 *
 * IMPORTANT SEMANTICS
 * - Categories describe what is VISIBLE in the image (e.g. "a tower",
 *   "an ID card"), not whether the photo is acceptable QC evidence.
 * - A score is the model's own relative confidence that the category
 *   applies. It is NOT a compliance verdict and NOT calibrated
 *   probability.
 * - The model is allowed (and instructed) to say "unclear". Failing to
 *   classify is a valid, honest outcome; fabricating one is not.
 */
import { z } from 'zod';

/** Bump when the taxonomy or prompt changes meaningfully, so cached results are not reused across incompatible versions. */
export const TAXONOMY_VERSION = 'tax-1';
export const PROMPT_VERSION = 'prompt-1';

export const VISUAL_CATEGORIES = [
  'tower_overview', // lattice/monopole tower structure seen as a whole
  'site_surroundings', // general view of the site, rooftop, access, surroundings
  'bbu_unit', // baseband unit / BBU cabinet or rack
  'mcb_breaker_panel', // MCB / circuit-breaker / DC distribution panel
  'cpri_cables', // CPRI / fibre jumpers, cable labels at BBU
  'power_supply_unit', // outdoor power supply / rectifier / APRA-type unit
  'equipment_pole_overview', // equipment mounted on a pole, overall equipment view
  'router_cabinet_closed',
  'router_cabinet_open',
  'antenna_overview', // antenna(s) mounted on the tower/pole
  'antenna_serial_label', // close-up of antenna serial / type label
  'antenna_height_measurement', // measuring tape / marker showing antenna height
  'rru_unit', // remote radio unit mounted
  'rru_bracket', // RRU mounting bracket close-up
  'rru_serial_label', // close-up of RRU / module serial label
  'azimuth_or_compass_reading', // compass, or visible azimuth value/heading reading
  'tilt_or_mechanical_reading', // tilt meter / mechanical tilt reading
  'grounding_cables', // grounding / earthing cables, bars, clamps
  'gps_unit', // GPS antenna/device or GPS reading
  'delivery_note_document', // delivery note / packing list / material list
  'map_or_screenshot', // map, Google Earth, or generic screenshot
  'spreadsheet_screenshot', // table/spreadsheet screenshot
  'person_id_or_certificate', // ID card, training card, licence, certificate
  'ppe_or_safety_document', // PPE, safety form, HSE paperwork
  'other_site_photo', // a site photo that fits none of the above
  'not_installation_evidence', // clearly unrelated (selfie, random scene, etc.)
  'unclear', // cannot tell (dark, blurry, cropped, ambiguous)
] as const;

export type VisualCategory = (typeof VISUAL_CATEGORIES)[number];

export const CategoryScoreSchema = z.object({
  category: z.enum(VISUAL_CATEGORIES),
  score: z.number().min(0).max(1),
  reason: z.string().max(240),
});

export const ImageAnalysisSchema = z.object({
  /** One or two plain sentences describing what is visible. */
  description: z.string().max(500),
  /** Up to 4 most plausible categories, highest score first. Empty only if nothing applies. */
  categories: z.array(CategoryScoreSchema).max(4),
  /** Legible text/labels seen in the image (e.g. "Sector 2", site ID in a watermark). Verbatim only; do not guess. */
  visibleText: z.array(z.string().max(120)).max(12),
  /** Sector 1/2/3 ONLY if a label/text in the image makes it explicit; otherwise null. */
  sectorHint: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
  /** Values read from a camera-app watermark overlay, if one is clearly legible; otherwise nulls. */
  watermark: z
    .object({
      siteId: z.string().max(60).nullable(),
      azimuthDegrees: z.number().min(0).max(360).nullable(),
    })
    .nullable(),
  /** Why this image may be unreliable or ambiguous (blur, glare, cropped...). Null if no concern. */
  uncertainty: z.string().max(300).nullable(),
});

export type ImageAnalysis = z.infer<typeof ImageAnalysisSchema>;

// ---- Request / response over the wire ----

export const AnalyzeRequestSchema = z.object({
  /** Opaque id chosen by the client; the server never receives file names or paths. */
  imageId: z.string().min(1).max(100),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  /** Base64 image bytes WITHOUT data: prefix. Size is also capped by the server. */
  dataBase64: z.string().min(16),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export type AnalyzeErrorCode =
  | 'not_configured' // server has no API key / token misconfigured
  | 'unauthorized' // missing/incorrect access token
  | 'auth_failed' // provider rejected the API key
  | 'rate_limited' // provider 429
  | 'provider_unavailable' // provider 5xx / overloaded
  | 'bad_request' // request rejected (invalid image, schema, etc.)
  | 'malformed_response' // provider answered, but not in the expected structure
  | 'timeout'
  | 'network'
  | 'payload_too_large'
  | 'internal';

export interface AnalyzeUsage {
  inputTokens: number;
  outputTokens: number;
}

export type AnalyzeResponse =
  | { ok: true; analysis: ImageAnalysis; usage: AnalyzeUsage; model: string }
  | { ok: false; error: { code: AnalyzeErrorCode; message: string; retryAfterMs?: number; retryable: boolean } };

export interface StatusResponse {
  /** True only if an API key is present on the SERVER. The key itself is never exposed. */
  configured: boolean;
  provider: string;
  model: string;
  /** True if the server requires an access token (x-qc-token) for analysis calls. */
  tokenRequired: boolean;
  /** Human-readable reason AI analysis is unavailable, if it is. */
  unavailableReason?: string;
  version: string;
}
