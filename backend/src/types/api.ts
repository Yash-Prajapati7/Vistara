import { DiagnosticData, ImageAttachmentPayload, VideoAttachmentPayload } from './pathology.js';
import { SupportedModelId } from '../constants/modelConfig.js';

/**
 * API request and response payload types for Vistara.
 */
export interface ChatRequestBody {
  sessionId?: string;
  userId?: string;
  prompt: string;
  responseLanguage?: string;
  image?: ImageAttachmentPayload;
  video?: VideoAttachmentPayload;
  modelId?: SupportedModelId;
  isVoiceInput?: boolean;
}

export interface TranslationRequestBody {
  sessionId?: string;
  userId?: string;
  content: string;
  targetLanguage: string;
  targetLanguageCode?: string;
}

export interface GenerateTitleRequestBody {
  sessionId?: string;
  prompt?: string;
  hasImage?: boolean;
  hasVideo?: boolean;
  userId?: string;
}

export interface VoiceTranscribeRequestBody {
  audioData: string;
  mimeType?: string;
}

export interface VoiceTranscribeResponsePayload {
  status: string;
  transcript: string;
  language?: string;
  durationInSeconds?: number;
}

export interface HealthResponsePayload {
  status: string;
  database: string;
  timestamp: string;
  model: string;
  uptimeSeconds: number;
  environment: string;
}

export interface SessionInfoPayload {
  sessionId: string;
  prompts: string[];
  hasLastResponse: boolean;
  lastDiagnosticData: DiagnosticData | null;
  createdAt: string;
  updatedAt: string;
}

export interface SSEMessagePayload {
  type: 'text-delta' | 'thinking-delta' | 'diagnostic-data' | 'done' | 'error';
  text?: string;
  diagnosticData?: DiagnosticData;
  markdownReport?: string;
  sessionId?: string;
  error?: string;
}
