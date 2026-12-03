import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog'
import { FormField } from './form-field'
import { InlineAlert } from './inline-alert'
import { Input } from './input'
import { errorId } from './lib/ids'
import { SUSPEND_REASON_MAX, validateSuspend, type SuspendDuration, type SuspendErrors, type SuspendSpec } from './lib/suspension'
import { LoadingButton } from './loading-button'
import { Textarea } from './textarea'

export interface SuspendDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Số tài khoản bị đình chỉ: 1 → "Đình chỉ tài khoản?", nhiều → "Đình chỉ {n} tài khoản?" (đình chỉ hàng loạt dùng chung một lý do và một thời hạn). */
  count: number
  /** Lý do điền sẵn (đợt Report: từ report), vẫn sửa được. */
  defaultReason?: string
  /** Dòng phụ của nơi gọi (vd. "Đóng {n} report đang mở về người này"). */
  note?: ReactNode
  pending?: boolean
  /** Lỗi từ server hiện trong hộp (hộp không tự đóng khi lỗi). */
  error?: string | null
  onSubmit: (spec: SuspendSpec) => void
}

const OPTIONS: SuspendDuration[] = ['7', '30', 'custom', 'permanent']

/**
 * Hộp "Đình chỉ tài khoản?" dùng chung cho trang Tài khoản và Report (ADMIN-FLOW-5, 6; UC-16 bước 3, A1; UC-29).
 * Thuần giao diện: không gọi use case; nơi gọi truyền `onSubmit`. Form được dựng lại mỗi lần mở nên không giữ giá trị cũ.
 */
export function SuspendDialog({ open, onOpenChange, count, pending = false, ...rest }: SuspendDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <DialogContent
        className="w-140 max-w-[calc(100vw-2rem)]"
        onEscapeKeyDown={(e) => pending && e.preventDefault()}
        onPointerDownOutside={(e) => pending && e.preventDefault()}
        onInteractOutside={(e) => pending && e.preventDefault()}
        aria-busy={pending}
      >
        <DialogTitle className="font-display text-heading font-bold text-gray-900">{count === 1 ? t('suspend.title') : t('suspend.titleMany', { count })}</DialogTitle>
        <DialogDescription className="text-gray-700">{t('suspend.effects')}</DialogDescription>
        <SuspendFormBody pending={pending} onCancel={() => onOpenChange(false)} {...rest} />
      </DialogContent>
    </Dialog>
  )
}

function SuspendFormBody({ defaultReason = '', note, pending, error, onSubmit, onCancel }: Omit<SuspendDialogProps, 'open' | 'onOpenChange' | 'count' | 'pending'> & { pending: boolean; onCancel: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [duration, setDuration] = useState<SuspendDuration>('7')
  const [customDays, setCustomDays] = useState('')
  const [reason, setReason] = useState(defaultReason)
  const [errors, setErrors] = useState<SuspendErrors>({})

  const reasonId = `${id}-reason`
  const daysId = `${id}-days`
  const submit = () => {
    const result = validateSuspend({ duration, customDays, reason })
    setErrors(result.ok ? {} : result.errors)
    if (result.ok) onSubmit(result.spec)
  }
  const reasonLength = reason.trim().length

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (!pending) submit()
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 font-extrabold text-gray-900">{t('suspend.duration')}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {OPTIONS.map((option) => (
            <label key={option} className="flex cursor-pointer items-center gap-2 font-semibold text-gray-900">
              <input
                type="radio"
                name={`${id}-duration`}
                value={option}
                checked={duration === option}
                disabled={pending}
                onChange={() => {
                  setDuration(option)
                  setErrors((e) => ({ ...e, days: undefined }))
                }}
                className="size-5 cursor-pointer accent-blue-500"
              />
              {t(`suspend.options.${option}`)}
            </label>
          ))}
        </div>
        {duration === 'custom' ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <Input
                id={daysId}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                aria-label={t('suspend.daysLabel')}
                aria-describedby={errors.days ? errorId(daysId) : undefined}
                invalid={errors.days !== undefined}
                disabled={pending}
                value={customDays}
                onChange={(e) => {
                  setCustomDays(e.target.value)
                  setErrors((prev) => ({ ...prev, days: undefined }))
                }}
                className="w-32"
              />
              <span className="font-semibold text-gray-700">{t('suspend.daysUnit')}</span>
            </div>
            {errors.days ? (
              <p id={errorId(daysId)} className="text-caption font-bold text-coral-700">
                {t('suspend.errors.days')}
              </p>
            ) : null}
          </div>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <FormField label={t('suspend.reason')} htmlFor={reasonId} error={errors.reason ? t(`suspend.errors.reason.${errors.reason}`, { max: SUSPEND_REASON_MAX }) : undefined}>
          <Textarea
            id={reasonId}
            rows={3}
            placeholder={t('suspend.reasonPlaceholder')}
            aria-describedby={[`${id}-hint`, errors.reason ? errorId(reasonId) : null].filter(Boolean).join(' ')}
            invalid={errors.reason !== undefined}
            disabled={pending}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value)
              setErrors((prev) => ({ ...prev, reason: undefined }))
            }}
          />
        </FormField>
        <p id={`${id}-hint`} className="flex justify-between gap-3 text-caption font-semibold text-gray-500">
          <span>{t('suspend.reasonHint')}</span>
          <span aria-live="off" className={reasonLength > SUSPEND_REASON_MAX ? 'font-bold text-coral-700' : undefined}>
            {t('suspend.counter', { n: reasonLength, max: SUSPEND_REASON_MAX })}
          </span>
        </p>
      </div>

      {note ? <div className="font-semibold text-gray-700">{note}</div> : null}
      {error ? <InlineAlert>{error}</InlineAlert> : null}

      <div className="flex justify-end gap-2.5 pt-1.5">
        <Button variant="ghost" disabled={pending} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <LoadingButton type="submit" variant="destructive" loading={pending} loadingLabel={t('suspend.pending')}>
          {t('suspend.confirm')}
        </LoadingButton>
      </div>
    </form>
  )
}
