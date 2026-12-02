import { ArrowLeft } from '@phosphor-icons/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { Button } from '@/core/ui/button'
import { EmptyState } from '@/core/ui/empty-state'
import { ErrorState } from '@/core/ui/error-state'
import { PageHeader } from '@/core/ui/page-header'
import { Skeleton } from '@/core/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/core/ui/tabs'
import { canDelete, canSuspend, canUnsuspend } from '../application/learnerActions'
import { mapLearnerError } from '../application/learnerErrors'
import { DeleteLearnerDialog } from './DeleteLearnerDialog'
import { LearnerActivityTab } from './LearnerActivityTab'
import { LearnerProfileCard } from './LearnerProfileCard'
import { LearnerReportsPanel } from './LearnerReportsPanel'
import { SuspendLearnersDialog } from './SuspendLearnersDialog'
import { UnsuspendLearnersDialog } from './UnsuspendLearnersDialog'
import { useLearnerDetail } from './useLearnersData'

const TABS = ['activity', 'reports'] as const
type Tab = (typeof TABS)[number]

/**
 * Chi tiết tài khoản `/learners/:userId` (UC-16 bước 2): hồ sơ và tiến độ bên trái; bên phải tab Hoạt động gần đây và Report.
 * Tab nằm trên URL (`?tab=`). Id không tồn tại và id của Admin cho cùng một màn "Không tìm thấy" (UC-16 E1).
 */
export function LearnerDetailPage() {
  const { t } = useTranslation()
  const { userId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const detail = useLearnerDetail(userId)
  useDocumentTitle(t('pages.learnerDetail'))
  const [dialog, setDialog] = useState<'suspend' | 'unsuspend' | 'delete' | null>(null)
  const tab: Tab = TABS.find((x) => x === params.get('tab')) ?? 'activity'

  const back = (
    <Button asChild variant="ghost">
      <Link to="/learners">
        <ArrowLeft aria-hidden="true" size={18} weight="bold" />
        {t('learners.detail.back')}
      </Link>
    </Button>
  )

  if (detail.isError) {
    const notFound = mapLearnerError(detail.error).kind === 'notFound'
    return (
      <>
        <PageHeader title={t('pages.learnerDetail')} actions={back} />
        <div className="px-7 py-6">
          {notFound ? (
            <EmptyState title={t('learners.errors.notFound')} description={t('learners.errors.notFoundBody')} />
          ) : (
            <ErrorState onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
          )}
        </div>
      </>
    )
  }

  if (!detail.data) {
    return (
      <>
        <PageHeader title={t('pages.learnerDetail')} actions={back} />
        <div aria-busy="true" aria-label={t('common.loading')} className="grid grid-cols-[22.5rem_1fr] gap-6 px-7 py-6">
          <Skeleton className="h-[40rem] rounded-3xl" />
          <Skeleton className="h-80 rounded-3xl" />
        </div>
      </>
    )
  }

  const learner = detail.data
  // Chờ xóa chỉ xem: không có nút thao tác. Đình chỉ và Gỡ đình chỉ loại trừ nhau theo trạng thái server trả.
  const actions = (
    <>
      {back}
      {canSuspend(learner) ? (
        <Button variant="secondary" onClick={() => setDialog('suspend')}>
          {t('learners.actions.suspend')}
        </Button>
      ) : null}
      {canUnsuspend(learner) ? (
        <Button variant="secondary" onClick={() => setDialog('unsuspend')}>
          {t('learners.actions.unsuspend')}
        </Button>
      ) : null}
      {canDelete(learner) ? (
        <Button variant="destructive-soft" onClick={() => setDialog('delete')}>
          {t('learners.actions.delete')}
        </Button>
      ) : null}
    </>
  )
  return (
    <>
      <PageHeader title={t('pages.learnerDetail')} actions={actions} />
      <DeleteLearnerDialog target={dialog === 'delete' ? learner : null} graceDays={learner.deletionGraceDays} onClose={() => setDialog(null)} />
      <SuspendLearnersDialog targets={dialog === 'suspend' ? [learner] : null} onClose={() => setDialog(null)} />
      <UnsuspendLearnersDialog targets={dialog === 'unsuspend' ? [learner] : null} onClose={() => setDialog(null)} />
      <div className="grid grid-cols-[22.5rem_minmax(0,1fr)] items-start gap-6 px-7 py-6">
        <LearnerProfileCard learner={learner} />
        <Tabs value={tab} onValueChange={(next) => setParams({ tab: next }, { replace: true })} className="rounded-3xl border border-gray-200 bg-white p-6">
          <TabsList>
            <TabsTrigger value="activity">{t('learners.detail.tabs.activity')}</TabsTrigger>
            <TabsTrigger value="reports">{t('learners.detail.tabs.reports')}</TabsTrigger>
          </TabsList>
          <TabsContent value="activity" className="mt-4">
            <LearnerActivityTab activity={learner.activity} />
          </TabsContent>
          <TabsContent value="reports" className="mt-4">
            <LearnerReportsPanel about={learner.reportsAbout} by={learner.reportsBy} />
          </TabsContent>
        </Tabs>
      </div>
    </>
  )
}
