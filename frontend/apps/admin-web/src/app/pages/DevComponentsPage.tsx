import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import adminAuth from '@pela/fixtures/mock/admin-auth.json'
import { i18n } from '@/core/infrastructure/i18n'
import devVi from '@/core/infrastructure/i18n/locales/dev.vi.json'
import { Button } from '@/core/ui/button'
import { ConfirmDialog } from '@/core/ui/confirm-dialog'
import { CopyButton } from '@/core/ui/copy-button'
import { EmptyState } from '@/core/ui/empty-state'
import { ErrorState } from '@/core/ui/error-state'
import { LoadingButton } from '@/core/ui/loading-button'
import { notify } from '@/core/ui/notify'
import { OfflineBanner } from '@/core/ui/offline-banner'
import { PageHeader } from '@/core/ui/page-header'
import { TableSkeleton } from '@/core/ui/table-skeleton'

// Chữ của trang demo nằm ở dev.vi.json, nạp khi trang này được mở nên bản build thật không chứa.
i18n.addResourceBundle('vi', 'translation', devVi, true, true)

type Dlg = 'normal' | 'destructive' | 'pending' | null

/** /dev (chỉ có khi chạy dev): trang demo mọi component dùng chung ở mọi trạng thái. */
export default function DevComponentsPage() {
  const { t } = useTranslation()
  const [dialog, setDialog] = useState<Dlg>(null)
  const [offline, setOffline] = useState(false)
  const section = (title: string, children: ReactNode) => (
    <section className="flex flex-col gap-3 border-b border-gray-200 px-7 py-6">
      <h2 className="font-display text-heading font-bold">{title}</h2>
      {children}
    </section>
  )
  const close = (o: boolean) => !o && setDialog(null)
  return (
    <>
      <PageHeader title={t('dev.page')} description={t('dev.intro')} />
      {section(t('dev.tablePage'), (
        <Button asChild variant="secondary" className="w-fit">
          <Link to="/dev/table">{t('dev.dataTableLink')}</Link>
        </Button>
      ))}
      {section(t('dev.button'), (
        <div className="flex flex-wrap items-center gap-3">
          <Button>{t('dev.buttonPrimary')}</Button>
          <Button variant="secondary">{t('dev.buttonSecondary')}</Button>
          <Button variant="destructive">{t('dev.buttonDestructive')}</Button>
          <Button variant="destructive-soft">{t('dev.buttonDestructiveSoft')}</Button>
          <LoadingButton loading>{t('dev.buttonLoading')}</LoadingButton>
          <LoadingButton loading variant="destructive" loadingLabel={t('dev.pendingLabel')}>{t('dev.buttonDestructive')}</LoadingButton>
          <Button disabled>{t('dev.buttonDisabled')}</Button>
        </div>
      ))}
      {section(t('dev.tableSkeleton'), <TableSkeleton rows={4} columns={5} />)}
      {section(t('dev.emptyState'), (
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-2xl border border-gray-200">
            <EmptyState />
          </div>
          <div className="rounded-2xl border border-gray-200">
            <EmptyState icon={Plus} action={<Button variant="secondary">{t('dev.addItem')}</Button>} />
          </div>
          <div className="rounded-2xl border border-gray-200">
            <EmptyState variant="noResults" onClearFilters={() => notify.success(t('dev.clearedFilters'))} />
          </div>
        </div>
      ))}
      {section(t('dev.errorState'), <ErrorState onRetry={() => notify.success(t('dev.toastSuccessText'))} />)}
      {section(t('dev.offlineBanner'), (
        <div className="flex flex-col gap-3">
          <Button variant="soft" className="self-start" onClick={() => setOffline((v) => !v)} aria-pressed={offline}>
            {t('dev.toggleOffline')}
          </Button>
          <OfflineBanner forceOffline={offline} />
        </div>
      ))}
      {section(t('dev.confirmDialog'), (
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setDialog('normal')}>{t('dev.openConfirm')}</Button>
          <Button variant="secondary" onClick={() => setDialog('destructive')}>{t('dev.openDestructive')}</Button>
          <Button variant="secondary" onClick={() => setDialog('pending')}>{t('dev.openPending')}</Button>
        </div>
      ))}
      {section(t('dev.toast'), (
        <div className="flex flex-wrap gap-3">
          <Button variant="soft" onClick={() => notify.success(t('dev.toastSuccessText'))}>{t('dev.toastSuccess')}</Button>
          <Button variant="soft" onClick={() => notify.error(t('dev.toastErrorText'))}>{t('dev.toastError')}</Button>
        </div>
      ))}
      {section(t('dev.copyButton'), (
        <span className="flex items-center gap-1">
          <span>{t('dev.copySample')}</span>
          <CopyButton text={t('dev.copySample')} label={t('dev.copyButton')} copiedMessage={t('dev.toastSuccessText')} failedMessage={t('dev.toastErrorText')} />
        </span>
      ))}
      {section(t('dev.mockAccounts'), (
        <>
          <p className="text-gray-500">{t('dev.mockAccountsIntro', { password: adminAuth.password })}</p>
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-gray-200 text-caption text-gray-500">
                <th className="py-2 pr-4">{t('dev.mockColEmail')}</th>
                <th className="py-2 pr-4">{t('dev.mockColPassword')}</th>
                <th className="py-2">{t('dev.mockColResult')}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(adminAuth.accounts).map(([mail, account]) => (
                <tr key={mail} className="border-b border-gray-100">
                  <td className="py-2 pr-4 font-bold">{mail}</td>
                  <td className="py-2 pr-4">{account.case === 'wrongPassword' ? t('dev.mockWrongPassword') : adminAuth.password}</td>
                  <td className="py-2">{t(`dev.mockCase.${account.case}`, { minutes: adminAuth.lockMinutes })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ))}
      <ConfirmDialog open={dialog === 'normal'} onOpenChange={close} title={t('dev.confirmTitle')} description={t('dev.confirmBody')} confirmLabel={t('common.confirm')} onConfirm={() => setDialog(null)} />
      <ConfirmDialog open={dialog === 'destructive'} onOpenChange={close} title={t('dev.destructiveTitle')} description={t('dev.destructiveBody')} confirmLabel={t('dev.buttonDestructive')} destructive onConfirm={() => setDialog(null)} />
      <ConfirmDialog open={dialog === 'pending'} onOpenChange={close} title={t('dev.pendingTitle')} description={t('dev.pendingBody')} confirmLabel={t('dev.buttonDestructive')} pendingLabel={t('dev.pendingLabel')} destructive pending onConfirm={() => undefined} />
    </>
  )
}
