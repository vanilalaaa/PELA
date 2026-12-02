/**
 * Dọn dữ liệu cục bộ khi xóa tài khoản (BR-33): token, toàn bộ WatermelonDB (bảng, outbox, localStorage gồm ảnh chụp,
 * nháp, tiến độ dở), audio đã tải, và bộ nhớ đệm trong RAM. Mỗi bước chạy độc lập: một bước lỗi không làm bỏ sót bước còn lại.
 */
export interface WipeStep {
  name: string;
  run: () => Promise<unknown>;
}

export interface WipeResult {
  failed: string[];
}

export async function wipeLocalUserData(steps: readonly WipeStep[]): Promise<WipeResult> {
  const failed: string[] = [];
  for (const step of steps) {
    try {
      await step.run();
    } catch {
      failed.push(step.name);
    }
  }
  return { failed };
}
