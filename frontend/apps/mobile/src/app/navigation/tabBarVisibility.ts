/** Màn làm bài, chấm bài và kết quả trong tab Luyện tập chiếm toàn màn: ẩn BottomNav (Figma 38, 40, 40b, 41). */
const FULL_SCREEN_ROUTES: ReadonlySet<string> = new Set([
  'ListeningSession',
  'ListeningResult',
  'WritingCompose',
  'WritingGrading',
  'WritingResult',
]);

/** `focusedRoute` là route đang hiện trong stack của tab; undefined khi stack chưa dựng (đang ở màn gốc). */
export const hidesTabBar = (focusedRoute: string | undefined): boolean => focusedRoute !== undefined && FULL_SCREEN_ROUTES.has(focusedRoute);
