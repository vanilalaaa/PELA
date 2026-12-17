/** Điều khiển phát (Listening.Play.Controls): phát, tạm dừng, nghe lại, tốc độ 0.5×, 1×, 1.5×. */
export const PLAYBACK_RATES = [0.5, 1, 1.5] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

/** Số lần nghe lại tối đa mỗi câu; lần phát đầu tiên không tính (SRS UC-11 bước 2). */
export const REPLAYS_PER_QUESTION = 3;

export type PlaybackPhase = 'idle' | 'playing' | 'paused' | 'finished';

/** Việc màn phải làm với trình phát sau một lần bấm nút phát. `none`: không làm gì (hết lượt nghe lại). */
export type PlaybackAction = 'play' | 'pause' | 'resume' | 'none';

/**
 * Bấm nút phát/tạm dừng: đang phát thì tạm dừng, đang tạm dừng thì phát tiếp (không tính là nghe lại), còn lại phát từ
 * đầu (cần còn lượt, xem `canStartPlay`).
 */
export function pressPlay(phase: PlaybackPhase, canStart: boolean): { phase: PlaybackPhase; action: PlaybackAction } {
  switch (phase) {
    case 'playing':
      return { phase: 'paused', action: 'pause' };
    case 'paused':
      return { phase: 'playing', action: 'resume' };
    default:
      return canStart ? { phase: 'playing', action: 'play' } : { phase, action: 'none' };
  }
}

/** Phát xong (trình phát báo dừng mà người học không bấm tạm dừng) hoặc lỗi phát: về trạng thái chờ. */
export const onPlaybackEnded = (phase: PlaybackPhase): PlaybackPhase => (phase === 'playing' ? 'finished' : phase);
export const onPlaybackFailed = (): PlaybackPhase => 'idle';

/** Số lần đã phát từ đầu của một câu → số lần nghe lại còn lại. Chưa phát lần nào thì còn đủ. */
export const replaysLeft = (plays: number, max: number = REPLAYS_PER_QUESTION): number => Math.max(0, max - Math.max(0, plays - 1));

/** Còn được bắt đầu một lần phát từ đầu: lần đầu luôn được, các lần sau tối đa `max` lần nghe lại. */
export const canStartPlay = (plays: number, max: number = REPLAYS_PER_QUESTION): boolean => plays === 0 || plays - 1 < max;

/** Thời gian nghe được cộng thêm sau `deltaMs` thực ở tốc độ `rate` (audio chạy nhanh/chậm theo tốc độ). */
export const advanceElapsed = (elapsedMs: number, deltaMs: number, rate: number): number =>
  Math.max(0, elapsedMs) + Math.max(0, deltaMs) * (rate > 0 ? rate : 1);

/**
 * Tỉ lệ đã phát (0–1) cho thanh tiến độ của thẻ hội thoại (Figma 38d). Ước lượng theo thời gian đã phát và độ dài bài
 * vì trình phát chưa báo vị trí; chưa biết độ dài thì 0. Phát xong thì đầy.
 */
export function playbackFraction(phase: PlaybackPhase, elapsedMs: number, durationSec: number | null): number {
  if (phase === 'finished') return 1;
  if (durationSec === null || !(durationSec > 0)) return 0;
  return Math.min(1, Math.max(0, elapsedMs / (durationSec * 1000)));
}
