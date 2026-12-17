import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import type { PracticeStackParamList } from '../../../app/navigation/types';
import { Button, Chip, ProgressBar, Screen, StarRating, Toast } from '../../../core/ui/components';
import type { ChipTone, ProgressTone } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { criteriaRows, highlightSegments, scoreBand, scoreOutOfTen, submissionTitle } from '../application';
import type { ScoreBand, WritingIssue, WritingSubmission } from '../application';
import { PromptSourceChip } from './PromptSourceChip';
import { useWritingResultViewModel } from './useWritingResultViewModel';

type Nav = NativeStackNavigationProp<PracticeStackParamList>;

const BAND_CHIP: Record<ScoreBand, ChipTone> = { needsWork: 'coral', fair: 'sky', good: 'mint' };
const BAND_BAR: Record<ScoreBand, ProgressTone> = { needsWork: 'coral', fair: 'blue', good: 'mint' };
/** Điểm tối đa mỗi tiêu chí (Writing.Grade.Output: 0–25). */
const CRITERION_MAX = 25;

/**
 * 41 Kết quả chấm (UC-23, Writing.Grade.Output). Thêm so với Figma: 4 tiêu chí, sao (BR-18), từ đáng học Thêm/Bỏ qua
 * (BR-30, FLOW-7). Mức nhận xét theo số sao server trả, không đặt ngưỡng điểm ở client.
 */
export function WritingResultScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { submissionId } = useRoute<RouteProp<PracticeStackParamList, 'WritingResult'>>().params;
  const vm = useWritingResultViewModel(submissionId);

  useEffect(() => {
    if (vm.state.kind === 'notGraded') nav.replace('WritingGrading', { submissionId });
  }, [vm.state.kind, nav, submissionId]);

  if (vm.state.kind !== 'ready') {
    const kind =
      vm.state.kind === 'error'
        ? vm.state.error.kind === 'offline' || vm.state.error.kind === 'network'
          ? vm.state.error.kind
          : 'unknown'
        : 'loading';
    return (
      <Screen edges={['bottom']}>
        <LearningStateView kind={kind} onRetry={() => void vm.retry()} offlineBody={t('writing.result.offlineBody')} />
      </Screen>
    );
  }

  const sub = vm.state.submission;
  const stars = sub.starsEarned ?? 0;
  const band = scoreBand(stars);
  const promptTitle = submissionTitle({ ...sub, text: sub.submittedText });
  const card = [styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.card }];
  const eyebrow = (label: string) => (
    <Text style={[theme.typeScale.eyebrow, { color: theme.colors.textTertiary }]} accessibilityRole="header">
      {label.toLocaleUpperCase()}
    </Text>
  );

  return (
    <View style={styles.flex}>
      <Screen
        edges={['bottom']}
        contentStyle={styles.content}
        footer={
          <>
            {/* popTo: về Hub có sẵn trong stack, kèm tab cần mở. */}
            <Button
              label={t('writing.result.another')}
              size="lg"
              fullWidth
              onPress={() => nav.popTo('WritingHub', { tab: 'prompts' })}
              testID="writing-result-another"
            />
            <Button
              label={t('writing.result.backToHub')}
              variant="ghost"
              fullWidth
              onPress={() => nav.popTo('WritingHub', { tab: 'submitted' })}
              testID="writing-result-back"
            />
          </>
        }
        testID="writing-result"
      >
        {/* Đề đã làm và nguồn đề (AI tạo / Tự do). */}
        <View style={card} testID="writing-result-prompt">
          <View style={styles.promptHead}>
            <View style={styles.flex}>{eyebrow(t(sub.promptSource === 'freeform' ? 'writing.compose.freeformLabel' : 'writing.compose.promptLabel'))}</View>
            <PromptSourceChip source={sub.promptSource} testID="writing-result-source" />
          </View>
          {promptTitle ? (
            <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]} numberOfLines={3} testID="writing-result-title">
              {promptTitle}
            </Text>
          ) : null}
        </View>

        {/* Điểm (Figma ScoreScale): thang 10, mức theo sao. */}
        <View style={card} testID="writing-result-score">
          <View style={styles.scoreRow}>
            <Text style={[theme.typeScale.numberLg, { color: theme.colors.textBrand }]}>{scoreOutOfTen(sub.score ?? 0)}</Text>
            <Text style={[theme.typeScale.bodyStrong, styles.outOf, { color: theme.colors.textTertiary }]}>/10</Text>
            <View style={styles.flex} />
            <Chip label={t(`writing.band.${band}`)} tone={BAND_CHIP[band]} size="md" />
          </View>
          <ProgressBar progress={(sub.score ?? 0) / 100} tone={BAND_BAR[band]} height={10} />
          <View style={styles.starsRow} accessible accessibilityLabel={t('writing.result.starsA11y', { count: stars })}>
            <StarRating value={stars} size={28} />
            <Text style={[theme.typeScale.captionBold, { color: theme.colors.textSecondary }]}>{t('writing.result.stars', { count: stars })}</Text>
          </View>
        </View>

        <Criteria sub={sub} cardStyle={card} eyebrow={eyebrow} />

        {/* Bài viết, lỗi tô tại đúng vị trí server trả về. */}
        <View style={card}>
          {eyebrow(t('writing.result.yourText'))}
          <Text style={[theme.typeScale.bodyReading, { color: theme.colors.textPrimary }]} testID="writing-result-text">
            {highlightSegments(sub.submittedText, sub.issues).map((seg, i) =>
              seg.issue ? (
                <Text
                  key={i}
                  style={[
                    styles.mark,
                    seg.issue.severity === 'error' ? [theme.typeScale.bodyBold, { color: theme.colors.warnFg }] : { color: theme.colors.textLink },
                  ]}
                >
                  {seg.text}
                </Text>
              ) : (
                seg.text
              ),
            )}
          </Text>
        </View>

        {sub.issues.length > 0 ? (
          <View style={card}>
            {eyebrow(t('writing.result.issues'))}
            {sub.issues.map((issue) => (
              <IssueRow key={issue.issueId} issue={issue} />
            ))}
          </View>
        ) : null}

        {sub.rewrites.length > 0 ? (
          <View style={card}>
            {eyebrow(t('writing.result.rewrites'))}
            {sub.rewrites.map((line, i) => (
              <View key={i} style={styles.rewrite}>
                <UIIcon name="Reply" size={20} color={theme.colors.successFg} />
                <Text style={[theme.typeScale.bodyStrong, styles.flex, { color: theme.colors.textPrimary }]}>{line}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {sub.comment ? (
          <View style={card}>
            {eyebrow(t('writing.result.comment'))}
            <Text style={[theme.typeScale.body, { color: theme.colors.textPrimary }]}>{sub.comment}</Text>
          </View>
        ) : null}

        {vm.suggestions.length > 0 ? (
          <View style={card} testID="writing-result-vocab">
            {eyebrow(t('writing.result.vocab'))}
            {vm.suggestions.map((s) => {
              const decided = s.status !== 'suggested';
              return (
                <View key={s.suggestionId} style={[styles.vocab, { borderColor: theme.colors.borderDefault, borderRadius: theme.radii.answer }]}>
                  <View style={styles.vocabHead}>
                    <Text style={[theme.typeScale.bodyBold, { color: theme.colors.textPrimary }]}>{s.word}</Text>
                    {s.cefrLevel ? <Chip label={s.cefrLevel} tone="neutral" /> : null}
                    <View style={styles.flex} />
                    {decided ? (
                      <Chip
                        label={t(`writing.vocabStatus.${s.status}`)}
                        tone={s.status === 'dismissed' ? 'neutral' : 'mint'}
                        testID={`writing-vocab-status-${s.suggestionId}`}
                      />
                    ) : null}
                  </View>
                  <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{s.meaningVi}</Text>
                  <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>
                    {t(`writing.reason.${s.reason}`, { form: s.learnerForm })}
                  </Text>
                  {!decided ? (
                    <View style={styles.vocabActions}>
                      <Button
                        label={t('writing.result.add')}
                        size="sm"
                        variant="soft"
                        loading={vm.busy === s.suggestionId}
                        disabled={!!vm.busy}
                        onPress={() => void vm.act('add', s.suggestionId)}
                        testID={`writing-vocab-add-${s.suggestionId}`}
                      />
                      <Button
                        label={t('writing.result.dismiss')}
                        size="sm"
                        variant="ghost"
                        disabled={!!vm.busy}
                        onPress={() => void vm.act('dismiss', s.suggestionId)}
                        testID={`writing-vocab-dismiss-${s.suggestionId}`}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}
      </Screen>
      {vm.toast ? (
        <Toast
          message={t(`writing.result.toast.${vm.toast.kind}`)}
          tone={['added', 'autoAdded', 'dismissed'].includes(vm.toast.kind) ? 'success' : 'warn'}
          nonce={vm.toast.nonce}
          onHide={vm.clearToast}
          testID="writing-result-toast"
        />
      ) : null}
    </View>
  );
}

function Criteria({
  sub,
  cardStyle,
  eyebrow,
}: {
  sub: WritingSubmission;
  cardStyle: React.ComponentProps<typeof View>['style'];
  eyebrow: (label: string) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const rows = criteriaRows(sub.criteria);
  if (!rows) return null;
  return (
    <View style={cardStyle} testID="writing-result-criteria">
      {eyebrow(t('writing.result.criteria'))}
      {rows.map((r) => (
        <View key={r.key} style={styles.criterion}>
          <View style={styles.criterionHead}>
            <Text style={[theme.typeScale.bodyStrong, styles.flex, { color: theme.colors.textPrimary }]}>{t(`writing.criteria.${r.key}`)}</Text>
            <Text style={[theme.typeScale.captionBold, { color: theme.colors.textSecondary }]}>
              {r.score}/{CRITERION_MAX}
            </Text>
          </View>
          <ProgressBar progress={r.score / CRITERION_MAX} height={8} />
        </View>
      ))}
    </View>
  );
}

/** Một lỗi (Figma DiffLine): đoạn sai gạch ngang, đoạn sửa nền xanh, giải thích tiếng Việt. */
function IssueRow({ issue }: { issue: WritingIssue }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={styles.issue} testID={`writing-issue-${issue.issueId}`}>
      <View style={styles.issueHead}>
        <Chip label={t(`writing.category.${issue.category}`)} tone={issue.severity === 'error' ? 'coral' : 'sky'} />
        {issue.severity === 'suggestion' ? (
          <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{t('writing.result.suggestionOnly')}</Text>
        ) : null}
      </View>
      <Text style={[theme.typeScale.body, { color: theme.colors.textPrimary }]}>
        <Text style={[styles.strike, { color: theme.colors.warnFg }]}>{issue.original}</Text>
        {'  →  '}
        {issue.suggestion ? (
          <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.successFg, backgroundColor: theme.colors.successBg }]}>
            {` ${issue.suggestion} `}
          </Text>
        ) : (
          <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{t('writing.result.remove')}</Text>
        )}
      </Text>
      <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{issue.explanationVi}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 16 },
  card: { padding: 16, gap: 10 },
  promptHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  outOf: { paddingBottom: 6 },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { textDecorationLine: 'underline' },
  strike: { textDecorationLine: 'line-through' },
  issue: { gap: 6, paddingVertical: 4 },
  issueHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rewrite: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  criterion: { gap: 4 },
  criterionHead: { flexDirection: 'row', alignItems: 'center' },
  vocab: { borderWidth: 1, padding: 12, gap: 4 },
  vocabHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  vocabActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
