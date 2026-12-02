import { Plus } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { useUseCases } from '@/app/useCases'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { Button } from '@/core/ui/button'
import { PageHeader } from '@/core/ui/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/core/ui/tabs'
import { ListeningListView } from './ListeningListView'
import { WritingListView } from './WritingListView'

const TABS = ['listening', 'writing'] as const
type Tab = (typeof TABS)[number]

/** `/question-bank?tab=listening|writing`: Listening ở đợt 1, Writing ở đợt 2. Tab nằm trên URL. */
export function QuestionBankPage() {
  const { t } = useTranslation()
  const { writing } = useUseCases()
  const [params, setParams] = useSearchParams()
  const tab: Tab = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'listening'
  useDocumentTitle(t('pages.questionBank'))
  return (
    <>
      <PageHeader
        title={t('listening.list.title')}
        description={t('listening.list.subtitle')}
        actions={
          tab === 'listening' ? (
            <Button asChild>
              <Link to="/question-bank/new/listening">
                <Plus aria-hidden="true" size={18} weight="bold" />
                {t('listening.list.add')}
              </Link>
            </Button>
          ) : writing.connected ? (
            <Button asChild>
              <Link to="/question-bank/new/writing">
                <Plus aria-hidden="true" size={18} weight="bold" />
                {t('writing.list.add')}
              </Link>
            </Button>
          ) : null
        }
      />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v })} className="flex min-h-0 flex-1 flex-col">
        <div className="px-7 pt-5">
          <TabsList aria-label={t('listening.tabs.label')}>
            <TabsTrigger value="listening">{t('listening.tabs.listening')}</TabsTrigger>
            <TabsTrigger value="writing">{t('listening.tabs.writing')}</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="listening" className="flex min-h-0 flex-1 flex-col outline-none">
          <ListeningListView />
        </TabsContent>
        <TabsContent value="writing" className="flex min-h-0 flex-1 flex-col outline-none">
          <WritingListView />
        </TabsContent>
      </Tabs>
    </>
  )
}
