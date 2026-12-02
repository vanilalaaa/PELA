import { useParams } from 'react-router'
import { PlaceholderPage } from '@/core/ui/placeholder-page'
import { ListeningClipEditPage } from './ListeningClipEditPage'

/** `/question-bank/:kind/:itemId`: Listening (đợt 1); Writing dựng ở đợt 2. */
export function QuestionBankItemPage() {
  const { kind } = useParams()
  if (kind === 'listening') return <ListeningClipEditPage />
  return <PlaceholderPage titleKey="pages.questionBankItem" />
}
