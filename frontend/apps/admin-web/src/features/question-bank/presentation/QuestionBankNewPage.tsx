import { useParams } from 'react-router'
import { PlaceholderPage } from '@/core/ui/placeholder-page'
import { ListeningImportPage } from './ListeningImportPage'

/** `/question-bank/new/:kind`: Listening (đợt 1); Writing dựng ở đợt 2. */
export function QuestionBankNewPage() {
  const { kind } = useParams()
  if (kind === 'listening') return <ListeningImportPage />
  return <PlaceholderPage titleKey="pages.questionBankNew" />
}
