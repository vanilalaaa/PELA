import React from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox, ConfirmDialog, Mascot } from '../../../core/ui/components';
import { pendingMessage } from './pendingMessage';
import type { LogoutFlow } from './useLogoutFlow';

/**
 * 50 Đăng xuất (Figma 667:25852): outbox trống → câu "đã lưu"; còn bài chưa đồng bộ → cảnh báo mất kết quả (BR-13).
 * Ô "Đăng xuất trên mọi thiết bị" (Auth.Logout.MultiDevice) không có trên Figma: GAP cần duyệt.
 */
export function LogoutDialog({ flow, testID }: { flow: LogoutFlow; testID?: string }) {
  const { t } = useTranslation();
  const { state } = flow;
  const open = state !== null && state !== 'checking';
  const pending = open && state.kind === 'pending';
  return (
    <ConfirmDialog
      visible={open}
      title={t('profile.logout.title')}
      message={pending ? pendingMessage(t, state, 'logout') : t('profile.logout.message')}
      cancelLabel={pending ? t('profile.logout.syncFirst') : t('common.cancel')}
      confirmLabel={pending ? t('profile.logout.anyway') : t('profile.logout.action')}
      destructive={pending}
      onCancel={pending ? flow.request : flow.cancel}
      onDismiss={flow.cancel}
      onConfirm={flow.confirm}
      illustration={<Mascot pose={pending ? 'comfort' : 'wave'} width={104} />}
      testID={testID}
    >
      <Checkbox
        checked={flow.allDevices}
        onChange={flow.setAllDevices}
        label={t('profile.logout.allDevices')}
        testID={testID ? `${testID}-all-devices` : undefined}
      />
    </ConfirmDialog>
  );
}
