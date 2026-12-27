import { describe, expect, it } from 'vitest'
import { dataSources, FEATURES, readApiBaseUrl, resolveDataSource, type DataSource, type FeatureName } from './dataSources'

const table = Object.fromEntries(FEATURES.map((f) => [f, 'api'])) as Record<FeatureName, DataSource>

describe('resolveDataSource', () => {
  it('VITE_DATA_SOURCE=mock ép mock cho mọi màn', () => {
    for (const f of FEATURES) {
      expect(resolveDataSource(f, { forced: 'mock', apiBaseUrl: 'http://x/v1' }, table)).toBe('mock')
      expect(resolveDataSource(f, { forced: ' MOCK ', apiBaseUrl: 'http://x/v1' }, table)).toBe('mock')
    }
  })
  it('chưa có backend thì là mock', () => {
    expect(resolveDataSource('learners', { forced: undefined, apiBaseUrl: null }, table)).toBe('mock')
  })
  it('có backend và không ép: theo bảng; giá trị lạ ở forced bị bỏ qua', () => {
    expect(resolveDataSource('learners', { forced: undefined, apiBaseUrl: 'http://x/v1' }, table)).toBe('api')
    expect(resolveDataSource('learners', { forced: 'api', apiBaseUrl: 'http://x/v1' }, table)).toBe('api')
  })
})

describe('bảng dataSources', () => {
  it('màn có endpoint trong openapi đều là api (quy tắc thống nhất của P8)', () => {
    for (const f of ['auth', 'profile', 'admins', 'activityLog', 'learners', 'reports', 'dashboard', 'appRatings'] as const) expect(dataSources[f]).toBe('api')
  })
})

describe('readApiBaseUrl', () => {
  it('rỗng → null; thêm /v1; bỏ dấu / cuối', () => {
    expect(readApiBaseUrl(undefined)).toBeNull()
    expect(readApiBaseUrl('  ')).toBeNull()
    expect(readApiBaseUrl('http://localhost:8080')).toBe('http://localhost:8080/v1')
    expect(readApiBaseUrl('http://localhost:8080/')).toBe('http://localhost:8080/v1')
    expect(readApiBaseUrl('http://localhost:8080/v1/')).toBe('http://localhost:8080/v1')
  })
})
