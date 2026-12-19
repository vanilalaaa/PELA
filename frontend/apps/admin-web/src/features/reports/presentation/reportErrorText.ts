import type { TFunction } from 'i18next'
import type { ReportFailure } from '../application/reportErrors'

/** Chữ hiển thị cho một lỗi thao tác Report (vi.json `reports.errors.*`). */
export const reportFailureText = (failure: ReportFailure, t: TFunction): string => t(`reports.errors.${failure.kind}`)
