import type { CefrLevel } from '../../../domain/types';

const LEVELS: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/**
 * Ép `cefrLevel` của DTO về `CefrLevel`. openapi để `string` ở `/profile/me`, `/profile/{userId}` và `UserCard`
 * (docs/api-requests.md, API-13); giá trị rỗng hoặc lạ coi là chưa xếp cấp.
 */
export function toCefrLevel(value: string | null | undefined): CefrLevel | null {
  const upper = value?.trim().toUpperCase();
  return upper && (LEVELS as readonly string[]).includes(upper) ? (upper as CefrLevel) : null;
}
