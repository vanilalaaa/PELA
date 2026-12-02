/** Đổi mọi màu hex trong SVG sang xám theo độ sáng Rec.709 (cách Figma dựng art Locked của huy hiệu). */
export function grayscaleSvg(xml: string): string {
  return xml.replace(/#([0-9a-fA-F]{6})\b/g, (_, hex: string) => {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
    const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
    return `#${y}${y}${y}`;
  });
}
