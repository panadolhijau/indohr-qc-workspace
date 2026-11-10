import type { AnalyzeErrorCode, ImageAnalysis } from '../../../shared/vision';

export type AiRecord =
  | { status: 'ok'; analysis: ImageAnalysis; fromCache: boolean }
  | { status: 'failed'; error: { code: AnalyzeErrorCode | 'preprocess'; message: string; retryable: boolean } };

export type AiRecordMap = Record<string, AiRecord>;
