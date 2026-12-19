import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUseCases } from '@/app/useCases'
import { FileDropzone } from '@/core/ui/file-dropzone'
import { InlineAlert } from '@/core/ui/inline-alert'
import { mapImportError } from '../application/importErrors'
import { WRITING_IMPORT_ACCEPT, WRITING_IMPORT_EXTENSIONS } from '../application/importFileTypes'
import { validateWritingFile } from '../application/validateWritingFile'
import type { WritingJob, WritingOptions } from '../application/writingTypes'
import { writingFailureText, writingFileProblemText } from './writingErrorText'

/** Bước 1: kéo thả hoặc chọn một tệp .docx/.txt/.pdf chứa nhiều đề; kiểm đuôi và dung lượng ở client trước khi tải lên (UC-19 E3). */
export function WritingUploadStep({ options, onUploaded }: { options: WritingOptions; onUploaded: (job: WritingJob) => void }) {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const [fileError, setFileError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  const upload = useMutation({
    mutationFn: (file: File) => writing.import.uploadImport(file),
    onSuccess: onUploaded,
    onError: (error) => setServerError(writingFailureText(mapImportError(error), t)),
  })

  const onFile = (file: File) => {
    setServerError(null)
    const problem = validateWritingFile(file, options.limits.maxFileBytes)
    if (problem) return setFileError(writingFileProblemText(problem, t))
    setFileError(null)
    if (!upload.isPending) upload.mutate(file)
  }

  const maxBytes = options.limits.maxFileBytes
  const hint = maxBytes === null ? t('writing.upload.hintNoLimit', { formats: WRITING_IMPORT_EXTENSIONS.join(', ') }) : t('writing.upload.hint', { formats: WRITING_IMPORT_EXTENSIONS.join(', '), maxMb: Math.round((maxBytes / (1024 * 1024)) * 10) / 10 })
  return (
    <div className="flex flex-col gap-4 px-7 py-6">
      <FileDropzone accept={WRITING_IMPORT_ACCEPT} hint={hint} error={fileError} disabled={upload.isPending} onFile={onFile} />
      {upload.isPending ? <InlineAlert tone="info">{t('writing.upload.uploading')}</InlineAlert> : null}
      {serverError ? <InlineAlert>{serverError}</InlineAlert> : null}
      <p className="rounded-xl border-2 border-blue-300 bg-blue-50 px-3.5 py-3 font-bold text-blue-700">{t('writing.upload.note')}</p>
    </div>
  )
}
