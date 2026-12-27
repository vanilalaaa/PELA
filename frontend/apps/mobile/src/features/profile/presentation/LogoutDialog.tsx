import React from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox, ConfirmDialog, InlineAlert, Mascot } from '../../../core/ui/components';
import { pendingMessage } from './pendingMessage';
import type { LogoutFlow } from './useLogoutFlow';

/**
 * 50 Đăng xuất (Figma 667:25852): outbox trống → câu "đã lưu"; còn bài chưa đồng bộ → cảnh báo mất kết quả (BR-13).
 * Ô "Đăng xuất trên mọi thiết bị" (Auth.Logout.MultiDevice) không có trên Figma (GAP-149): offline thì khóa kèm lời giải thích;
 * server lỗi thì hộp mở lại kèm lời báo chưa đăng xuất được trên các thiết bị khác.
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
      busy={flow.busy}
      testID={testID}
    >
      <Checkbox
        checked={flow.allDevices}
        onChange={flow.setAllDevices}
        disabled={!flow.online || flow.busy}
        label={t('profile.logout.allDevices')}
        testID={testID ? `${testID}-all-devices` : undefined}
      />
      {flow.online ? null : (
        <InlineAlert tone="info" plain message={t('profile.logout.allDevicesOffline')} testID={testID ? `${testID}-all-devices-offline` : undefined} />
      )}
      {flow.allDevicesFailed ? (
        <InlineAlert message={t('profile.logout.allDevicesFailed')} testID={testID ? `${testID}-all-devices-failed` : undefined} />
      ) : null}
    </ConfirmDialog>
  );
}
