import type { AvatarTone } from '../components/Avatar';

const TONES: readonly AvatarTone[] = ['amber', 'mint', 'lilac', 'blue', 'coral'];

/** Màu avatar xoay vòng theo tên (Avatar 478:5590: 5 màu pastel); cùng tên luôn cùng màu. */
export function avatarToneFor(name: string): AvatarTone {
  let sum = 0;
  for (const ch of name) sum += ch.charCodeAt(0);
  return TONES[sum % TONES.length] as AvatarTone;
}
