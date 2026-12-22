import React from 'react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '../../../core/ui/components';
import { formatDateTime } from '../../../core/ui/logic/dateFormat';
import type { AlertState } from './useAccountViewModels';

/** Banner lỗi chung của các màn tài khoản (mất mạng, quá nhiều lần, lỗi không rõ). */
export function AccountAlertView({ alert }: { alert: AlertState | null }) {
  const { t, i18n } = useTranslation();
  if (!alert?.kind) return null;
  if (alert.kind === 'tooMany') {
    const until = alert.lockedUntil ? formatDateTime(alert.lockedUntil, i18n.language) : null;
    const detail = until
      ? t('account.alert.lockedUntil', { time: until })
      : alert.retryAfterSec
        ? t('account.alert.tooManyWait', { count: alert.retryAfterSec })
        : t('account.alert.tooManyLater');
    return (
      <InlineAlert
        testID="account-alert"
        message={t('account.alert.tooMany')}
        detail={detail}
      />
    );
  }
  const key = alert.kind === 'offline' ? 'account.alert.offline' : alert.kind === 'passwordNotSet' ? 'account.alert.passwordNotSet' : 'account.alert.unknown';
  return <InlineAlert testID="account-alert" message={t(key)} />;
}

/** Banner thông tin khi không có mạng (PRE-2): thao tác ghi bị khóa. */
export function AccountOfflineNotice({ online }: { online: boolean }) {
  const { t } = useTranslation();
  return online ? null : <InlineAlert tone="info" message={t('account.offline')} testID="account-offline" />;
}
