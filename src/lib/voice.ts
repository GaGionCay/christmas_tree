/** Voice-note helpers: format choice, microphone errors and timing. */
export const MAX_VOICE_SECONDS = 300;

/** AAC in MP4 plays on the most devices (including iPhones), so it is tried first. */
export const RECORDER_TYPES = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

/** undefined leaves the choice to the browser. */
export const pickRecorderType = (supported: (type: string) => boolean): string | undefined => RECORDER_TYPES.find(supported);

const BY_EXTENSION: Record<string, string> = { m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', webm: 'audio/webm', flac: 'audio/flac' };

/**
 * The bare audio/* type to store. Browsers may report none, a video/ container, or codec lists
 * (whose commas would break a data URL). null when it is not audio.
 */
export function audioType(reported: string, fileName = ''): string | null {
  const base = reported.split(';')[0].trim().toLowerCase();
  if (base.startsWith('audio/')) return base;
  if (base === 'video/webm' || base === 'video/mp4' || base === 'video/ogg') return base.replace('video/', 'audio/');
  if (base && base !== 'application/octet-stream' && base !== 'application/ogg') return null;
  return BY_EXTENSION[fileName.split('.').pop()?.toLowerCase() ?? ''] ?? null;
}

export type MicError = 'insecure' | 'unsupported' | 'denied' | 'no-mic' | 'busy' | 'failed';

/** Why recording cannot start, before even asking; null when it can. */
export function recordingBlocker(env: { secure: boolean; getUserMedia: boolean; recorder: boolean }): MicError | null {
  if (!env.secure) return 'insecure';
  return env.getUserMedia && env.recorder ? null : 'unsupported';
}

export function micError(e: unknown): MicError {
  const name = (e as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-mic';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  if (name === 'NotSupportedError') return 'unsupported';
  return 'failed';
}

export const MIC_MESSAGES: Record<MicError, [en: string, vi: string]> = {
  insecure: ['Recording needs a secure page (https:// or localhost). This address is plain http.', 'Ghi âm cần trang bảo mật (https:// hoặc localhost). Địa chỉ này đang là http thường.'],
  unsupported: ['This browser cannot record audio. Upload an audio file instead.', 'Trình duyệt này không ghi âm được. Hãy tải tệp âm thanh lên.'],
  denied: ['Microphone permission was denied. Allow it in the browser’s site settings, then try again.', 'Bạn đã từ chối quyền dùng micro. Hãy cho phép trong cài đặt trang của trình duyệt rồi thử lại.'],
  'no-mic': ['No microphone was found on this device.', 'Không tìm thấy micro trên máy này.'],
  busy: ['The microphone is in use by another app. Close it and try again.', 'Micro đang được ứng dụng khác dùng. Hãy tắt ứng dụng đó rồi thử lại.'],
  failed: ['Recording failed. Please try again.', 'Ghi âm bị lỗi. Hãy thử lại.'],
};

export const formatClock = (seconds: number) => {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
