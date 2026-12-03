import { DownloadSimple } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { Button } from '@/core/ui/button'
import { FileDropzone } from '@/core/ui/file-dropzone'
import { InlineAlert } from '@/core/ui/inline-alert'
import { notify } from '@/core/ui/notify'
import { mapImportError } from '../application/importErrors'
import { validateImportFile } from '../application/validateImportFile'
import type { ImportJob, ListeningOptions } from '../application/types'
import { fileProblemText, failureText } from './listeningErrorText'

/** Bước 1: tải file mẫu, kéo thả hoặc chọn tệp CSV; kiểm đuôi và dung lượng ở client trước khi gửi (UC-19 E3). */
export function UploadStep({ options, onUploaded }: { options: ListeningOptions; onUploaded: (job: ImportJob) => void }) {
  const { t } = useTranslation()
  const { listening } = useUseCases()
  const [fileError, setFileError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [templatePending, setTemplatePending] = useState(false)

  const upload = useMutation({
    mutationFn: (file: File) => listening.import.uploadImport(file),
    onSuccess: onUploaded,
    onError: (error) => setServerError(failureText(mapImportError(error), t)),
  })

  const onFile = (file: File) => {
    setServerError(null)
    const problem = validateImportFile(file, options.limits.maxCsvBytes)
    if (problem) return setFileError(fileProblemText(problem, t))
    setFileError(null)
    if (!upload.isPending) upload.mutate(file)
  }

  const downloadTemplate = async () => {
    setTemplatePending(true)
    try {
      const text = await listening.import.downloadTemplate()
      const url = URL.createObjectURL(new Blob([`﻿${text}`], { type: 'text/csv;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'PELA-Listening-Import.csv'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      notify.error(t('listening.upload.templateFailed'))
    } finally {
      setTemplatePending(false)
    }
  }

  const maxMb = Math.round((options.limits.maxCsvBytes / (1024 * 1024)) * 10) / 10
  return (
    <div className="flex flex-col gap-4 px-7 py-6">
      <div className="flex justify-end">
        <Button variant="secondary" onClick={() => void downloadTemplate()} disabled={templatePending} aria-busy={templatePending}>
          <DownloadSimple aria-hidden="true" size={18} weight="bold" />
          {t('listening.upload.template')}
        </Button>
      </div>
      <FileDropzone accept=".csv,text/csv" hint={t('listening.upload.hint', { maxMb })} error={fileError} disabled={upload.isPending} onFile={onFile} />
      {upload.isPending ? <InlineAlert tone="info">{t('listening.upload.uploading')}</InlineAlert> : null}
      {serverError ? <InlineAlert>{serverError}</InlineAlert> : null}
      <p className="rounded-xl border-2 border-blue-300 bg-blue-50 px-3.5 py-3 font-bold text-blue-700">{t('listening.upload.note')}</p>
    </div>
  )
}
