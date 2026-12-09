import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { UI_STRINGS } from '../../constants/uiStrings';
import { WebkitWindow } from '../../types/chat';

interface AudioWaveformProps {
  stream: MediaStream | null;
  isRecording: boolean;
  elapsedSeconds: number;
  onCancel: () => void;
}

const BAR_COUNT = 20;
const WAVEFORM_HEIGHT_CLASSES = [
  'h-1.5',
  'h-2',
  'h-3',
  'h-4',
  'h-5',
  'h-6',
  'h-7',
] as const;

/**
 * Formats elapsed recording seconds as mm:ss.
 */
function formatRecordingTime(totalSeconds: number): string {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, UI_STRINGS.PAD_ZERO);
  const secs = String(totalSeconds % 60).padStart(2, UI_STRINGS.PAD_ZERO);
  return `${mins}:${secs}`;
}

/**
 * Renders an editorial live audio waveform bar visualizer using Web Audio API frequency data
 * mapped onto discrete Tailwind CSS height utilities.
 */
export const AudioWaveform: React.FC<AudioWaveformProps> = ({
  stream,
  isRecording,
  elapsedSeconds,
  onCancel,
}) => {
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0));

  useEffect(() => {
    if (!isRecording) {
      setLevels(Array(BAR_COUNT).fill(0));
      return;
    }

    let animationFrameId: number | null = null;
    let fallbackIntervalId: number | null = null;
    let audioContext: AudioContext | null = null;
    let sourceNode: MediaStreamAudioSourceNode | null = null;
    let lastUpdateMs = 0;

    const startFallbackPulse = () => {
      let tick = 0;
      fallbackIntervalId = window.setInterval(() => {
        tick += 1;
        setLevels(
          Array.from({ length: BAR_COUNT }, (_, idx) => {
            const wave = Math.abs(Math.sin((tick + idx) * 0.45));
            return Math.min(WAVEFORM_HEIGHT_CLASSES.length - 1, Math.round(wave * 4));
          })
        );
      }, 90);
    };

    const AudioCtx =
      window.AudioContext || (window as WebkitWindow).webkitAudioContext;

    if (stream && AudioCtx) {
      try {
        audioContext = new AudioCtx();
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;

        sourceNode = audioContext.createMediaStreamSource(stream);
        sourceNode.connect(analyser);

        const frequencyData = new Uint8Array(analyser.frequencyBinCount);
        const maxLevelIndex = WAVEFORM_HEIGHT_CLASSES.length - 1;

        const sampleFrame = (timestamp: number) => {
          if (timestamp - lastUpdateMs >= 48) {
            lastUpdateMs = timestamp;
            analyser.getByteFrequencyData(frequencyData);

            const nextLevels = Array.from({ length: BAR_COUNT }, (_, barIdx) => {
              const binIdx = Math.min(
                frequencyData.length - 1,
                Math.floor((barIdx / BAR_COUNT) * Math.min(frequencyData.length, 24))
              );
              const normalized = frequencyData[binIdx] / 255;
              const idleFloor = barIdx % 3 === 0 ? 0.12 : 0.04;
              const scaled = Math.max(idleFloor, normalized);
              return Math.min(maxLevelIndex, Math.round(scaled * maxLevelIndex));
            });

            setLevels(nextLevels);
          }
          animationFrameId = window.requestAnimationFrame(sampleFrame);
        };

        animationFrameId = window.requestAnimationFrame(sampleFrame);
      } catch {
        startFallbackPulse();
      }
    } else {
      startFallbackPulse();
    }

    return () => {
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
      }
      if (fallbackIntervalId !== null) {
        window.clearInterval(fallbackIntervalId);
      }
      sourceNode?.disconnect();
      if (audioContext && audioContext.state !== UI_STRINGS.AUDIO_CONTEXT_STATE_CLOSED) {
        audioContext.close().catch(() => {});
      }
    };
  }, [stream, isRecording]);

  if (!isRecording) {
    return null;
  }

  return (
    <div className="mb-2.5 flex items-center justify-between gap-3 rounded-2xl border border-hairline dark:border-white/10 bg-canvas-soft dark:bg-surface-dark px-3.5 py-2 animate-fade-in">
      {/* Left: Recording Status */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <span className="w-2 h-2 rounded-full bg-semantic-error animate-pulse" />
        <span className="text-xs font-medium text-ink dark:text-on-dark">
          {UI_STRINGS.VOICE_RECORDING_ACTIVE}
        </span>
      </div>

      {/* Center: Live Audio Waveform Bars */}
      <div
        className="flex items-center justify-center gap-1 h-7 flex-1 min-w-0 overflow-hidden"
        aria-hidden="true"
      >
        {levels.map((level, idx) => (
          <span
            key={idx}
            className={`w-1 rounded-pill bg-ink/80 dark:bg-white/85 transition-all duration-75 ${WAVEFORM_HEIGHT_CLASSES[level]}`}
          />
        ))}
      </div>

      {/* Right: Elapsed Timer & Cancel Button */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <span className="font-mono text-xs text-muted dark:text-muted-soft tabular-nums">
          {formatRecordingTime(elapsedSeconds)} / {formatRecordingTime(UI_STRINGS.MAX_VOICE_DURATION_SECONDS)}
        </span>
        <button
          type="button"
          onClick={onCancel}
          title={UI_STRINGS.VOICE_CANCEL}
          aria-label={UI_STRINGS.VOICE_CANCEL}
          className="w-6 h-6 rounded-full flex items-center justify-center text-muted dark:text-muted-soft hover:text-ink dark:hover:text-on-dark hover:bg-surface-strong dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X size={14} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
};
