import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { vi as t } from '@/test/viText'
import { FileDropzone } from './file-dropzone'

const csv = () => new File(['a,b'], 'a.csv', { type: 'text/csv' })

describe('FileDropzone', () => {
  it('chọn tệp bằng nút "Chọn tệp" → onFile', async () => {
    const onFile = vi.fn()
    const { container } = render(<FileDropzone accept=".csv" hint="Tệp .csv" onFile={onFile} />)
    expect(screen.getByRole('button', { name: t('upload.choose') })).toBeInTheDocument()
    expect(screen.getByText('Tệp .csv')).toBeInTheDocument()
    const input = container.querySelector('input[type=file]')!
    expect(input).toHaveAttribute('accept', '.csv')
    await userEvent.upload(input as HTMLInputElement, csv())
    expect(onFile).toHaveBeenCalledWith(expect.objectContaining({ name: 'a.csv' }))
  })

  it('kéo thả: hiện trạng thái thả, thả nhiều tệp lấy tệp đầu', () => {
    const onFile = vi.fn()
    const { container } = render(<FileDropzone onFile={onFile} />)
    const zone = container.querySelector('[data-slot=file-dropzone]')!
    fireEvent.dragOver(zone)
    expect(screen.getByText(t('upload.dropActive'))).toBeInTheDocument()
    fireEvent.drop(zone, { dataTransfer: { files: [csv(), new File(['x'], 'b.csv')] } })
    expect(onFile).toHaveBeenCalledTimes(1)
    expect(onFile.mock.calls[0]![0].name).toBe('a.csv')
    expect(screen.queryByText(t('upload.dropActive'))).not.toBeInTheDocument()
  })

  it('lỗi hiện dưới vùng thả (role alert); vô hiệu thì không nhận tệp', () => {
    const onFile = vi.fn()
    const { container } = render(<FileDropzone error="Sai đuôi" disabled onFile={onFile} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Sai đuôi')
    expect(screen.getByRole('button', { name: t('upload.choose') })).toBeDisabled()
    fireEvent.drop(container.querySelector('[data-slot=file-dropzone]')!, { dataTransfer: { files: [csv()] } })
    expect(onFile).not.toHaveBeenCalled()
  })
})
