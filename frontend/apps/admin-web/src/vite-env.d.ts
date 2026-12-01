/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'mock' ép mọi màn dùng dữ liệu mẫu (xem app/config/dataSources.ts). */
  readonly VITE_DATA_SOURCE?: string
  /** URL backend, không gồm hoặc có /v1; chưa đặt thì chạy mock. */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
