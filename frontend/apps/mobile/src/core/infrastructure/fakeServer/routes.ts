import type { ContractPaths } from '../http/pendingContracts';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

type PathKey = keyof ContractPaths & string;
type OperationOf<P extends PathKey, M extends HttpMethod> =
  Lowercase<M> extends keyof ContractPaths[P] ? NonNullable<ContractPaths[P][Lowercase<M>]> : never;

/**
 * `"METHOD /path"` có trong `paths` (openapi) hoặc `PendingPaths` (DTO tạm). Đường dẫn hay method lạ không qua typecheck,
 * nên server giả không thể có endpoint mà hợp đồng không có.
 */
export type FakeRoute = {
  [P in PathKey]: { [M in HttpMethod]: [OperationOf<P, M>] extends [never] ? never : `${M} ${P}` }[HttpMethod];
}[PathKey];

export interface CompiledRoute {
  route: FakeRoute;
  method: HttpMethod;
  paramNames: string[];
  pattern: RegExp;
  /** Số đoạn tham số: đường dẫn tĩnh (`/profile/me`) thắng đường dẫn có tham số (`/profile/{userId}`). */
  weight: number;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function compileRoute(route: FakeRoute): CompiledRoute {
  const space = route.indexOf(' ');
  const method = route.slice(0, space) as HttpMethod;
  const template = route.slice(space + 1);
  const paramNames: string[] = [];
  const source = template
    .split('/')
    .map((segment) => {
      const m = /^\{(\w+)\}$/.exec(segment);
      if (!m) return escape(segment);
      paramNames.push(m[1]!);
      return '([^/]+)';
    })
    .join('/');
  return { route, method, paramNames, pattern: new RegExp(`^${source}$`), weight: paramNames.length };
}

export function matchRoute(
  routes: readonly CompiledRoute[],
  method: string,
  path: string,
): { compiled: CompiledRoute; params: Record<string, string> } | null {
  let best: { compiled: CompiledRoute; params: Record<string, string> } | null = null;
  for (const compiled of routes) {
    if (compiled.method !== method) continue;
    const m = compiled.pattern.exec(path);
    if (!m) continue;
    if (best && best.compiled.weight <= compiled.weight) continue;
    const params: Record<string, string> = {};
    compiled.paramNames.forEach((name, i) => {
      params[name] = decodeURIComponent(m[i + 1]!);
    });
    best = { compiled, params };
  }
  return best;
}
