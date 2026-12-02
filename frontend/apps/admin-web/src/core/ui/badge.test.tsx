import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Badge } from './badge'

describe('Badge', () => {
  it.each([
    ['success', 'bg-success-bg'],
    ['warning', 'text-amber-700'],
    ['danger', 'bg-coral-100'],
    ['neutral', 'bg-gray-100'],
  ] as const)('%s', (tone, cls) => {
    render(<Badge tone={tone}>x</Badge>)
    expect(screen.getByText('x').className).toContain(cls)
  })
  it('mặc định neutral', () => {
    render(<Badge>y</Badge>)
    expect(screen.getByText('y')).toHaveAttribute('data-tone', 'neutral')
  })
})
