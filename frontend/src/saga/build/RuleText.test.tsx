import { render, screen } from '@testing-library/react'
import RuleText from './RuleText'

describe('Rules text (plan 100)', () => {
  it('shows paragraphs, bold, lists and tables; never HTML from the text', () => {
    const { container } = render(<RuleText text={'As a **Bonus Action**, you <b>howl</b>.\n\n- one\n- two\n\n| Level | Dice |\n|---|---|\n| 1 | d4 |'} />)
    expect(screen.getByText('Bonus Action').tagName).toBe('STRONG')
    expect(container.querySelectorAll('li')).toHaveLength(2)
    expect(container.querySelector('th')?.textContent).toBe('Level')
    expect(container.querySelector('td')?.textContent).toBe('1')
    expect(container.querySelector('b')).toBeNull()
    expect(container.textContent).toContain('<b>howl</b>')
  })

  it('copes with tables of nothing and deep quotes', () => {
    const { container } = render(<RuleText text={'|---|---|\n|---|---|\n\n| |\n\n' + '>'.repeat(40) + ' deep'} />)
    expect(container.querySelectorAll('blockquote').length).toBeLessThan(6)
    expect(container.textContent).toContain('deep')
  })
})
