import React from 'react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '../../../core/ui/components';
import type { AccountAlert } from './useAccountViewModels';

/** Banner lỗi chung của các màn tài khoản (mất mạng, quá nhiều lần, lỗi không rõ). */
export function AccountAlertView({ alert }: { alert: { kind: AccountAlert; retryAfterSec?: number | null } | null }) {
  const { t } = useTranslation();
  if (!alert?.kind) return null;
  if (alert.kind === 'tooMany') {
    return (
      <InlineAlert
        testID="account-alert"
        message={t('account.alert.tooMany')}
        detail={alert.retryAfterSec ? t('account.alert.tooManyWait', { count: alert.retryAfterSec }) : t('account.alert.tooManyLater')}
      />
    );
  }
  return <InlineAlert testID="account-alert" message={t(alert.kind === 'offline' ? 'account.alert.offline' : 'account.alert.unknown')} />;
}

/** Banner thông tin khi không có mạng (PRE-2): thao tác ghi bị khóa. */
export function AccountOfflineNotice({ online }: { online: boolean }) {
  const { t } = useTranslation();
  return online ? null : <InlineAlert tone="info" message={t('account.offline')} testID="account-offline" />;
}
