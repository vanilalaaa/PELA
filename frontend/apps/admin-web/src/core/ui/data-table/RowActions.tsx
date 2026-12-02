import { DotsThree } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '../dropdown-menu'

/** Menu thao tác cuối dòng. `children` là các `DropdownMenuItem`; bấm trong menu không mở chi tiết dòng. */
export function RowActions({ name, children }: { name: string; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('table.rowActions', { name })}
        onClick={(e) => e.stopPropagation()}
        className="flex size-10 cursor-pointer items-center justify-center rounded-full text-gray-700 hover:bg-blue-50"
      >
        <DotsThree aria-hidden="true" size={22} weight="bold" />
      </DropdownMenuTrigger>
      <DropdownMenuContent onClick={(e) => e.stopPropagation()}>{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}
