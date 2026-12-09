import { Response } from 'express';
import { SERVER_STRINGS } from '../constants/serverStrings.js';
import { MODEL_CONFIG } from '../constants/modelConfig.js';
import { transcribeVoiceAudio } from './aiService.js';
import { VoiceTranscribeResponsePayload } from '../types/api.js';
import { logger } from '../utils/logger.js';

export interface ProcessVoiceTranscriptionOptions {
  res: Response;
  audioData: string;
}

export class VoiceTranscriptionService {
  private isNumber(value: unknown): value is number {
    return typeof value === SERVER_STRINGS.TYPEOF_NUMBER;
  }

  /**
   * Extracts exact audio duration in seconds from a RIFF/WAVE header, or returns null
   * if the buffer is not a WAV container.
   */
  private extractWavDurationSeconds(audioBuffer: Buffer): number | null {
    if (audioBuffer.byteLength < 12) {
      return null;
    }

    const riffId = audioBuffer.toString(SERVER_STRINGS.ASCII_ENCODING, 0, 4);
    const waveFormat = audioBuffer.toString(SERVER_STRINGS.ASCII_ENCODING, 8, 12);
    if (
      riffId !== SERVER_STRINGS.WAV_RIFF_CHUNK_ID ||
      waveFormat !== SERVER_STRINGS.WAV_WAVE_FORMAT
    ) {
      return null;
    }

    let offset = 12;
    let byteRate = 0;
    let dataSize = -1;

    while (offset + 8 <= audioBuffer.byteLength) {
      const chunkId = audioBuffer.toString(SERVER_STRINGS.ASCII_ENCODING, offset, offset + 4);
      const chunkSize = audioBuffer.readUInt32LE(offset + 4);

      if (chunkId === SERVER_STRINGS.WAV_FMT_SUBCHUNK_ID && offset + 20 <= audioBuffer.byteLength) {
        byteRate = audioBuffer.readUInt32LE(offset + 16);
      } else if (chunkId === SERVER_STRINGS.WAV_DATA_SUBCHUNK_ID) {
        dataSize = Math.min(chunkSize, audioBuffer.byteLength - (offset + 8));
        break;
      }

      offset += 8 + chunkSize + (chunkSize % 2);
    }

    if (byteRate > 0 && dataSize >= 0) {
      return dataSize / byteRate;
    }

    return null;
  }

  /**
   * Decodes an incoming base64 audio recording, enforces size and duration boundaries,
   * and returns only the raw speech-to-text transcript to the client.
   */
  public async processVoiceTranscription({
    res,
    audioData,
  }: ProcessVoiceTranscriptionOptions): Promise<void> {
    const abortController = new AbortController();
    const onResClose = () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    };
    res.on(SERVER_STRINGS.EVENT_CLOSE, onResClose);

    try {
      const cleanBase64 = audioData.replace(
        SERVER_STRINGS.BASE64_DATA_URL_PREFIX_REGEX,
        SERVER_STRINGS.EMPTY_STRING
      );
      const audioBuffer = Buffer.from(cleanBase64, SERVER_STRINGS.BASE64_ENCODING);

      if (audioBuffer.byteLength === 0) {
        res.status(400).json({ error: SERVER_STRINGS.ERR_MISSING_AUDIO });
        return;
      }

      if (audioBuffer.byteLength > MODEL_CONFIG.STT_MAX_AUDIO_BYTES) {
        res.status(413).json({ error: SERVER_STRINGS.ERR_AUDIO_TOO_LARGE });
        return;
      }

      const wavDurationSeconds = this.extractWavDurationSeconds(audioBuffer);
      if (
        wavDurationSeconds !== null &&
        wavDurationSeconds > MODEL_CONFIG.STT_MAX_AUDIO_DURATION_SECONDS
      ) {
        res.status(413).json({ error: SERVER_STRINGS.ERR_AUDIO_TOO_LONG });
        return;
      }

      const transcription = await transcribeVoiceAudio({
        audioBuffer,
        abortSignal: abortController.signal,
      });

      if (
        this.isNumber(transcription.durationInSeconds) &&
        transcription.durationInSeconds > MODEL_CONFIG.STT_MAX_AUDIO_DURATION_SECONDS
      ) {
        res.status(413).json({ error: SERVER_STRINGS.ERR_AUDIO_TOO_LONG });
        return;
      }

      if (!transcription.text) {
        res.status(422).json({ error: SERVER_STRINGS.ERR_EMPTY_TRANSCRIPT });
        return;
      }

      const responsePayload: VoiceTranscribeResponsePayload = {
        status: SERVER_STRINGS.STATUS_SUCCESS,
        transcript: transcription.text.slice(0, MODEL_CONFIG.MAX_PROMPT_LENGTH),
        language: transcription.language,
        durationInSeconds: transcription.durationInSeconds,
      };

      res.status(200).json(responsePayload);
    } catch (error: unknown) {
      if (abortController.signal.aborted) {
        return;
      }
      logger.error(SERVER_STRINGS.ERR_TRANSCRIPTION_FAILED, {
        message: error instanceof Error ? error.message : String(error),
        cause: error instanceof Error ? error.cause : undefined,
      });
      res.status(500).json({
        error: SERVER_STRINGS.ERR_TRANSCRIPTION_FAILED,
        message: error instanceof Error ? error.message : SERVER_STRINGS.ERR_TRANSCRIPTION_FAILED,
      });
    } finally {
      res.off(SERVER_STRINGS.EVENT_CLOSE, onResClose);
    }
  }
}

export const voiceTranscriptionService = new VoiceTranscriptionService();
