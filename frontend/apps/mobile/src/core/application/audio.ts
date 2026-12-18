/** Phát audio (câu nghe chọn của Lesson, Listening). Chỉ một âm thanh phát một lúc. */
export interface AudioPlayerPort {
  /** Phát từ đầu với tốc độ `rate` (0.5–1.5, mặc định 1); dùng bản đã tải sẵn nếu có. Nguồn hỏng thì ném lỗi. */
  play(url: string, rate?: number): Promise<void>;
  stop(): void;
  /** Tạm dừng; nguồn và vị trí giữ nguyên. Không có gì đang phát thì bỏ qua. */
  pause(): void;
  /** Phát tiếp từ chỗ đã tạm dừng (không phải phát lại từ đầu). Chưa có nguồn thì bỏ qua. */
  resume(): void;
  /** Đổi tốc độ (0.5–1.5) ngay cả khi đang phát; áp dụng cho cả lần phát sau. */
  setRate(rate: number): void;
  /** Theo dõi trạng thái đang phát; trả hàm huỷ theo dõi. */
  subscribe(listener: (playing: boolean) => void): () => void;
}

/** Tải sẵn audio về máy để học offline. Lỗi không ném (bỏ qua). */
export interface AudioPrefetchPort {
  prefetch(urls: readonly string[]): Promise<void>;
}

/**
 * Tên file trên máy cho một URL audio: chỉ giữ ký tự an toàn, kèm mã băm ngắn để khỏi trùng. Chỉ băm phần trước dấu `?`:
 * URL ký tạm (Lesson, Listening) đổi token mỗi lần gọi nhưng vẫn là một file, nên bản đã tải sẵn dùng lại được khi offline.
 */
export function audioFileName(url: string): string {
  const base = url.split('?')[0]!;
  let h = 0;
  for (let i = 0; i < base.length; i++) h = (Math.imul(31, h) + base.charCodeAt(i)) | 0;
  const tail = base.split('/').pop() ?? 'audio';
  const safe = tail.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-40);
  return `${(h >>> 0).toString(36)}_${safe}`;
}
