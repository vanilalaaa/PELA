import { UploadSimple } from '@phosphor-icons/react'
import { useId, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './button'
import { cn } from './lib/cn'

export interface FileDropzoneProps {
  /** Gợi ý cho hộp chọn tệp, vd. ".csv". */
  accept?: string
  /** Chữ gợi ý bên dưới (vd. "Tệp .csv, tối đa 2 MB"). */
  hint?: string
  /** Lỗi kiểm tra tệp, hiện dưới vùng thả (`role="alert"`). */
  error?: string | null
  disabled?: boolean
  /** Nhận đúng một tệp (kéo thả nhiều tệp thì lấy tệp đầu). Việc kiểm tra đuôi/dung lượng do nơi dùng làm. */
  onFile: (file: File) => void
}

/** Vùng kéo thả hoặc chọn một tệp để tải lên (UC-19): có nút "Chọn tệp" cho bàn phím. */
export function FileDropzone({ accept, hint, error, disabled = false, onFile }: FileDropzoneProps) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const hintId = useId()
  const errorId = useId()

  const pick = (files: FileList | null) => {
    const f = files?.[0]
    if (f) onFile(f)
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    if (!disabled) pick(e.dataTransfer.files)
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        data-slot="file-dropzone"
        data-over={over || undefined}
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors',
          over ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-white',
          error && 'border-coral-500',
          disabled && 'opacity-60',
        )}
      >
        <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-blue-50 text-blue-700">
          <UploadSimple size={28} weight="bold" />
        </span>
        <p className="font-display text-heading font-bold text-gray-900">{over ? t('upload.dropActive') : t('upload.drop')}</p>
        <p className="text-gray-500">{t('upload.or')}</p>
        <Button variant="secondary" disabled={disabled} aria-describedby={hint ? hintId : undefined} onClick={() => input.current?.click()}>
          {t('upload.choose')}
        </Button>
        <input
          ref={input}
          type="file"
          accept={accept}
          disabled={disabled}
          tabIndex={-1}
          className="sr-only"
          aria-hidden="true"
          onChange={(e) => {
            pick(e.target.files)
            e.target.value = ''
          }}
        />
        {hint ? (
          <p id={hintId} className="text-caption font-semibold text-gray-500">
            {hint}
          </p>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-caption font-bold text-coral-700">
          {error}
        </p>
      ) : null}
    </div>
  )
}
