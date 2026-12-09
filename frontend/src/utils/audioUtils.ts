import { UI_STRINGS } from '../constants/uiStrings';
import { WebkitWindow } from '../types/chat';

const TARGET_SAMPLE_RATE = 16000;
const MONO_CHANNELS = 1;
const BITS_PER_SAMPLE = 16;
const BYTES_PER_SAMPLE = BITS_PER_SAMPLE / 8;
const WAV_HEADER_BYTES = 44;

const RIFF_CHUNK_ID = 'RIFF';
const WAVE_FORMAT = 'WAVE';
const FMT_SUBCHUNK_ID = 'fmt ';
const DATA_SUBCHUNK_ID = 'data';

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Encodes a mono Float32 PCM buffer into a 16-bit little-endian WAV Blob.
 */
function encodeMonoPcmToWav(samples: Float32Array, sampleRate: number): Blob {
  const dataByteLength = samples.length * BYTES_PER_SAMPLE;
  const buffer = new ArrayBuffer(WAV_HEADER_BYTES + dataByteLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, RIFF_CHUNK_ID);
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, WAVE_FORMAT);
  writeAscii(view, 12, FMT_SUBCHUNK_ID);
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // Linear PCM format
  view.setUint16(22, MONO_CHANNELS, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * MONO_CHANNELS * BYTES_PER_SAMPLE, true);
  view.setUint16(32, MONO_CHANNELS * BYTES_PER_SAMPLE, true);
  view.setUint16(34, BITS_PER_SAMPLE, true);
  writeAscii(view, 36, DATA_SUBCHUNK_ID);
  view.setUint32(40, dataByteLength, true);

  let offset = WAV_HEADER_BYTES;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += BYTES_PER_SAMPLE;
  }

  return new Blob([buffer], { type: UI_STRINGS.HTTP_MIME_WAV });
}

/**
 * Transcodes a recorded browser audio Blob (e.g., audio/webm) into a 16 kHz mono WAV Blob
 * required by downstream speech-to-text models.
 */
export async function convertAudioBlobToWav(audioBlob: Blob): Promise<Blob> {
  if (audioBlob.type === UI_STRINGS.HTTP_MIME_WAV) {
    return audioBlob;
  }

  const AudioCtx =
    window.AudioContext || (window as WebkitWindow).webkitAudioContext;

  if (!AudioCtx || typeof OfflineAudioContext === UI_STRINGS.TYPEOF_UNDEFINED) {
    return audioBlob;
  }

  const audioContext = new AudioCtx();
  try {
    const arrayBuffer = await audioBlob.arrayBuffer();
    const decodedBuffer = await audioContext.decodeAudioData(arrayBuffer);

    const cappedDuration = Math.min(
      decodedBuffer.duration,
      UI_STRINGS.MAX_VOICE_DURATION_SECONDS
    );
    const frameCount = Math.max(1, Math.ceil(cappedDuration * TARGET_SAMPLE_RATE));
    const offlineContext = new OfflineAudioContext(
      MONO_CHANNELS,
      frameCount,
      TARGET_SAMPLE_RATE
    );

    const source = offlineContext.createBufferSource();
    source.buffer = decodedBuffer;
    source.connect(offlineContext.destination);
    source.start(0);

    const renderedBuffer = await offlineContext.startRendering();
    const monoSamples = renderedBuffer.getChannelData(0);
    return encodeMonoPcmToWav(monoSamples, TARGET_SAMPLE_RATE);
  } finally {
    if (audioContext.state !== UI_STRINGS.AUDIO_CONTEXT_STATE_CLOSED) {
      audioContext.close().catch(() => {});
    }
  }
}
