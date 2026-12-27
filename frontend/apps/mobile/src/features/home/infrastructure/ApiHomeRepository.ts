import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { HomeRepository } from '../application/HomeRepository';
import { toHomeSummary } from './homeMappers';

/** Trang chủ qua `GET /v1/home/summary` (Bảng 6.5; hình dạng theo openapi). */
export function createApiHomeRepository(client: PelaClient): HomeRepository {
  return { getSummary: () => call(async () => toHomeSummary(unwrap(await client.GET('/home/summary')))) };
}
