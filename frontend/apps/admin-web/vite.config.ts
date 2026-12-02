import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Chỉ khi chạy vitest: cho test đọc docs/ ở gốc repo bằng `?raw` (test chặn lệch CSV mẫu). Dev server không đổi.
  server: process.env.VITEST ? { fs: { allow: [fileURLToPath(new URL('../../..', import.meta.url))] } } : undefined,
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    // Test luồng (jsdom, bảng 50 dòng) tốn CPU: chạy mọi worker cùng lúc với các package khác làm chúng chậm quá 5 giây khi máy tải cao.
    // Giới hạn worker để mỗi test có đủ CPU; không tăng timeout để che.
    maxWorkers: 4,
  },
})
