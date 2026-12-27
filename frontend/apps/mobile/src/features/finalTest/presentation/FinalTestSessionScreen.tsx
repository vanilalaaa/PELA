import React, { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AnswerOption, Button, ConfirmDialog, InlineAlert, Screen } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { BlankSentence, LessonTopBar, LetterTiles, ListenPanel, QuestionHeader, WordCard } from '../../practice/presentation/QuestionParts';
import { audioMissing } from '../application/finalTestUseCases';
import { useFinalTestSessionViewModel } from './useFinalTestViewModels';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * Màn câu hỏi Final Test (GAP-4): dùng lại bố cục 20–23, "Câu n/N", không báo đúng/sai từng câu, không quay lại câu
 * trước, không đồng hồ (FLOW-10). Câu cuối "Nộp bài" có xác nhận. Thoát giữ bài làm; lần sau tiếp tục đúng bộ câu.
 */
export function FinalTestSessionScreen() {
  const { t } = useTranslation();
  const nav = useNavigation<Nav>();
  const { topicId } = useRoute<RouteProp<RootStackParamList, 'FinalTestSession'>>().params;
  const [confirm, setConfirm] = useState<'exit' | 'submit' | null>(null);
  const vm = useFinalTestSessionViewModel(
    topicId,
    (result) => nav.replace('FinalTestResult', { topicId, result, status: result.status }),
    (status) => (status ? nav.replace('FinalTestResult', { topicId, result: null, status }) : nav.goBack()),
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setConfirm('exit');
      return true;
    });
    return () => sub.remove();
  }, []);

  const q = vm.question;
  if (!q) {
    return (
      <Screen>
        <LearningStateView kind={vm.missing ? 'unknown' : 'loading'} onRetry={() => nav.goBack()} />
      </Screen>
    );
  }

  const selected = vm.selection?.kind === 'option' ? vm.selection.value : null;
  const options = (
    <View style={styles.gap12}>
      {q.options.map((o, i) => (
        <AnswerOption
          key={o}
          keyLabel={KEYS[i]}
          label={o}
          state={o === selected ? 'selected' : 'idle'}
          onPress={() => vm.select({ kind: 'option', value: o })}
          testID={`ft-option-${i}`}
        />
      ))}
    </View>
  );

  let body: React.ReactNode;
  switch (q.type) {
    case 'mcq':
      body = (
        <>
          <WordCard word={q.prompt} vocab={null} playing={false} onPlay={() => undefined} />
          {options}
        </>
      );
      break;
    case 'listen_choose':
      body = (
        <>
          <ListenPanel
            url={q.audioUrl}
            playing={vm.playing}
            rate={vm.rate}
            error={vm.audioError}
            unavailableLabel={audioMissing(q) ? t('finalTest.session.audioMissing') : undefined}
            onPlay={() => void vm.play(q.audioUrl)}
            onRate={(r) => {
              vm.setRate(r);
              void vm.play(q.audioUrl, r);
            }}
          />
          {options}
        </>
      );
      break;
    case 'spelling':
      body = (
        <LetterTiles
          slots={q.answerLength ?? 0}
          options={q.options}
          picked={vm.selection?.kind === 'letters' ? vm.selection.picked : []}
          onChange={(picked) => vm.select({ kind: 'letters', picked })}
          locked={false}
        />
      );
      break;
    case 'fill_blank':
      body = (
        <BlankSentence
          prompt={q.prompt}
          options={q.options}
          hint={q.hint}
          value={selected}
          state="idle"
          onChange={(v) => vm.select(v === null ? null : { kind: 'option', value: v })}
          locked={false}
        />
      );
      break;
  }

  return (
    <Screen
      contentStyle={styles.gap16}
      footerDivider
      footer={
        <>
          {vm.submitError ? (
            <InlineAlert
              message={t(`finalTest.submitError.${vm.submitError}`)}
              action={vm.submitError === 'offline' ? undefined : <Button size="sm" variant="ghost" label={t('common.retry')} onPress={vm.submit} />}
              testID="ft-submit-error"
            />
          ) : null}
          <Button
            label={t(vm.isLast ? 'finalTest.session.submit' : 'finalTest.session.next')}
            size="lg"
            fullWidth
            disabled={!vm.canNext}
            loading={vm.submitting}
            onPress={() => (vm.isLast ? setConfirm('submit') : vm.next())}
            testID="ft-next"
          />
        </>
      }
    >
      <LessonTopBar progress={(vm.number.n - 1) / Math.max(vm.number.total, 1)} position={vm.number.n} total={vm.number.total} onClose={() => setConfirm('exit')} />
      <QuestionHeader
        eyebrow={t(vm.topicName ? 'finalTest.session.eyebrow' : 'finalTest.session.eyebrowNoTopic', { topic: vm.topicName })}
        title={q.type === 'spelling' ? `${t('lesson.question.title.spelling')} ${q.prompt}` : t(`lesson.question.title.${q.type}`)}
      />
      {body}
      <ConfirmDialog
        visible={confirm !== null}
        title={t(confirm === 'submit' ? 'finalTest.session.submitTitle' : 'finalTest.session.exitTitle')}
        message={t(confirm === 'submit' ? 'finalTest.session.submitMessage' : 'finalTest.session.exitMessage')}
        cancelLabel={t(confirm === 'submit' ? 'common.cancel' : 'finalTest.session.keepGoing')}
        confirmLabel={t(confirm === 'submit' ? 'finalTest.session.submit' : 'finalTest.session.exit')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const c = confirm;
          setConfirm(null);
          if (c === 'submit') vm.submit();
          else {
            vm.leave();
            nav.goBack();
          }
        }}
        renderIcon={(c, sz) => (confirm === 'submit' ? <PelaIcon name="Exam" size={sz} /> : <UIIcon name="Logout" size={sz} color={c} />)}
        testID="ft-dialog"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap12: { gap: 12 },
  gap16: { gap: 16 },
});
