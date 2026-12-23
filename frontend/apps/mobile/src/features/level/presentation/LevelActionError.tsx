import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, InlineAlert } from '../../../core/ui/components';
import type { CefrLevel } from '../../../domain/types';
import type { StartError } from '../application/levelUseCases';

const MESSAGE: Record<Exclude<StartError['kind'], 'inProgress'>, string> = {
  network: 'level.error.network',
  unknown: 'level.error.unknown',
  unavailable: 'level.error.unavailable',
  staleTarget: 'level.error.staleTarget',
};

/**
 * Lỗi khi bắt đầu hoặc xuống cấp (47, 47b). Đang dở bài của cấp khác: kèm nút "Làm tiếp" mở lượt đó. Cấp vừa đổi ở nơi
 * khác mà màn không có ô chọn cấp (47b): kèm nút "Chọn lại cấp" khi có `onChooseAgain`.
 */
export function LevelActionError({
  error,
  busy,
  onResume,
  onChooseAgain,
}: {
  error: StartError;
  busy: boolean;
  onResume: (level: CefrLevel) => void;
  onChooseAgain?: () => void;
}) {
  const { t } = useTranslation();
  if (error.kind === 'staleTarget' && onChooseAgain) {
    return (
      <View style={styles.stack}>
        <InlineAlert message={t(MESSAGE.staleTarget)} />
        <Button label={t('level.error.chooseAgain')} variant="secondary" onPress={onChooseAgain} testID="level-choose-again" />
      </View>
    );
  }
  if (error.kind !== 'inProgress') return <InlineAlert message={t(MESSAGE[error.kind])} />;
  return (
    <View style={styles.stack}>
      <InlineAlert tone="info" message={t('level.error.inProgress', { level: error.level })} />
      <Button label={t('level.error.resume')} variant="secondary" loading={busy} onPress={() => onResume(error.level)} testID="level-resume-other" />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 8 } });
