import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ValueEditor from './ValueEditor'
import type { CardAttribute } from './types'

const counter = (current: number, max = 20, min = -10): CardAttribute =>
  ({ key: 'hp', label: 'HP', type: 'counter', region: 'body', style: 'bar', current, max, min } as CardAttribute)
const number = (value: number): CardAttribute => ({ key: 'temp', label: 'Temp', type: 'number', region: 'body', style: 'number', value } as CardAttribute)

const editor = (attr: CardAttribute) => {
  const onCommit = vi.fn()
  render(<ValueEditor attr={attr} onCommit={onCommit} />)
  const field = screen.getByLabelText(attr.label) as HTMLInputElement
  const was = () => document.querySelector('.value-was')!.textContent
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  return { onCommit, field, was, click }
}

describe('The value editor', () => {
  it('steps from a negative value (the value shown is never read as a change)', () => {
    const { field, was, click, onCommit } = editor(number(-3))
    expect(field.value).toBe('-3')
    expect(was()).toBe('Now -3')
    click('Minus 1')
    expect(field.value).toBe('-4')
    expect(was()).toBe('Was -3 · -1')
    click('Minus 1')
    click('Plus 1')
    click('Plus 1')
    click('Plus 1')
    expect(field.value).toBe('-2')
    click('OK')
    expect(onCommit).toHaveBeenCalledWith(-2)
  })

  it('steps below zero and back', () => {
    const { field, was, click, onCommit } = editor(number(2))
    click('Minus 1')
    click('Minus 1')
    click('Minus 1')
    expect(field.value).toBe('-1')
    expect(was()).toBe('Was 2 · -3')
    click('Minus 1')
    expect(field.value).toBe('-2')
    click('Plus 1')
    expect(field.value).toBe('-1')
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledWith(-1)
  })

  it('reads what is typed over the value as a change, an edit in place as the value', () => {
    const { field, was, onCommit } = editor(counter(-3))
    // typed over (it opens selected): "-5" is 5 less
    field.setSelectionRange(0, field.value.length)
    fireEvent.keyDown(field, { key: '-' })
    fireEvent.change(field, { target: { value: '-5' } })
    expect(was()).toBe('Was -3 · -5')
    // − and + make it the value again; then edited in place, its sign is its own
    fireEvent.click(screen.getByRole('button', { name: 'Plus 1' }))
    expect(field.value).toBe('-7')
    field.setSelectionRange(2, 2)
    fireEvent.keyDown(field, { key: 'Backspace' })
    fireEvent.change(field, { target: { value: '-' } })
    expect(field.classList.contains('invalid')).toBe(false) // a sign alone: not a number yet, nor wrong
    fireEvent.keyDown(field, { key: '6' })
    fireEvent.change(field, { target: { value: '-6' } })
    expect(was()).toBe('Was -3 · -3')
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(onCommit).toHaveBeenCalledWith(-6)
  })

  it('emptied, what is typed next is a change; "=" sets a negative value', () => {
    const { field, onCommit } = editor(number(10))
    field.setSelectionRange(2, 2)
    fireEvent.keyDown(field, { key: 'Backspace' })
    fireEvent.change(field, { target: { value: '' } })
    fireEvent.keyDown(field, { key: '-' })
    fireEvent.change(field, { target: { value: '-4' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(onCommit).toHaveBeenLastCalledWith(6)
    field.setSelectionRange(0, field.value.length)
    fireEvent.keyDown(field, { key: '=' })
    fireEvent.change(field, { target: { value: '=-4' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(onCommit).toHaveBeenLastCalledWith(-4)
  })
})
