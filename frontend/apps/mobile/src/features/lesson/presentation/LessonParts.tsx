import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ChatBubble, IconButton, Mascot, ProgressBar } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { bunnyFast, turtleSlow } from '../../../core/ui/brand/brandSvgs';
import { useTheme } from '../../../core/ui/theme';
import type { Vocabulary } from '../../../domain/types';
import type { AnswerOutcome } from '../application/lessonSession';
import { capitalize, splitBlank } from '../application/lessonView';

/** Thanh trên 19–23: ✕ · tiến độ · (19: số mục). Figma bỏ pill sao (GAP-62). */
export function LessonTopBar({ progress, counter, onClose }: { progress: number; counter?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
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
      {counter ? <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textTertiary }]}>{counter}</Text> : null}
    </View>
  );
}

/** "CÂU n/N · DẠNG" + tiêu đề câu hỏi. */
export function QuestionHeader({ eyebrow, title }: { eyebrow: string; title: string }) {
  const theme = useTheme();
  return (
    <View style={styles.gap16}>
      <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]}>{eyebrow}</Text>
      <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]} accessibilityRole="header">
        {title}
      </Text>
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
export function WordCard({ word, vocab, playing, onPlay }: { word: string; vocab: Vocabulary | null; playing: boolean; onPlay: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const meta = [vocab?.ipa, vocab?.partOfSpeech ? t(`lesson.pos.${vocab.partOfSpeech}`, { defaultValue: vocab.partOfSpeech }) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={[styles.wordCard, { backgroundColor: theme.colors.bgSurface, borderColor: theme.colors.infoBg }]}>
      <View style={styles.flex}>
        <Text style={[theme.typeScale.display, { color: theme.colors.textPrimary }]}>{capitalize(word)}</Text>
        {meta ? <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{meta}</Text> : null}
      </View>
      <SpeakerButton url={vocab?.audioUrl ?? null} playing={playing} onPlay={onPlay} />
    </View>
  );
}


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
}: {
  url: string | null;
  playing: boolean;
  rate: number;
  error: boolean;
  onPlay: () => void;
  onRate: (r: number) => void;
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
        {disabled ? t('lesson.audio.unavailable') : error ? t('lesson.audio.error') : t('lesson.audio.replay')}
      </Text>
    </View>
  );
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
      <View style={styles.slots}>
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
              {filled ? <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]}>{letter}</Text> : null}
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
              {isUsed ? null : <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]}>{letter}</Text>}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.tileActions}>
        <Button
          size="sm"
          variant="ghost"
          label={t('lesson.spelling.undo')}
          disabled={locked || picked.length === 0}
          renderLeftIcon={(c, s) => <UIIcon name="Undo" size={s} color={c} />}
          onPress={() => onChange(picked.slice(0, -1))}
          testID="lesson-undo"
        />
        <Button
          size="sm"
          variant="ghost"
          label={t('lesson.spelling.clear')}
          disabled={locked || picked.length === 0}
          renderLeftIcon={(c, s) => <UIIcon name="Trash" size={s} color={c} />}
          onPress={() => onChange([])}
          testID="lesson-clear"
        />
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
          {before ? <Text style={[theme.typeScale.bodyLg, styles.italic, { color: theme.colors.textPrimary }]}>{`“${before}`}</Text> : null}
          <View style={styles.blankRow}>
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
            {after ? <Text style={[theme.typeScale.bodyLg, styles.italic, { color: theme.colors.textPrimary }]}>{`${after}”`}</Text> : null}
          </View>
        </View>
        {item.hint ? (
          <Text style={[theme.typeScale.body, { color: theme.colors.textTertiary }]}>{t('lesson.fill.hint', { hint: item.hint })}</Text>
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
              <Text style={[theme.typeScale.bodyStrong, { color: isUsed ? theme.colors.textDisabled : theme.colors.textPrimary }]}>{w}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Sheet đúng/sai (AnswerExplanationSheet 584:14002): đáy màn, bo trên 28, có tay cầm thu gọn. Sai: nền warn, Thỏ
 * Comfort, "Đáp án đúng" + chip, giải thích, nút Primary. Đúng: nền success, Thỏ Cheer, nút Success. Sai lần 3:
 * chữ riêng (FLOW-18).
 */
export function FeedbackSheet({ outcome, explanation, onContinue }: { outcome: AnswerOutcome; explanation: string | null; onContinue: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [collapsed, setCollapsed] = useState(false);
  const ok = outcome.kind === 'correct';
  const fg = ok ? theme.colors.successFg : theme.colors.warnFg;
  const message = ok ? t('lesson.feedback.correct') : outcome.kind === 'revealed' ? t('lesson.feedback.revealed') : t('lesson.feedback.wrong');
  return (
    <View
      style={[styles.sheet, { backgroundColor: ok ? theme.colors.successBg : theme.colors.warnBg, paddingBottom: insets.bottom + 16 }]}
      accessibilityLiveRegion="polite"
      testID={`lesson-feedback-${outcome.kind}`}
    >
      <Pressable
        onPress={() => setCollapsed((c) => !c)}
        accessibilityRole="button"
        accessibilityLabel={t(collapsed ? 'lesson.feedback.expand' : 'lesson.feedback.collapse')}
        style={styles.handle}
        hitSlop={8}
      >
        <View style={[styles.handleBar, { backgroundColor: theme.colors.bgDisabled }]} />
        <UIIcon name={collapsed ? 'CaretUp' : 'CaretDown'} size={16} color={theme.colors.iconDefault} />
      </Pressable>
      {collapsed ? null : (
        <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.gap12}>
          <View style={styles.mascotRow}>
            <Mascot pose={ok ? 'cheer' : 'comfort'} width={72} />
            <View style={styles.flex}>
              <ChatBubble message={message} size="sm" />
            </View>
          </View>
          {ok ? null : (
            <View style={styles.answerRow}>
              <Text style={[theme.typeScale.bodyStrong, styles.noShrink, { color: fg }]} numberOfLines={1} textBreakStrategy="simple">
                {t('lesson.feedback.answerIs')}
              </Text>
              <View style={[styles.answerChip, { backgroundColor: theme.colors.successBg, borderColor: theme.colors.successAccent }]}>
                <UIIcon name="Check" size={16} color={theme.colors.successFg} />
                <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.successFg }]}>{outcome.correctAnswer}</Text>
              </View>
            </View>
          )}
          {explanation ? (
            <Text style={[theme.typeScale.body, { color: fg }]}>
              <Text style={theme.typeScale.bodyStrong}>{t('lesson.feedback.explanation')}</Text> {explanation}
            </Text>
          ) : null}
        </ScrollView>
      )}
      <Button
        label={t('lesson.feedback.continue')}
        variant={ok ? 'success' : 'primary'}
        size="lg"
        fullWidth
        onPress={onContinue}
        testID="lesson-continue"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap12: { gap: 12 },
  gap16: { gap: 16 },
  italic: { fontStyle: 'italic' },
  noShrink: { flexShrink: 0 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wordCard: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 20, borderWidth: 2 },
  listen: { alignItems: 'center', gap: 8, paddingVertical: 6 },
  playBig: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  speed: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 999 },
  speedOpt: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 999 },
  // Ô co theo chiều rộng (tối đa 48 như Figma) để từ dài vẫn nằm một hàng.
  slots: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 10 },
  slot: { flex: 1, maxWidth: 48, height: 56, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingHorizontal: 24 },
  tile: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileActions: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  sentenceCard: { gap: 10, padding: 20, borderRadius: 20 },
  sentence: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 8 },
  blankRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  blank: { minWidth: 100, minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { minHeight: 44, paddingHorizontal: 20, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 8, paddingHorizontal: 20, gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  sheetScroll: { maxHeight: 277 },
  handle: { alignItems: 'center', gap: 2, minHeight: 28 },
  handleBar: { width: 40, height: 5, borderRadius: 999 },
  mascotRow: { flexDirection: 'row', alignItems: 'center' },
  answerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 6 },
  answerChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 2 },
});
