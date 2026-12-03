import { Calendar, ChartLineUp, CheckCircle, Clock, Envelope, Fire, Star, User } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDate, formatDateTime, formatNumber } from '@/core/format'
import { Avatar } from '@/core/ui/avatar'
import { InlineAlert } from '@/core/ui/inline-alert'
import type { LearnerDetail } from '../application/types'
import { LearnerStatusCell } from './LearnerStatusCell'

function InfoRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-gray-100 py-3 last:border-b-0">
      <span aria-hidden="true" className="text-gray-500">
        {icon}
      </span>
      <dt className="text-gray-500">{label}</dt>
      <dd className="ml-auto min-w-0 truncate text-right font-bold text-gray-900">{children}</dd>
    </div>
  )
}

function Tile({ icon, label, value, tone }: { icon: ReactNode; label: string; value: string; tone: string }) {
  return (
    <div className={`flex items-center gap-2.5 rounded-xl px-3.5 py-3 ${tone}`}>
      <span aria-hidden="true">{icon}</span>
      <span className="font-bold">{label}</span>
      <span className="ml-auto font-display text-heading font-extrabold">{value}</span>
    </div>
  )
}

/**
 * Hồ sơ và tóm tắt tiến độ của một người học (UC-16 bước 2, Admin.Accounts.Detail). Trạng thái hiển thị đúng như server trả.
 * Đình chỉ: hiện lý do mà người học thấy khi đăng nhập; Chờ xóa: chỉ xem (BR-33).
 */
export function LearnerProfileCard({ learner }: { learner: LearnerDetail }) {
  const { t } = useTranslation()
  const lastActive = learner.activity[0]?.occurredAt
  return (
    <section aria-label={t('learners.detail.profile')} className="flex flex-col gap-4 rounded-3xl border border-gray-200 bg-white p-6">
      <div className="flex flex-col items-center gap-2 text-center">
        <Avatar name={learner.fullName} src={learner.avatarUrl} className="size-22 text-title" />
        <h2 className="font-display text-heading font-extrabold text-gray-900">{learner.fullName}</h2>
        <LearnerStatusCell learner={learner} />
      </div>

      {learner.status === 'suspended' ? (
        <InlineAlert tone="info">
          <p className="font-extrabold">{t('learners.detail.suspendReason')}</p>
          <p className="font-semibold">{learner.suspendReason}</p>
        </InlineAlert>
      ) : null}
      {learner.status === 'pending_deletion' ? (
        <InlineAlert tone="info">
          <p className="font-extrabold">{t('learners.detail.pendingDeletion')}</p>
          <p className="font-semibold">{t('learners.detail.pendingDeletionBody', { date: formatDate(learner.deletionScheduledAt) })}</p>
        </InlineAlert>
      ) : null}

      <dl>
        <InfoRow icon={<Envelope size={20} />} label={t('learners.detail.email')}>
          <span title={learner.email}>{learner.email}</span>
        </InfoRow>
        {learner.username ? (
          <InfoRow icon={<User size={20} />} label={t('learners.detail.username')}>
            {learner.username}
          </InfoRow>
        ) : null}
        <InfoRow icon={<Calendar size={20} />} label={t('learners.detail.registered')}>
          {formatDate(learner.registeredAt)}
        </InfoRow>
        <InfoRow icon={<ChartLineUp size={20} />} label={t('learners.detail.level')}>
          {learner.cefrLevel ?? t('learners.list.noLevel')}
        </InfoRow>
        <InfoRow icon={<Clock size={20} />} label={t('learners.detail.lastActive')}>
          {lastActive ? formatDateTime(lastActive) : t('learners.detail.none')}
        </InfoRow>
      </dl>

      <div className="flex flex-col gap-2.5">
        <Tile icon={<Fire size={20} weight="fill" />} label={t('learners.detail.streak')} value={t('learners.detail.days', { n: formatNumber(learner.progress.streakDays) })} tone="bg-coral-100 text-coral-700" />
        <Tile icon={<Star size={20} weight="fill" />} label={t('learners.detail.stars')} value={formatNumber(learner.progress.stars)} tone="bg-amber-500/20 text-amber-700" />
        <Tile icon={<CheckCircle size={20} weight="fill" />} label={t('learners.detail.lessons')} value={t('learners.detail.lessonCount', { n: formatNumber(learner.progress.lessonsCompleted) })} tone="bg-success-bg text-success-fg" />
      </div>
    </section>
  )
}
