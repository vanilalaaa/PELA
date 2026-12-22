import { useTranslation } from 'react-i18next'
import { shortId, type ActivityEntry } from '@/core/application/adminActivity'

/** Chữ cột Đối tượng: loại đối tượng + id rút gọn (đến khi có `targetLabel`, API-70). */
export function useTargetText(): (entry: Pick<ActivityEntry, 'targetEntity' | 'targetId'>) => string {
  const { t } = useTranslation()
  return (e) => {
    const entity = t(`activity.entity.${e.targetEntity}`, { defaultValue: e.targetEntity })
    return e.targetId ? `${entity} · ${shortId(e.targetId)}` : entity
  }
}
