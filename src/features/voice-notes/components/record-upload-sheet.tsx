import * as React from 'react';
import {
  AlertCircle,
  Info,
  Mic,
  Reply,
  RotateCcw,
  Square,
  Upload,
} from 'lucide-react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { STORAGE_BUCKETS } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  createVoiceNoteMetadataSchema,
  validateVoiceNoteFile,
  type CreateVoiceNoteMetadataInput,
} from '@/schemas/voice-notes.schema';
import {
  formatAudioDuration,
  formatAudioFileSize,
  pickSupportedRecorderMime,
} from '@/features/voice-notes/utils/voice-notes-helpers';

export interface RecordUploadSheetProps {
  open: boolean;
  onClose: () => void;
  isUploading: boolean;
  onUpload: (file: File, metadata: CreateVoiceNoteMetadataInput) => Promise<void>;
  replyTo?: { noteId: string; title: string; recorderName: string } | null;
}

type CaptureTab = 'record' | 'upload';

function readAudioFileDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const cleanup = () => {
      URL.revokeObjectURL(url);
      audio.src = '';
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(null);
    };
    audio.src = url;
  });
}

export function RecordUploadSheet({
  open,
  onClose,
  isUploading,
  onUpload,
  replyTo,
}: RecordUploadSheetProps) {
  const [tab, setTab] = React.useState<CaptureTab>('record');
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [durationSec, setDurationSec] = React.useState<number | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // MediaRecorder state
  const [isRecording, setIsRecording] = React.useState(false);
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const [micError, setMicError] = React.useState<string | null>(null);

  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<number | null>(null);
  const startedAtRef = React.useRef<number>(0);

  const supportsRecording =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const stopTracksAndTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
  }, []);

  const clearAudioSelection = React.useCallback(() => {
    setSelectedFile(null);
    setDurationSec(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  React.useEffect(() => {
    if (!open) {
      stopTracksAndTimer();
      clearAudioSelection();
      setTitle('');
      setDescription('');
      setErrorMsg(null);
      setMicError(null);
      setRecordingSeconds(0);
      setTab(supportsRecording ? 'record' : 'upload');
    } else if (replyTo) {
      const cleanTitle = replyTo.title.replace(/^Re:\s*/i, '');
      setTitle(`Re: ${cleanTitle}`);
      setDescription(`In reply to "${replyTo.title}" from ${replyTo.recorderName}`);
    }
    return () => {
      stopTracksAndTimer();
    };
  }, [open, replyTo, stopTracksAndTimer, clearAudioSelection, supportsRecording]);

  // Revoke object URL on unmount
  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleStartRecording = async () => {
    setMicError(null);
    setErrorMsg(null);
    clearAudioSelection();

    const chosen = pickSupportedRecorderMime();
    if (!supportsRecording || !chosen) {
      setMicError('Audio recording is not supported in this browser. Switch to Upload file instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream, { mimeType: chosen.mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const elapsedSec = Math.max(1, (Date.now() - startedAtRef.current) / 1000);
        const baseMime = chosen.mimeType.split(';')[0] ?? 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: baseMime });
        const fileName = `voice-memo-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${chosen.ext}`;
        const recordedFile = new File([blob], fileName, { type: baseMime });

        const check = validateVoiceNoteFile(recordedFile);
        if (!check.valid) {
          setErrorMsg(check.message);
        } else {
          setSelectedFile(recordedFile);
          setDurationSec(elapsedSec);
          setPreviewUrl(URL.createObjectURL(recordedFile));
        }
        stopTracksAndTimer();
      };

      startedAtRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start();

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }, 500);
    } catch {
      stopTracksAndTimer();
      setMicError(
        'Microphone access was denied or unavailable. Allow microphone permission or upload an audio file instead.',
      );
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopTracksAndTimer();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    clearAudioSelection();
    const file = e.target.files?.[0];
    if (!file) return;

    const check = validateVoiceNoteFile(file);
    if (!check.valid) {
      setErrorMsg(check.message);
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
    const detected = await readAudioFileDuration(file);
    if (detected) setDurationSec(detected);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedFile) {
      setErrorMsg('Record a memo or select an audio file before saving.');
      return;
    }

    const fileCheck = validateVoiceNoteFile(selectedFile);
    if (!fileCheck.valid) {
      setErrorMsg(fileCheck.message);
      return;
    }

    const metadata: CreateVoiceNoteMetadataInput = {
      title,
      description,
      duration_seconds: durationSec,
    };

    const parsed = createVoiceNoteMetadataSchema.safeParse(metadata);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Review the form fields.');
      return;
    }

    try {
      await onUpload(selectedFile, metadata);
      onClose();
    } catch {
      // Error toast displayed by hook
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        if (!isUploading && !isRecording) onClose();
      }}
      title="New voice note"
      description={`Private workspace audio (max ${STORAGE_BUCKETS['voice-notes'].maxLabel}).`}
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isUploading || isRecording}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="voice-note-upload-form"
            variant="primary"
            disabled={isUploading || isRecording || !selectedFile || !title.trim()}
          >
            {isUploading ? 'Uploading…' : 'Save voice note'}
          </Button>
        </div>
      }
    >
      <form
        id="voice-note-upload-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4"
      >
        {replyTo ? (
          <div className="flex items-center gap-2.5 rounded-sm bg-secondary px-3.5 py-2.5 text-[13px] border border-border">
            <Reply className="h-4 w-4 shrink-0 text-green-700 dark:text-green-300" aria-hidden="true" />
            <span className="text-muted-foreground truncate">
              Replying to <strong className="font-semibold text-foreground">{replyTo.title}</strong>{' '}
              <span className="text-faint">({replyTo.recorderName})</span>
            </span>
          </div>
        ) : null}

        {/* Honest manual-notes-only notice */}
        <div className="flex items-start gap-2.5 rounded-sm bg-secondary/70 px-3.5 py-2.5 text-[12px] text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-green-700 dark:text-green-300" aria-hidden="true" />
          <span>Manual notes only — automatic audio transcription is not enabled.</span>
        </div>

        {/* Capture mode tabs */}
        <div
          role="tablist"
          aria-label="Audio capture method"
          className="grid grid-cols-2 gap-2 rounded-full bg-secondary p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'record'}
            disabled={isRecording || isUploading}
            onClick={() => setTab('record')}
            className={cn(
              'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              tab === 'record'
                ? 'bg-card text-foreground shadow-card'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            <span>Record audio</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'upload'}
            disabled={isRecording || isUploading}
            onClick={() => setTab('upload')}
            className={cn(
              'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              tab === 'upload'
                ? 'bg-card text-foreground shadow-card'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload file</span>
          </button>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {/* Record Tab */}
        {tab === 'record' ? (
          <div className="rounded-md border border-border bg-secondary/35 p-4 text-center space-y-3">
            {micError ? (
              <p className="rounded-sm bg-pill-warn px-3 py-2 text-[12px] font-medium text-pill-warn-text">
                {micError}
              </p>
            ) : null}

            {!supportsRecording ? (
              <p className="text-meta text-muted-foreground">
                This browser does not support in-browser microphone recording. Use the Upload file
                tab instead.
              </p>
            ) : isRecording ? (
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 rounded-full bg-pill-danger px-3.5 py-1.5 text-[13px] font-semibold text-pill-danger-text tabular-nums">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse motion-reduce:animate-none"
                  />
                  <span>Recording · {formatAudioDuration(recordingSeconds) ?? '0:00'}</span>
                </div>
                <div>
                  <Button
                    variant="destructive"
                    onClick={handleStopRecording}
                    className="min-h-[44px]"
                  >
                    <Square className="h-4 w-4" aria-hidden="true" />
                    <span>Stop recording</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Button
                  variant="tinted"
                  onClick={() => void handleStartRecording()}
                  disabled={isUploading}
                  className="min-h-[44px]"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>{selectedFile ? 'Record again' : 'Start recording'}</span>
                </Button>
                <p className="text-[12px] text-faint">
                  Preview your memo before saving to the shared workspace.
                </p>
              </div>
            )}
          </div>
        ) : (
          /* Upload Tab */
          <div className="rounded-md border border-dashed border-border bg-secondary/30 p-4 space-y-2">
            <label
              htmlFor="voice-note-file-input"
              className="block text-[13px] font-semibold text-foreground"
            >
              Choose audio file (WEBM, OGG, MP3, M4A, WAV, AAC — max 25 MB)
            </label>
            <input
              id="voice-note-file-input"
              type="file"
              accept="audio/*"
              disabled={isUploading}
              onChange={(e) => void handleFileChange(e)}
              className="block w-full text-[13px] text-muted-foreground file:mr-3 file:min-h-[44px] file:rounded-full file:border-0 file:bg-accent file:px-4 file:text-[13px] file:font-semibold file:text-accent-foreground hover:file:bg-green-200/70 dark:hover:file:bg-green-500/25"
            />
          </div>
        )}

        {/* Audio Preview */}
        {selectedFile && previewUrl ? (
          <div className="rounded-sm border border-border bg-card p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="font-semibold text-foreground truncate">
                {selectedFile.name}
              </span>
              <div className="flex shrink-0 items-center gap-2 text-faint tabular-nums">
                {durationSec ? <span>{formatAudioDuration(durationSec)}</span> : null}
                <span>{formatAudioFileSize(selectedFile.size)}</span>
                <button
                  type="button"
                  onClick={clearAudioSelection}
                  disabled={isUploading}
                  className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>
            </div>
            <audio controls src={previewUrl} className="w-full h-10" />
          </div>
        ) : null}

        {/* Manual Title & Notes */}
        <div>
          <label htmlFor="voice-note-title" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Title
          </label>
          <Input
            id="voice-note-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. BlockEdge client call recap"
            maxLength={200}
            required
          />
        </div>

        <div>
          <label htmlFor="voice-note-notes" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Manual notes / key takeaways (optional)
          </label>
          <textarea
            id="voice-note-notes"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jot down action items, timestamps, or client promises mentioned in this audio…"
            className="w-full rounded-sm border border-input bg-card px-3.5 py-2.5 text-body text-foreground placeholder:text-faint focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </form>
    </ModalSheet>
  );
}
