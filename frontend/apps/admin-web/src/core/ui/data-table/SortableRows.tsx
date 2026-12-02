import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, DotsSixVertical } from '@phosphor-icons/react'
import { createContext, useContext, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '../lib/cn'

/** Đổi thứ tự dòng (ví dụ order_index của bài nghe): kéo thả bằng chuột, nút Lên/Xuống và phím cho bàn phím. */
export interface ReorderConfig {
  /** Nhận thứ tự mới đầy đủ (id theo thứ tự hiển thị). Trang tự lưu và hoàn lại khi lỗi. */
  onReorder: (ids: string[]) => void
  /** Đang lưu: khóa kéo thả và nút. */
  disabled?: boolean
}

interface Ctx {
  ids: string[]
  disabled: boolean
  move: (id: string, delta: -1 | 1) => void
}
const ReorderContext = createContext<Ctx | null>(null)

export function ReorderProvider({ ids, config, children }: { ids: string[]; config: ReorderConfig; children: ReactNode }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const disabled = config.disabled ?? false
  const commit = (from: number, to: number) => {
    if (from < 0 || to < 0 || from === to || to >= ids.length) return
    config.onReorder(arrayMove(ids, from, to))
  }
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) commit(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
  }
  const ctx: Ctx = { ids, disabled, move: (id, delta) => commit(ids.indexOf(id), ids.indexOf(id) + delta) }
  return (
    <ReorderContext.Provider value={ctx}>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={disabled}>
          {children}
        </SortableContext>
      </DndContext>
    </ReorderContext.Provider>
  )
}

interface RowDrag {
  handleProps: Record<string, unknown>
}
const RowDragContext = createContext<RowDrag | null>(null)

/** `<tr>` sắp xếp được: gắn vị trí khi đang kéo và chia sẻ tay nắm cho ô thứ tự. */
export function SortableTr({ id, className, style, children, ...rest }: { id: string } & ComponentProps<'tr'>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <RowDragContext.Provider value={{ handleProps: { ...attributes, ...listeners } }}>
      <tr
        ref={setNodeRef}
        style={{ ...style, transform: CSS.Transform.toString(transform), transition }}
        className={cn(className, isDragging && 'relative z-30 bg-blue-50 shadow-lg')}
        {...rest}
      >
        {children}
      </tr>
    </RowDragContext.Provider>
  )
}

/** Ô thứ tự: tay nắm kéo và nút Lên/Xuống (cho bàn phím và trình đọc màn hình). */
export function ReorderCell({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation()
  const ctx = useContext(ReorderContext)
  const drag = useContext(RowDragContext)
  if (!ctx) return null
  const index = ctx.ids.indexOf(id)
  const btn = 'flex size-10 cursor-pointer items-center justify-center rounded-full text-gray-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent'
  return (
    <div className="flex items-center">
      <button type="button" aria-label={t('table.reorderHandle', { name })} disabled={ctx.disabled} className={cn(btn, 'cursor-grab touch-none')} {...(drag?.handleProps ?? {})}>
        <DotsSixVertical aria-hidden="true" size={20} weight="bold" />
      </button>
      <button type="button" aria-label={t('table.moveUp', { name })} disabled={ctx.disabled || index <= 0} className={btn} onClick={() => ctx.move(id, -1)}>
        <ArrowUp aria-hidden="true" size={18} weight="bold" />
      </button>
      <button type="button" aria-label={t('table.moveDown', { name })} disabled={ctx.disabled || index < 0 || index >= ctx.ids.length - 1} className={btn} onClick={() => ctx.move(id, 1)}>
        <ArrowDown aria-hidden="true" size={18} weight="bold" />
      </button>
    </div>
  )
}
