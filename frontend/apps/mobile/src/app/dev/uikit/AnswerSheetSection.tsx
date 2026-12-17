import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AnswerSheet, TranscriptToggle } from '../../../core/ui/components';
import { useTheme } from '../../../core/ui/theme';
import { ListeningTranscriptPanel } from '../../../features/listening/presentation/ListeningTranscriptPanel';
import { Caption, Section } from './Section';

// Dữ liệu mẫu của màn dev (không phải chữ giao diện).
const ANSWER = 'He is going to his cousin’s birthday party.';
const EXPLANATION = 'Nam nói “It’s my cousin’s birthday party on Sunday.” nên không đi công viên được.';
const LINES = [
  { speaker: 'Linh', en: 'Nam, do you want to go to the park on Sunday?', vi: 'Nam ơi, Chủ nhật đi công viên không?' },
  { speaker: 'Nam', en: 'Sorry, I can’t. It’s my cousin’s birthday party on Sunday.', vi: 'Tiếc quá, Chủ nhật là tiệc sinh nhật em họ mình.' },
];

/** DevUiKit: AnswerSheet đúng / sai, mở / thu gọn, có lời thoại. Mỗi mẫu nằm trong khung riêng vì sheet ghim đáy khung; khung tràn hết bề ngang như màn thật. */
export function AnswerSheetSection() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(true);
  const sample = (correct: boolean, height: number, extra?: { collapsed?: boolean; children?: React.ReactNode }) => (
    <View style={[styles.frame, { height, marginHorizontal: -theme.spacing.screenGutter, borderColor: theme.colors.borderDefault }]}>
      <AnswerSheet
        correct={correct}
        message={t(correct ? 'listening.session.correct' : 'listening.session.wrong')}
        answer={correct ? undefined : { label: t('listening.session.answerIs'), value: ANSWER }}
        explanation={{ label: t('listening.session.explanation'), text: EXPLANATION }}
        summary={correct ? { label: t('listening.session.correctShort') } : { label: t('listening.session.answerIs'), value: ANSWER }}
        defaultCollapsed={extra?.collapsed}
        expandLabel={t('listening.session.sheetExpand')}
        collapseLabel={t('listening.session.sheetCollapse')}
        continueLabel={t('listening.session.next')}
        onContinue={() => undefined}
      >
        {extra?.children}
      </AnswerSheet>
    </View>
  );
  return (
    <Section title="AnswerSheet">
      <Caption>Correct</Caption>
      {sample(true, 420)}
      <Caption>Wrong</Caption>
      {sample(false, 560)}
      <Caption>Collapsed · Correct / Wrong</Caption>
      {sample(true, 180, { collapsed: true })}
      {sample(false, 180, { collapsed: true })}
      <Caption>Wrong · Transcript</Caption>
      {sample(false, 720, {
        children: (
          <>
            <TranscriptToggle
              label={t(open ? 'listening.session.transcriptHide' : 'listening.session.transcriptShow')}
              open={open}
              onPress={() => setOpen((v) => !v)}
            />
            {open ? <ListeningTranscriptPanel lines={LINES} evidenceLine={1} /> : null}
          </>
        ),
      })}
    </Section>
  );
}

const styles = StyleSheet.create({
  frame: { borderWidth: 1, borderStyle: 'dashed', overflow: 'hidden' },
});
