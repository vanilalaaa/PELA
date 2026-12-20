import React from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog, Mascot } from '../../../core/ui/components';
import type { LogoutFlow } from './useLogoutFlow';

/** 50 Đăng xuất (Figma 667:25852): outbox trống → câu "đã lưu"; còn bài chưa đồng bộ → cảnh báo mất kết quả (BR-13). */
export function LogoutDialog({ flow, testID }: { flow: LogoutFlow; testID?: string }) {
  const { t } = useTranslation();
  const { state } = flow;
  const open = state !== null && state !== 'checking';
  const pending = open && state.kind === 'pending';
  return (
    <ConfirmDialog
      visible={open}
      title={t('profile.logout.title')}
      message={
        pending ? (state.count ? t('profile.logout.pending', { count: state.count }) : t('profile.logout.pendingUnknown')) : t('profile.logout.message')
      }
      cancelLabel={pending ? t('profile.logout.syncFirst') : t('common.cancel')}
      confirmLabel={pending ? t('profile.logout.anyway') : t('profile.logout.action')}
      destructive={pending}
      onCancel={pending ? flow.request : flow.cancel}
      onDismiss={flow.cancel}
      onConfirm={flow.confirm}
      illustration={<Mascot pose={pending ? 'comfort' : 'wave'} width={104} />}
      testID={testID}
    />
  );
}
