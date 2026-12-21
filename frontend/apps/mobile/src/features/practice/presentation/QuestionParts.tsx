import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, ProgressBar, StatPill } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { bunnyFast, turtleSlow } from '../../../core/ui/brand/brandSvgs';
import { useTheme } from '../../../core/ui/theme';
import type { Vocabulary } from '../../../domain/types';
import { capitalize, splitBlank } from '../../lesson/application/lessonView';

/**
 * Phần câu hỏi dùng chung cho Bài học (19–23), Final Test (26) và Thử thách (36). Chữ và testID giữ khoá `lesson.*`.
 */

/** Thanh trên mọi màn làm bài (GAP-97): ✕ · tiến độ · pill đếm n/N, không pill sao. */
export function LessonTopBar({ progress, position, total, onClose }: { progress: number; position: number; total: number; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.topBar}>
      <IconButton
        variant="ghost"
        accessibilityLabel={t('lesson.exit')}
        renderIcon={(c, s) => <UIIcon name="Close" size={s} color={c} />}
        onPress={onClose}
        testID="lesson-close"
      />
      <View style={styles.flex}>
        <ProgressBar progress={progress} height={10} />
      </View>
      <StatPill kind="counter" value={position} text={`${position}/${total}`} testID="lesson-counter" />
    </View>
  );
}

/** Đề bài / hướng dẫn dạng câu: một token (h2) cho mọi dạng câu ở Bài học, Final Test và Thử thách. */
export function QuestionTitle({ title }: { title: string }) {
  const theme = useTheme();
  return (
    <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]} accessibilityRole="header">
      {title}
    </Text>
  );
}

/** Dòng nhãn ngữ cảnh (không chứa số câu, đã có pill đếm) + tiêu đề câu hỏi. */
export function QuestionHeader({ eyebrow, title }: { eyebrow: string; title: string }) {
  const theme = useTheme();
  return (
    <View style={styles.gap16}>
      <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{eyebrow}</Text>
      <QuestionTitle title={title} />
    </View>
  );
}

/** Nút loa tròn soft 44 (19, 20): khoá khi không có audio. */
export function SpeakerButton({ url, playing, onPlay }: { url: string | null; playing: boolean; onPlay: () => void }) {
  const { t } = useTranslation();
  return (
    <IconButton
      variant={playing ? 'primary' : 'soft'}
      disabled={!url}
      accessibilityLabel={t(playing ? 'lesson.audio.playing' : 'lesson.audio.play')}
      renderIcon={(c, s) => <UIIcon name="Volume" size={s} color={c} />}
      onPress={onPlay}
      testID="lesson-speaker"
    />
  );
}

/** Thẻ từ (20): từ display, IPA · loại từ, nút loa. */
export function WordCard({ word, vocab, playing, onPlay }: { word: string; vocab: Pick<Vocabulary, 'ipa' | 'partOfSpeech' | 'audioUrl'> | null; playing: boolean; onPlay: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const meta = [vocab?.ipa, vocab?.partOfSpeech ? t(`lesson.pos.${vocab.partOfSpeech}`, { defaultValue: vocab.partOfSpeech }) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={[styles.wordCard, { backgroundColor: theme.colors.bgSurface, borderColor: theme.colors.infoBg }]}>
      <View style={styles.flex}>
        <Text style={[theme.typeScale.questionMain, { color: theme.colors.textPrimary }]}>{capitalize(word)}</Text>
        {meta ? <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{meta}</Text> : null}
      </View>
      <SpeakerButton url={vocab?.audioUrl ?? null} playing={playing} onPlay={onPlay} />
    </View>
  );
}

/** Đề là nghĩa tiếng Việt (ghép chữ, trắc nghiệm chiều nghĩa → từ): nhỏ hơn nội dung chính một bậc, màu chữ phụ. */
export function PromptCard({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.promptCard, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
      <Text style={[MEANING_STYLE(theme), styles.promptText]}>{text}</Text>
    </View>
  );
}

/** Nghĩa tiếng Việt: h3 (một bậc dưới `questionMain`), màu chữ phụ. Dùng cho đề nghĩa và gợi ý. */
const MEANING_STYLE = (theme: ReturnType<typeof useTheme>) => [theme.typeScale.h3, { color: theme.colors.textSecondary }];

const RATES = [
  { value: 0.5, label: '0.5x', icon: turtleSlow },
  { value: 1, label: '1x', icon: null },
  { value: 1.5, label: '1.5x', icon: bunnyFast },
] as const;

/** 21: nút phát 96 + chọn tốc độ (SpeedToggle 482:6044) + "Chạm để nghe lại". */
export function ListenPanel({
  url,
  playing,
  rate,
  error,
  onPlay,
  onRate,
  unavailableLabel,
}: {
  url: string | null;
  playing: boolean;
  rate: number;
  error: boolean;
  onPlay: () => void;
  onRate: (r: number) => void;
  /** Dòng báo khi không có âm thanh (mặc định: câu chưa có âm thanh). */
  unavailableLabel?: string;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const disabled = !url;
  return (
    <View style={styles.listen}>
      <Pressable
        onPress={onPlay}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t(playing ? 'lesson.audio.playing' : 'lesson.audio.play')}
        accessibilityState={{ disabled, busy: playing }}
        style={[
          styles.playBig,
          disabled ? { backgroundColor: theme.colors.bgDisabled } : [{ backgroundColor: playing ? theme.colors.bgPrimaryPress : theme.colors.bgPrimary }, theme.elevation.primary],
        ]}
        testID="lesson-play"
      >
        <UIIcon name="Volume" size={44} color={disabled ? theme.colors.textDisabled : theme.colors.textOnPrimary} />
      </Pressable>
      <View style={[styles.speed, { backgroundColor: theme.componentColors.tabs.track }]} accessibilityRole="radiogroup">
        {RATES.map((r) => {
          const on = r.value === rate;
          return (
            <Pressable
              key={r.label}
              onPress={() => onRate(r.value)}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, disabled }}
              accessibilityLabel={t('lesson.audio.speed', { speed: r.label })}
              style={[styles.speedOpt, on ? [{ backgroundColor: theme.colors.bgSurface }, theme.elevation.sm] : null]}
              testID={`lesson-speed-${r.value}`}
            >
              {r.icon ? <SvgXml xml={r.icon.xml} width={20} height={20} /> : null}
              <Text style={[theme.typeScale.buttonSm, { color: on ? theme.colors.textBrand : theme.colors.textTertiary }]}>{r.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[theme.typeScale.bodyBold, { color: error ? theme.colors.warnFg : theme.colors.textTertiary }]}>
        {disabled ? (unavailableLabel ?? t('lesson.audio.unavailable')) : error ? t('lesson.audio.error') : t('lesson.audio.replay')}
      </Text>
    </View>
  );
}

const SLOT_W = 40;
const SLOT_GAP = 6;
const SLOTS_PER_ROW = 7;

/** Ô chữ luôn rộng SLOT_W; từ dài xuống hàng, chia đều số ô mỗi hàng (12 chữ = 6 + 6, không 7 + 5). */
function slotsWidth(slots: number): number {
  const perRow = slots <= SLOTS_PER_ROW ? slots : Math.ceil(slots / Math.ceil(slots / SLOTS_PER_ROW));
  return perRow * SLOT_W + (perRow - 1) * SLOT_GAP;
}

/** 22: ô chữ (LetterSlot) + chữ cái (LetterTile); chạm chữ để điền, chạm ô cuối để gỡ; nút hoàn tác, xoá hết. */
export function LetterTiles({
  slots,
  options,
  picked,
  onChange,
  locked,
}: {
  /** Số ô = độ dài từ (Lesson: đáp án; Final Test: `answerLength` server trả). */
  slots: number;
  options: string[];
  picked: number[];
  onChange: (next: number[]) => void;
  locked: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const item = { options };
  const used = new Set(picked);
  return (
    <View style={styles.gap16}>
      <View style={[styles.slots, { width: slotsWidth(slots) }]}>
        {Array.from({ length: slots }, (_, i) => {
          const idx = picked[i];
          const letter = idx !== undefined ? item.options[idx] : undefined;
          const filled = letter !== undefined;
          const isLast = i === picked.length - 1;
          return (
            <Pressable
              key={i}
              disabled={locked || !isLast}
              onPress={() => onChange(picked.slice(0, -1))}
              accessibilityRole="button"
              accessibilityLabel={filled ? t('lesson.spelling.slotFilled', { n: i + 1, letter }) : t('lesson.spelling.slotEmpty', { n: i + 1 })}
              accessibilityHint={isLast && filled ? t('lesson.spelling.slotRemoveHint') : undefined}
              style={[
                styles.slot,
                {
                  borderColor: theme.colors.borderAccent,
                  borderStyle: filled ? 'solid' : 'dashed',
                  backgroundColor: filled ? theme.colors.bgSurface : theme.colors.bgPrimarySubtle,
                },
              ]}
            >
              {filled ? (
                <Text style={[theme.typeScale.answerLabel, { color: theme.colors.textPrimary }]}>
                  {letter}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.tiles}>
        {item.options.map((letter, i) => {
          const isUsed = used.has(i);
          return (
            <Pressable
              key={`${letter}-${i}`}
              disabled={locked || isUsed || picked.length >= slots}
              onPress={() => onChange([...picked, i])}
              accessibilityRole="button"
              accessibilityLabel={isUsed ? t('lesson.spelling.tileUsed', { letter }) : t('lesson.spelling.tile', { letter })}
              accessibilityState={{ disabled: isUsed }}
              style={[styles.tile, isUsed ? { backgroundColor: theme.componentColors.tabs.track } : [{ backgroundColor: theme.colors.bgSurface }, theme.elevation.sm]]}
              testID={`lesson-tile-${i}`}
            >
              {isUsed ? null : <Text style={[theme.typeScale.answerLabel, { color: theme.colors.textPrimary }]}>{letter}</Text>}
            </Pressable>
          );
        })}
      </View>
      {/* "Hoàn tác" và "Xóa hết": cùng nút phụ (soft), cùng cỡ, cùng chiều cao, chia đều chiều rộng. */}
      <View style={styles.tileActions}>
        <View style={styles.tileAction}>
          <Button
            size="md"
            variant="soft"
            fullWidth
            label={t('lesson.spelling.undo')}
            disabled={locked || picked.length === 0}
            renderLeftIcon={(c, s) => <UIIcon name="Undo" size={s} color={c} />}
            onPress={() => onChange(picked.slice(0, -1))}
            testID="lesson-undo"
          />
        </View>
        <View style={styles.tileAction}>
          <Button
            size="md"
            variant="soft"
            fullWidth
            label={t('lesson.spelling.clear')}
            disabled={locked || picked.length === 0}
            renderLeftIcon={(c, s) => <UIIcon name="Trash" size={s} color={c} />}
            onPress={() => onChange([])}
            testID="lesson-clear"
          />
        </View>
      </View>
    </View>
  );
}

/** 23: câu có ô trống (InlineBlank) + gợi ý; chip chọn từ (WordChip). Chạm chip điền, chạm ô gỡ. */
export function BlankSentence({
  prompt,
  options,
  hint,
  value,
  state,
  onChange,
  locked,
}: {
  prompt: string;
  options: string[];
  hint: string | null;
  value: string | null;
  state: 'idle' | 'correct' | 'wrong';
  onChange: (v: string | null) => void;
  locked: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { before, after } = splitBlank(prompt);
  const words = before.split(/\s+/).filter(Boolean);
  const lastWord = words[words.length - 1] ?? '';
  const leading = words.slice(0, -1);
  // Đuôi câu: phần dính liền ô trống (dấu câu) đi cùng ô; các từ còn lại chảy tự do như đầu câu. Ngoặc đóng gắn vào từ cuối.
  const closed = after ? `${after}”` : '”';
  const stuck = /^\S+/.exec(closed)?.[0] ?? '';
  const tailWords = closed.slice(stuck.length).split(/\s+/).filter(Boolean);
  const item = { options, hint };
  const tone =
    state === 'correct'
      ? theme.componentColors.answer.correct
      : state === 'wrong'
        ? theme.componentColors.answer.wrong
        : value
          ? theme.componentColors.answer.selected
          : null;
  return (
    <View style={styles.gap16}>
      <View style={[styles.sentenceCard, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
        <View style={styles.sentence}>
          {/* Từng từ là một mục xuống dòng độc lập; từ cuối giữ cùng ô trống và đuôi câu để ô trống luôn nằm cùng dòng với chữ. */}
          {leading.map((w, i) => (
            <Text key={i} style={[theme.typeScale.questionMain, { color: theme.colors.textPrimary }]}>{`${i === 0 ? '“' : ''}${w} `}</Text>
          ))}
          <View style={styles.blankRow}>
            {lastWord ? (
              <Text style={[theme.typeScale.questionMain, { color: theme.colors.textPrimary }]}>{`${leading.length === 0 ? '“' : ''}${lastWord}`}</Text>
            ) : null}
            <Pressable
              disabled={locked || !value}
              onPress={() => onChange(null)}
              accessibilityRole="button"
              accessibilityLabel={value ? t('lesson.fill.blankFilled', { word: value }) : t('lesson.fill.blankEmpty')}
              accessibilityHint={value && !locked ? t('lesson.fill.blankRemoveHint') : undefined}
              style={[
                styles.blank,
                tone
                  ? { backgroundColor: tone.bg, borderColor: tone.border, borderStyle: 'solid' }
                  : { backgroundColor: theme.colors.bgPrimarySubtle, borderColor: theme.colors.bgPrimary, borderStyle: 'dashed' },
              ]}
              testID="lesson-blank"
            >
              {value ? <Text style={[theme.typeScale.answerLabel, { color: tone?.fg ?? theme.colors.textBrand }]}>{value}</Text> : null}
            </Pressable>
            {stuck ? <Text style={[theme.typeScale.questionMain, { color: theme.colors.textPrimary }]}>{stuck}</Text> : null}
          </View>
          {tailWords.map((w, i) => (
            <Text key={i} style={[theme.typeScale.questionMain, i === 0 && styles.tailGap, { color: theme.colors.textPrimary }]}>
              {i < tailWords.length - 1 ? `${w} ` : w}
            </Text>
          ))}
        </View>
        {item.hint ? (
          <Text style={MEANING_STYLE(theme)}>{t('lesson.fill.hint', { hint: item.hint })}</Text>
        ) : null}
      </View>
      <View style={styles.chips}>
        {item.options.map((w) => {
          const isUsed = w === value;
          return (
            <Pressable
              key={w}
              disabled={locked || isUsed}
              onPress={() => onChange(w)}
              accessibilityRole="button"
              accessibilityLabel={isUsed ? t('lesson.fill.chipUsed', { word: w }) : w}
              accessibilityState={{ disabled: isUsed, selected: isUsed }}
              style={[styles.chip, isUsed ? { backgroundColor: theme.componentColors.tabs.track } : [{ backgroundColor: theme.colors.bgSurface }, theme.elevation.sm]]}
              testID={`lesson-chip-${w}`}
            >
              <Text style={[theme.typeScale.answerLabel, { color: isUsed ? theme.colors.textDisabled : theme.colors.textPrimary }]}>{w}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  promptCard: { padding: 20, borderRadius: 20, alignItems: 'center' },
  promptText: { textAlign: 'center', alignSelf: 'stretch' },
  gap12: { gap: 12 },
  gap16: { gap: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wordCard: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 20, borderWidth: 2 },
  listen: { alignItems: 'center', gap: 8, paddingVertical: 6 },
  playBig: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  speed: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 999 },
  speedOpt: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 999 },
  // Ô co theo chiều rộng (tối đa 48 như Figma) để từ dài vẫn nằm một hàng.
  slots: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignSelf: 'center', maxWidth: '100%', gap: SLOT_GAP, paddingVertical: 10 },
  // Từ dài (>9 chữ): khe hẹp lại để mỗi ô đủ rộng cho chữ ở cỡ chữ lớn.
  slot: { width: SLOT_W, height: 56, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingHorizontal: 24 },
  tile: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileActions: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  tileAction: { flex: 1, maxWidth: 160 },
  sentenceCard: { gap: 10, padding: 20, borderRadius: 20 },
  sentence: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', rowGap: 8 },
  tailGap: { marginLeft: 6 },
  blankRow: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  blank: { minWidth: 100, minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { minHeight: 44, paddingHorizontal: 20, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
