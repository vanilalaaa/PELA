import type { TopicView } from '../application/roadmapUseCases';

/** Khung chạm/hiển thị của một node (Figma: 84). */
export const NODE_BOX = 84;

/** Toạ độ theo Figma 17 Roadmap (khung 350): bước dọc 100, tâm node đầu ở y 42, lệch ngang 0/64/96. */
const FIGMA_WIDTH = 350;
const STEP = 100;
const FIRST_Y = 42;
const SWING = [0, 64, 96, 64, 0, -64, -96, -64] as const;
/** Từ tâm khiên Final Test tới đáy nhãn dưới khiên (632 − 542 ở Figma). */
const FINAL_TAIL = 90;

export interface PathPoint {
  x: number;
  y: number;
}

export interface LessonPathLayout {
  height: number;
  nodes: PathPoint[];
  final: PathPoint;
  /** Đường nối toàn bộ node và khiên. */
  fullPath: string;
  /** Phần đã đi (tới bài tiếp theo, hoặc tới khiên khi học xong); null khi chưa có. */
  donePath: string | null;
  /** Vị trí Thỏ dẫn đường cạnh bài tiếp theo (góc trên trái, khung 76 rộng). */
  guide: PathPoint | null;
}

function pathThrough(points: readonly PathPoint[]): string {
  const [first, ...rest] = points;
  if (!first) return '';
  let d = `M${first.x} ${first.y}`;
  let prev = first;
  for (const p of rest) {
    const mid = prev.y + STEP / 2;
    d += ` C${prev.x} ${mid} ${p.x} ${mid} ${p.x} ${p.y}`;
    prev = p;
  }
  return d;
}

/**
 * Bố cục đường zig-zag: Topic lẻ uốn sang phải, Topic chẵn sang trái (như Figma Topic 1/2/3); khiên nằm thẳng
 * dưới bài cuối. Độ lệch co theo chiều rộng màn.
 */
export function lessonPathLayout(topic: TopicView, width: number): LessonPathLayout {
  const cx = width / 2;
  const k = width / FIGMA_WIDTH;
  const sign = topic.order % 2 === 1 ? 1 : -1;
  const nodes = topic.lessons.map((_, i) => ({ x: cx + sign * SWING[i % SWING.length]! * k, y: FIRST_Y + STEP * i }));
  const last = nodes[nodes.length - 1];
  const final = { x: last ? last.x : cx, y: FIRST_Y + STEP * nodes.length };
  const all = [...nodes, final];

  const currentIndex = topic.lessons.findIndex((l) => l.state === 'current');
  const allDone = topic.lessons.length > 0 && topic.lessons.every((l) => l.state === 'done');
  const reached = currentIndex >= 0 ? currentIndex : allDone ? nodes.length : -1;
  const donePath = reached > 0 ? pathThrough(all.slice(0, reached + 1)) : null;

  const current = currentIndex >= 0 ? nodes[currentIndex]! : null;
  const guide = current
    ? { x: current.x <= cx ? current.x + 50 : current.x - 50 - 76, y: current.y - 38 }
    : null;

  return { height: final.y + FINAL_TAIL, nodes, final, fullPath: pathThrough(all), donePath, guide };
}

/** Kích thước thẻ nổi cạnh node. */
export const CARD_WIDTH = 196;
const CARD_GAP = 46; // từ tâm node tới mép thẻ (node 84 / 2 + 4)
const GUIDE_W = 76;
const GUIDE_H = 108.68;

export interface Rect {
  x: number;
  y: number;
  width: number;
}

/**
 * Thẻ có đặt dưới node (rộng hết đường đi) không. Khiên Final Test luôn nằm giữa nên chỗ bên cạnh chỉ khoảng 120,
 * không đủ cho nút; chữ lớn thì thẻ bài học cũng xuống dưới.
 */
export const popoverStacked = (kind: 'lesson' | 'final', fontScale: number): boolean => kind === 'final' || fontScale >= 1.3;

/**
 * Thẻ nổi đặt phía có nhiều chỗ hơn (node lệch trái → thẻ bên phải), canh giữa theo node. Thỏ dẫn đường đứng phía
 * còn lại nếu đủ chỗ, không thì đứng dưới thẻ.
 */
export function popoverLayout(node: PathPoint, width: number, cardHeight: number, stacked = false): { card: Rect; guide: PathPoint } {
  // Chữ lớn: chỗ bên cạnh node quá hẹp → thẻ nằm dưới node, rộng hết đường đi; Thỏ đứng dưới thẻ.
  if (stacked) {
    const card = { x: 0, y: node.y + CARD_GAP, width };
    return { card, guide: { x: (width - GUIDE_W) / 2, y: card.y + cardHeight + 4 } };
  }
  const right = node.x <= width / 2;
  const room = right ? width - (node.x + CARD_GAP) : node.x - CARD_GAP;
  const cardW = Math.max(Math.min(CARD_WIDTH, room), 120);
  const cardX = right ? node.x + CARD_GAP : node.x - CARD_GAP - cardW;
  const card = { x: Math.max(0, Math.min(cardX, width - cardW)), y: node.y - cardHeight / 2, width: cardW };
  const outward = right ? node.x - CARD_GAP - GUIDE_W : node.x + CARD_GAP;
  const fits = outward >= 0 && outward + GUIDE_W <= width;
  const guide = fits ? { x: outward, y: node.y - GUIDE_H / 2 } : { x: card.x + (cardW - GUIDE_W) / 2, y: card.y + cardHeight + 4 };
  return { card, guide };
}
