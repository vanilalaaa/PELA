import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useLearnerStats } from '../../../app/hooks/useLearnerStats';
import type { PracticeStackParamList } from '../../../app/navigation/types';
import { Button, Chip, InlineAlert, Mascot, Screen, StarRating } from '../../../core/ui/components';
import { useTheme } from '../../../core/ui/theme';
import { ListeningStatPills } from './ListeningStatPills';
import { useListeningResultViewModel } from './useListeningResultViewModel';

type Nav = NativeStackNavigationProp<PracticeStackParamList>;

/**
 * Kết quả bài nghe (UC-11, Listening.Result). Figma chưa có frame (GAP-91): dựng theo phong cách màn kết quả Writing.
 * Số câu đúng, sao (BR-16) và phần sao cộng thêm (BR-36) lấy nguyên từ server. Lời thoại tiếng Anh hiện sau khi nộp;
 * bản dịch tiếng Việt chỉ hiện khi người học bấm xem. Bài chờ đồng bộ chỉ có số câu đúng tạm tính tại máy.
 */
export function ListeningResultScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const { topic, sessionId, result: initial, provisional } = useRoute<RouteProp<PracticeStackParamList, 'ListeningResult'>>().params;
  const vm = useListeningResultViewModel(sessionId, initial);
  const r = vm.result;
  const stats = useLearnerStats();
  const card = [styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }];
  const eyebrow = (label: string) => (
    <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]} accessibilityRole="header">
      {label.toLocaleUpperCase()}
    </Text>
  );

  return (
    <Screen
      edges={['top', 'bottom']}
      contentStyle={styles.content}
      footer={
        <>
          <Button label={t('listening.result.another')} size="lg" fullWidth onPress={() => nav.popTo('ListeningClips', { topic })} testID="listening-result-another" />
          <Button label={t('listening.result.backToTopics')} variant="ghost" fullWidth onPress={() => nav.popTo('ListeningTopics')} testID="listening-result-topics" />
        </>
      }
      testID="listening-result"
    >
      {stats ? (
        <View style={styles.statsRow}>
          <ListeningStatPills stats={stats} />
        </View>
      ) : null}
      {r ? (
        <View style={[card, styles.centered]} testID="listening-result-score">
          {r.stars > 0 ? <Mascot pose="celebrate" width={110} /> : null}
          <Text style={[theme.typeScale.numberLg, { color: theme.colors.textBrand }]} accessibilityLabel={t('listening.result.scoreA11y', { correct: r.correctCount, total: r.totalQuestions })}>
            {r.correctCount}/{r.totalQuestions}
          </Text>
          <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textSecondary }]}>{t('listening.result.correctLabel')}</Text>
          <View style={styles.starsRow} accessible accessibilityLabel={t('listening.result.starsA11y', { count: r.stars })}>
            <StarRating value={r.stars} size={32} />
          </View>
          <Text style={[theme.typeScale.captionBold, { color: theme.colors.textSecondary }]} testID="listening-result-stars">
            {r.starsAdded > 0 ? t('listening.result.starsAdded', { count: r.starsAdded }) : t('listening.result.noNewStars')}
          </Text>
          {r.previousBest > 0 ? (
            <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{t('listening.result.previousBest', { count: r.previousBest })}</Text>
          ) : null}
        </View>
      ) : (
        <View style={[card, styles.centered]} testID="listening-result-pending">
          <Chip label={t('listening.result.pendingChip')} tone="amber" size="md" />
          {provisional ? (
            <Text style={[theme.typeScale.numberLg, { color: theme.colors.textBrand }]}>
              {provisional.correct}/{provisional.total}
            </Text>
          ) : null}
          <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>
            {t(provisional ? 'listening.result.pendingBody' : 'listening.result.pendingBodyNoScore')}
          </Text>
          {vm.syncFailed ? <InlineAlert tone="warn" message={t(vm.online ? 'listening.result.syncFailed' : 'listening.result.syncOffline')} /> : null}
          <Button label={t('listening.result.retrySync')} variant="secondary" loading={vm.syncing} disabled={!vm.online} onPress={() => void vm.retrySync()} testID="listening-result-retry" />
        </View>
      )}

      {r ? (
        <View style={card} testID="listening-result-questions">
          {eyebrow(t('listening.result.questionsTitle'))}
          {r.results.map((q, i) => (
            <View key={q.questionId} style={styles.qRow} testID={`listening-result-q-${i + 1}`}>
              <Chip label={t(q.correct ? 'listening.result.right' : 'listening.result.notRight')} tone={q.correct ? 'mint' : 'coral'} size="sm" />
              <Text style={[theme.typeScale.body, styles.flex, { color: theme.colors.textPrimary }]}>
                {t('listening.result.questionLine', { index: i + 1, chosen: q.selectedAnswer, correct: q.correctAnswer })}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {r && r.transcript.length > 0 ? (
        <View style={card} testID="listening-result-transcript">
          {eyebrow(t('listening.result.transcriptTitle'))}
          {r.transcript.map((line, i) => (
            <View key={i} style={styles.line}>
              <Text style={[theme.typeScale.bodyBold, { color: theme.colors.textBrand }]}>{line.speaker}</Text>
              <Text style={[theme.typeScale.bodyReading, { color: theme.colors.textPrimary }]}>{line.en}</Text>
              {vm.showVi ? <Text style={[theme.typeScale.body, styles.italic, { color: theme.colors.textSecondary }]}>{line.vi}</Text> : null}
            </View>
          ))}
          <Button
            label={t(vm.showVi ? 'listening.result.hideTranslation' : 'listening.result.showTranslation')}
            variant="secondary"
            onPress={vm.toggleVi}
            testID="listening-result-translate"
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 16 },
  statsRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  card: { padding: 20, gap: 10, alignItems: 'stretch' },
  center: { textAlign: 'center' },
  centered: { alignItems: 'center' },
  italic: { fontStyle: 'italic' },
  starsRow: { alignItems: 'center', paddingVertical: 4 },
  qRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { gap: 2, paddingVertical: 4 },
});
