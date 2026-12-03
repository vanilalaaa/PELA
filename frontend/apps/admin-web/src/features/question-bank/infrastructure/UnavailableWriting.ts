import type { WritingCatalogPort, WritingImportPort } from '../application/writingPorts'

const unavailable = () => {
  throw new Error('Writing is not connected to the API (API-34 to API-37)')
}

/** Nhập Writing khi chạy API thật nhưng openapi chưa có endpoint: không gọi gì, không dùng mock. */
export function createUnavailableWritingImport(): WritingImportPort {
  return {
    uploadImport: async () => unavailable(),
    getImport: async () => unavailable(),
    patchPreview: async () => unavailable(),
    reprocess: async () => unavailable(),
    cancel: async () => unavailable(),
    save: async () => unavailable(),
    getItem: async () => unavailable(),
    updateItem: async () => unavailable(),
    retireItem: async () => unavailable(),
    createItem: async () => unavailable(),
  }
}

export function createUnavailableWritingCatalog(): WritingCatalogPort {
  return {
    capabilities: { options: false, jobs: false, manualEntry: false },
    listItems: async () => unavailable(),
    getOptions: async () => ({ topics: [], limits: { maxFileBytes: null } }),
    listJobs: async () => [],
  }
}
