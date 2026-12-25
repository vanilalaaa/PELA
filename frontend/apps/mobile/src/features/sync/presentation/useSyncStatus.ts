import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { syncStatusView } from '../application/syncStatusView';

/** Trạng thái đồng bộ cho hàng "Đồng bộ dữ liệu" ở Cài đặt; chạm để đồng bộ ngay. */
export function useSyncStatus() {
  const { t } = useTranslation();
  const { sync } = useUseCases();
  const status = useSyncExternalStore(sync.worker.subscribe, sync.worker.status);
  const online = useOnlineStatus();
  const view = syncStatusView(status, online, Date.now());
  return {
    label: t(`settings.sync.${view.key}`, { time: view.time ?? '' }),
    running: status.running,
    online,
    syncNow: () => void sync.worker.request('manual'),
  };
}
