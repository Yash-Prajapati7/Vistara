import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { SERVER_STRINGS } from '../constants/serverStrings.js';
import { ALLOWED_MODEL_IDS, MODEL_CONFIG } from '../constants/modelConfig.js';

const imageAttachmentSchema = z.object({
  id: z.string().optional(),
  name: z.string().default(SERVER_STRINGS.DEFAULT_SPECIMEN_NAME),
  url: z.string().optional(),
  data: z.string().optional(),
  mimeType: z.string().optional(),
}).optional();

const videoAttachmentSchema = z.object({
  id: z.string().optional(),
  name: z.string().default(SERVER_STRINGS.DEFAULT_VIDEO_NAME),
  url: z.string().optional(),
  data: z.string().optional(),
  mimeType: z.string().optional(),
  sizeBytes: z.number().optional(),
  durationSeconds: z.number().optional(),
}).optional();

const chatRequestSchema = z.object({
  sessionId: z.string().optional(),
  userId: z.string().optional(),
  prompt: z
    .string()
    .min(1, SERVER_STRINGS.ERR_MISSING_PROMPT)
    .transform((val) => val.slice(0, MODEL_CONFIG.MAX_PROMPT_LENGTH)),
  responseLanguage: z.string().optional(),
  image: imageAttachmentSchema,
  video: videoAttachmentSchema,
  modelId: z.enum(ALLOWED_MODEL_IDS, {
    errorMap: () => ({ message: SERVER_STRINGS.ERR_INVALID_MODEL_ID }),
  }).optional(),
  isVoiceInput: z.boolean().optional(),
});

const translationRequestSchema = z.object({
  sessionId: z.string().optional(),
  userId: z.string().optional(),
  content: z.string().min(1, SERVER_STRINGS.ERR_MISSING_TRANSLATION_PARAMS),
  targetLanguage: z.string().min(1, SERVER_STRINGS.ERR_MISSING_TRANSLATION_PARAMS),
  targetLanguageCode: z.string().optional(),
});

const voiceTranscribeRequestSchema = z.object({
  audioData: z.string().min(1, SERVER_STRINGS.ERR_MISSING_AUDIO),
  mimeType: z.string().optional(),
});

/**
 * Creates a request body validation middleware for a Zod schema.
 */
function createRequestValidator<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errorDetails = result.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
      res.status(400).json({
        error: SERVER_STRINGS.ERR_INVALID_PAYLOAD,
        details: errorDetails,
      });
      return;
    }

    req.body = result.data;
    next();
  };
}

/**
 * Validates incoming chat/diagnostic requests against schema.
 */
export const validateChatRequest = createRequestValidator(chatRequestSchema);

/**
 * Validates incoming translation requests against schema.
 */
export const validateTranslationRequest = createRequestValidator(translationRequestSchema);

/**
 * Validates incoming voice transcription and enhancement requests against schema.
 */
export const validateVoiceTranscribeRequest = createRequestValidator(voiceTranscribeRequestSchema);
