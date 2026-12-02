import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, ConfirmDialog, InlineAlert, Mascot, Screen, Toast } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import type { UserCard } from '../application/types';
import { RowCard, UserRow } from './SocialParts';
import { useBlockedViewModel } from './useSocialViewModels';

/**
 * 42c Danh sách chặn (Figma 668:27650; hộp bỏ chặn 668:27896, trống 668:28191; UC-26, BR-31). Bỏ chặn có xác nhận và
 * nói rõ không khôi phục kết bạn trước đó.
 */
export function BlockedUsersScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const vm = useBlockedViewModel();
  const [target, setTarget] = useState<UserCard | null>(null);

  if (vm.status !== 'ready') {
    return (
      <Screen edges={['bottom']}>
        <LearningStateView
          kind={vm.status === 'loading' ? 'loading' : vm.status}
          onRetry={() => void vm.retry()}
          offlineBody={t('blocked.offlineBody')}
        />
      </Screen>
    );
  }

  return (
    <View style={styles.flex}>
      <Screen edges={['bottom']} contentStyle={styles.content}>
        <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('blocked.description')}</Text>
        {!vm.online ? <InlineAlert tone="info" message={t('friends.write')} testID="blocked-offline" /> : null}
        {vm.error ? <InlineAlert message={t('friends.error.unknown')} testID="blocked-error" /> : null}
        {vm.items.length === 0 ? (
          <View style={styles.empty}>
            <Mascot pose="reassure" width={100} />
            <Text style={[theme.typeScale.h3, styles.center, { color: theme.colors.textPrimary }]}>{t('blocked.emptyTitle')}</Text>
            <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('blocked.emptyBody')}</Text>
          </View>
        ) : (
          <RowCard>
            {vm.items.map((card) => (
              <UserRow
                key={card.userId}
                card={card}
                trailing={
                  <Button
                    size="sm"
                    variant="secondary"
                    label={t('blocked.unblock')}
                    disabled={!vm.online || vm.busy}
                    onPress={() => setTarget(card)}
                    testID={`blocked-unblock-${card.userId}`}
                  />
                }
                testID={`blocked-row-${card.userId}`}
              />
            ))}
          </RowCard>
        )}
      </Screen>

      <ConfirmDialog
        visible={target !== null}
        title={t('blocked.unblockTitle', { name: target?.fullName ?? '' })}
        message={t('blocked.unblockMessage', { name: target?.fullName ?? '' })}
        cancelLabel={t('common.cancel')}
        confirmLabel={t('blocked.unblock')}
        renderIcon={(c, s) => <UIIcon name="Undo" size={s} color={c} />}
        onCancel={() => setTarget(null)}
        onConfirm={() => {
          const c = target;
          setTarget(null);
          if (c) void vm.unblock(c);
        }}
        testID="blocked-dialog"
      />
      {vm.toast ? <Toast message={t('blocked.toast', { name: vm.toast.name })} nonce={vm.toast.nonce} onHide={vm.clearToast} testID="blocked-toast" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  content: { gap: 12 },
  center: { textAlign: 'center' },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 32 },
});
