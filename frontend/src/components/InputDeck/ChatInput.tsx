import React, { useRef, useEffect, useState, useCallback } from 'react';
import { AlertCircle, ArrowUp, Image as ImageIcon, Loader2, Mic, Square, X } from 'lucide-react';
import axios from 'axios';
import { ImageAttachment, VideoAttachment } from '../../types/chat';
import { ImagePreview } from './ImagePreview';
import { VideoPreview } from './VideoPreview';
import { AudioWaveform } from './AudioWaveform';
import { UI_STRINGS } from '../../constants/uiStrings';
import { chatService } from '../../services/chatService';
import { extractBackendErrorMessage } from '../../utils/apiError';
import { convertAudioBlobToWav } from '../../utils/audioUtils';

interface ChatInputProps {
  onSendMessage: (
    text: string,
    image?: ImageAttachment,
    video?: VideoAttachment,
    isVoiceInput?: boolean
  ) => void;
  disabled?: boolean;
  isStreaming?: boolean;
  onStopStreaming?: () => void;
}

export const ChatInput: React.FC<ChatInputProps> = ({
  onSendMessage,
  disabled = false,
  isStreaming = false,
  onStopStreaming,
}) => {
  const [text, setText] = useState<string>(UI_STRINGS.EMPTY_STRING);
  const [isVoiceInput, setIsVoiceInput] = useState(false);
  const [stagedImage, setStagedImage] = useState<ImageAttachment | undefined>(undefined);
  const [stagedVideo, setStagedVideo] = useState<VideoAttachment | undefined>(undefined);
  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [activeAudioStream, setActiveAudioStream] = useState<MediaStream | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== UI_STRINGS.TYPEOF_UNDEFINED && window.innerWidth < UI_STRINGS.MOBILE_BREAKPOINT_PX
  );

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const voiceAbortRef = useRef<AbortController | null>(null);
  const isVoiceCanceledRef = useRef<boolean>(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < UI_STRINGS.MOBILE_BREAKPOINT_PX);
    };
    window.addEventListener(UI_STRINGS.EVENT_RESIZE, handleResize);
    return () => window.removeEventListener(UI_STRINGS.EVENT_RESIZE, handleResize);
  }, []);

  // Auto-resize textarea height
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = UI_STRINGS.STYLE_HEIGHT_AUTO;
      const scrollHeight = textareaRef.current.scrollHeight;
      textareaRef.current.style.height = `${Math.min(scrollHeight, 160)}px`;
    }
  }, [text]);

  const cleanupRecordingResources = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setActiveAudioStream(null);
    setIsRecording(false);
    setRecordingSeconds(0);
  }, []);

  // Cleanup active voice recording or in-flight transcription request on unmount
  useEffect(() => {
    return () => {
      isVoiceCanceledRef.current = true;
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== UI_STRINGS.MEDIA_RECORDER_STATE_INACTIVE
      ) {
        mediaRecorderRef.current.stop();
      }
      cleanupRecordingResources();
      voiceAbortRef.current?.abort();
    };
  }, [cleanupRecordingResources]);

  const stopRecording = useCallback((cancel: boolean = false) => {
    isVoiceCanceledRef.current = cancel;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== UI_STRINGS.MEDIA_RECORDER_STATE_INACTIVE
    ) {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecordingResources();
    }
  }, [cleanupRecordingResources]);

  useEffect(() => {
    if (isRecording && recordingSeconds >= UI_STRINGS.MAX_VOICE_DURATION_SECONDS) {
      stopRecording(false);
    }
  }, [isRecording, recordingSeconds, stopRecording]);

  const processRecordedAudio = useCallback(
    async (audioBlob: Blob, mimeType: string) => {
      if (audioBlob.size === 0) {
        setVoiceError(UI_STRINGS.VOICE_ERR_EMPTY);
        return;
      }

      setIsProcessingVoice(true);
      setVoiceError(null);

      try {
        const wavBlob = await convertAudioBlobToWav(audioBlob);
        const audioDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error(UI_STRINGS.VOICE_ERR_FAILED));
          reader.readAsDataURL(wavBlob);
        });

        voiceAbortRef.current?.abort();
        const controller = new AbortController();
        voiceAbortRef.current = controller;

        const result = await chatService.transcribeVoice({
          audioDataUrl,
          mimeType: wavBlob.type || mimeType,
          signal: controller.signal,
        });

        const transcriptText = (result.transcript || UI_STRINGS.EMPTY_STRING).trim();
        if (!transcriptText) {
          setVoiceError(UI_STRINGS.VOICE_ERR_EMPTY);
          return;
        }

        setText((prev) => {
          const trimmedPrev = prev.trim();
          const combined = trimmedPrev
            ? `${trimmedPrev}${UI_STRINGS.SPACE_SEPARATOR}${transcriptText}`
            : transcriptText;
          return combined.slice(0, UI_STRINGS.MAX_PROMPT_LENGTH);
        });
        setIsVoiceInput(true);
        textareaRef.current?.focus();
      } catch (error: unknown) {
        if (axios.isCancel(error)) {
          return;
        }
        setVoiceError(extractBackendErrorMessage(error));
      } finally {
        voiceAbortRef.current = null;
        setIsProcessingVoice(false);
      }
    },
    []
  );

  const startRecording = async () => {
    if (disabled || isProcessingVoice) {
      return;
    }

    setVoiceError(null);

    if (
      typeof navigator === UI_STRINGS.TYPEOF_UNDEFINED ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === UI_STRINGS.TYPEOF_UNDEFINED
    ) {
      setVoiceError(UI_STRINGS.VOICE_ERR_UNSUPPORTED);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const selectedMimeType =
        UI_STRINGS.VOICE_MIME_CANDIDATES.find((candidate) =>
          MediaRecorder.isTypeSupported(candidate)
        ) || UI_STRINGS.VOICE_FALLBACK_MIME;

      const recorder = selectedMimeType
        ? new MediaRecorder(stream, { mimeType: selectedMimeType })
        : new MediaRecorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      isVoiceCanceledRef.current = false;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || selectedMimeType;
        const chunks = [...audioChunksRef.current];
        audioChunksRef.current = [];
        cleanupRecordingResources();

        if (!isVoiceCanceledRef.current && chunks.length > 0) {
          const audioBlob = new Blob(chunks, { type: mimeType });
          void processRecordedAudio(audioBlob, mimeType);
        }
      };

      recorder.start(250);
      setActiveAudioStream(stream);
      setIsRecording(true);
      setRecordingSeconds(0);

      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      cleanupRecordingResources();
      setVoiceError(UI_STRINGS.VOICE_ERR_PERMISSION);
    }
  };

  const handleVoiceToggle = () => {
    if (isRecording) {
      stopRecording(false);
    } else {
      void startRecording();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
    // Reset file input value so same file can be re-uploaded if desired
    e.target.value = UI_STRINGS.EMPTY_STRING;
  };

  const processFile = (file: File) => {
    if (file.size > UI_STRINGS.MAX_FILE_SIZE_BYTES) {
      alert(UI_STRINGS.ERR_FILE_TOO_LARGE);
      return;
    }

    const sizeInKB = Math.round(file.size / 1024);
    const sizeFormatted = sizeInKB > 1024 ? `${(sizeInKB / 1024).toFixed(1)} MB` : `${sizeInKB} KB`;

    if (file.type.startsWith(UI_STRINGS.FILE_PREFIX_IMAGE)) {
      const reader = new FileReader();
      reader.onload = (loadEvt) => {
        const resultUrl = loadEvt.target?.result as string;
        setStagedImage({
          id: `${UI_STRINGS.PREFIX_TURN_IMAGE}${Date.now()}`,
          name: file.name,
          url: resultUrl,
          sizeFormatted,
        });
        setStagedVideo(undefined);
      };
      reader.readAsDataURL(file);
    } else if (file.type.startsWith(UI_STRINGS.FILE_PREFIX_VIDEO)) {
      const reader = new FileReader();
      reader.onload = (loadEvt) => {
        const resultUrl = loadEvt.target?.result as string;
        setStagedVideo({
          id: `${UI_STRINGS.PREFIX_TURN_VIDEO}${Date.now()}`,
          name: file.name,
          url: resultUrl,
          sizeFormatted,
          mimeType: file.type || UI_STRINGS.HTTP_MIME_MP4,
        });
        setStagedImage(undefined);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (
      file &&
      (file.type.startsWith(UI_STRINGS.FILE_PREFIX_IMAGE) ||
        file.type.startsWith(UI_STRINGS.FILE_PREFIX_VIDEO))
    ) {
      processFile(file);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === UI_STRINGS.KEY_ENTER && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming) {
        handleSubmit();
      }
    }
  };

  const handleSubmit = () => {
    if ((text.trim() || stagedImage || stagedVideo) && !disabled) {
      onSendMessage(text.trim(), stagedImage, stagedVideo, isVoiceInput);
      setText(UI_STRINGS.EMPTY_STRING);
      setIsVoiceInput(false);
      setStagedImage(undefined);
      setStagedVideo(undefined);
      if (textareaRef.current) {
        textareaRef.current.style.height = UI_STRINGS.STYLE_HEIGHT_AUTO;
      }
    }
  };

  const canSubmit =
    (text.trim().length > 0 || !!stagedImage || !!stagedVideo) &&
    !disabled &&
    !isRecording &&
    !isProcessingVoice;

  return (
    <div
      className="w-full max-w-[760px] mx-auto px-5 pb-4 relative z-10"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag & Drop Visual Indicator Overlay */}
      {isDragging && (
        <div className="absolute inset-x-5 inset-y-0 pb-4 bg-surface-strong/90 dark:bg-surface-dark-elevated/95 border-2 border-dashed border-ink dark:border-white/40 rounded-3xl flex items-center justify-center gap-2 text-ink dark:text-on-dark font-medium text-sm z-30 backdrop-blur-sm animate-fade-in">
          <ImageIcon size={20} />
          <span>{UI_STRINGS.DRAG_IMAGE_ACTIVE}</span>
        </div>
      )}

      {/* Hidden File Input for Media Upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept={UI_STRINGS.ACCEPT_MEDIA_TYPES}
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Main Input Card */}
      <div className="bg-surface-card dark:bg-surface-dark-elevated border border-hairline dark:border-white/10 rounded-3xl p-3.5 sm:px-4 sm:py-3 shadow-soft transition-all duration-150 focus-within:border-hairline-strong dark:focus-within:border-white/25">
        {/* Staged Image Preview Badge */}
        {stagedImage && (
          <ImagePreview
            image={stagedImage}
            onRemove={() => setStagedImage(undefined)}
          />
        )}

        {/* Staged Video Preview Badge */}
        {stagedVideo && (
          <VideoPreview
            video={stagedVideo}
            onRemove={() => setStagedVideo(undefined)}
          />
        )}

        {/* Live Audio Waveform Visualizer */}
        <AudioWaveform
          stream={activeAudioStream}
          isRecording={isRecording}
          elapsedSeconds={recordingSeconds}
          onCancel={() => stopRecording(true)}
        />

        {/* Voice Transcription & Query Enhancement Status */}
        {isProcessingVoice && (
          <div className="mb-2.5 flex items-center gap-2 rounded-2xl border border-hairline dark:border-white/10 bg-canvas-soft dark:bg-surface-dark px-3.5 py-2 text-xs text-muted dark:text-muted-soft animate-fade-in">
            <Loader2 size={14} className="animate-spin text-ink dark:text-on-dark flex-shrink-0" />
            <span>{UI_STRINGS.VOICE_PROCESSING}</span>
          </div>
        )}

        {/* Voice Input Error Banner */}
        {voiceError && (
          <div className="mb-2.5 flex items-center justify-between gap-2 rounded-2xl border border-semantic-error/25 bg-red-500/5 px-3.5 py-2 text-xs text-semantic-error animate-fade-in">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle size={14} className="flex-shrink-0" />
              <span className="truncate">{voiceError}</span>
            </div>
            <button
              type="button"
              onClick={() => setVoiceError(null)}
              title={UI_STRINGS.VOICE_DISMISS_ERROR}
              aria-label={UI_STRINGS.VOICE_DISMISS_ERROR}
              className="p-0.5 rounded-full hover:bg-red-500/10 cursor-pointer flex-shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Text Input Row */}
        <div className="flex items-end gap-2">
          {/* Dedicated Media Upload Icon Button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title={UI_STRINGS.ATTACH_MEDIA}
            aria-label={UI_STRINGS.ATTACH_MEDIA}
            className="w-9 h-9 rounded-full bg-canvas-soft dark:bg-surface-dark border border-hairline dark:border-white/10 text-ink dark:text-on-dark flex items-center justify-center cursor-pointer flex-shrink-0 transition-all duration-150 hover:bg-surface-strong dark:hover:bg-white/10 active:scale-95"
          >
            <ImageIcon size={17} strokeWidth={1.8} />
          </button>

          {/* Multiline expanding textarea */}
          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={UI_STRINGS.MAX_PROMPT_LENGTH}
            value={text}
            onChange={(e) => {
              const nextValue = e.target.value;
              setText(nextValue);
              if (!nextValue.trim()) {
                setIsVoiceInput(false);
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              isMobile
                ? UI_STRINGS.INPUT_PLACEHOLDER_MOBILE
                : UI_STRINGS.INPUT_PLACEHOLDER
            }
            aria-label={
              isMobile
                ? UI_STRINGS.INPUT_PLACEHOLDER_MOBILE
                : UI_STRINGS.INPUT_PLACEHOLDER
            }
            disabled={disabled}
            className="flex-1 resize-none border-0 bg-transparent text-[15px] font-body text-ink dark:text-on-dark leading-normal py-1.5 px-1 max-h-40 outline-none tracking-wide placeholder:text-muted dark:placeholder:text-muted-soft"
          />

          {/* Right Action Tools: Mic + Send Button */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {/* Mic / Voice dictation button */}
            <button
              type="button"
              onClick={handleVoiceToggle}
              disabled={disabled || isProcessingVoice}
              title={isRecording ? UI_STRINGS.VOICE_INPUT_STOP : UI_STRINGS.VOICE_INPUT}
              aria-label={isRecording ? UI_STRINGS.VOICE_INPUT_STOP : UI_STRINGS.VOICE_INPUT}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                disabled || isProcessingVoice
                  ? 'text-muted-soft dark:text-white/20 cursor-not-allowed'
                  : isRecording
                    ? 'bg-red-500/15 text-semantic-error cursor-pointer hover:bg-red-500/20'
                    : 'text-muted dark:text-muted-soft hover:text-ink dark:hover:text-on-dark hover:bg-canvas-soft dark:hover:bg-white/10 cursor-pointer'
              }`}
            >
              {isProcessingVoice ? (
                <Loader2 size={17} strokeWidth={1.8} className="animate-spin" />
              ) : isRecording ? (
                <Square size={13} fill={UI_STRINGS.ICON_FILL_CURRENT} strokeWidth={2} />
              ) : (
                <Mic size={17} strokeWidth={1.8} />
              )}
            </button>

            {/* Primary Send / Stop Button */}
            {isStreaming && onStopStreaming ? (
              <button
                type="button"
                onClick={onStopStreaming}
                title={UI_STRINGS.STOP_GENERATION}
                aria-label={UI_STRINGS.STOP_GENERATION}
                className="w-9 h-9 rounded-full border-0 flex items-center justify-center bg-primary dark:bg-white text-on-primary dark:text-ink cursor-pointer hover:bg-primary-active dark:hover:bg-white/90 active:scale-95 shadow-subtle transition-all duration-150"
              >
                <Square size={13} fill={UI_STRINGS.ICON_FILL_CURRENT} strokeWidth={2} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!canSubmit}
                title={UI_STRINGS.SEND_MESSAGE}
                aria-label={UI_STRINGS.SEND_MESSAGE}
                className={`w-9 h-9 rounded-full border-0 flex items-center justify-center transition-all duration-150 ${
                  canSubmit
                    ? 'bg-primary dark:bg-white text-on-primary dark:text-ink cursor-pointer hover:bg-primary-active dark:hover:bg-white/90 active:scale-95 shadow-subtle'
                    : 'bg-hairline dark:bg-white/10 text-muted-soft dark:text-white/20 cursor-not-allowed'
                }`}
              >
                <ArrowUp size={18} strokeWidth={2.4} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Editorial Disclaimer Footer */}
      <div className="mt-2 text-center text-xs text-muted dark:text-muted-soft tracking-wide font-body">
        {UI_STRINGS.DISCLAIMER}
      </div>
    </div>
  );
};
