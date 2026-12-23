import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { RoadmapRepository } from '../application/RoadmapRepository';
import { toRoadmap } from './roadmapMappers';

/** Lộ trình qua `GET /v1/roadmap` (Bảng 6.5; hình dạng theo openapi). */
export function createApiRoadmapRepository(client: PelaClient): RoadmapRepository {
  return { getRoadmap: () => call(async () => toRoadmap(unwrap(await client.GET('/roadmap')))) };
}
