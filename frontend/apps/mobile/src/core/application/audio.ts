/** Phát audio (câu nghe chọn của Lesson, Listening). Chỉ một âm thanh phát một lúc. */
export interface AudioPlayerPort {
  /** Phát từ đầu với tốc độ `rate` (0.5–1.5, mặc định 1); dùng bản đã tải sẵn nếu có. Nguồn hỏng thì ném lỗi. */
  play(url: string, rate?: number): Promise<void>;
  stop(): void;
  /** Theo dõi trạng thái đang phát; trả hàm huỷ theo dõi. */
  subscribe(listener: (playing: boolean) => void): () => void;
}

/** Tải sẵn audio về máy để học offline. Lỗi không ném (bỏ qua). */
export interface AudioPrefetchPort {
  prefetch(urls: readonly string[]): Promise<void>;
}

/** Tên file trên máy cho một URL audio: chỉ giữ ký tự an toàn, kèm mã băm ngắn để khỏi trùng. */
export function audioFileName(url: string): string {
  let h = 0;
  for (let i = 0; i < url.length; i++) h = (Math.imul(31, h) + url.charCodeAt(i)) | 0;
  const tail = url.split('?')[0]!.split('/').pop() ?? 'audio';
  const safe = tail.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-40);
  return `${(h >>> 0).toString(36)}_${safe}`;
}
