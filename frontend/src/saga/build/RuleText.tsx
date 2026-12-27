/**
 * Rules text (an archetype's text, a feature's): the little Markdown template files hold. Paragraphs, **bold**,
 * *italic*, "- " lists, "> " boxes and tables: no more (nothing is run, nothing is fetched).
 */
import { Fragment, type ReactNode } from 'react'

const INLINE = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*\n]+\*)/g

export function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith('***') && part.endsWith('***') && part.length > 6) return <strong key={i}><em>{part.slice(3, -3)}</em></strong>
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>
    return <Fragment key={i}>{part}</Fragment>
  })
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

function block(text: string, key: number, depth: number): ReactNode {
  const lines = text.split('\n')
  if (depth < 4 && lines.every((l) => l.trim().startsWith('>'))) {
    return <blockquote key={key}><RuleText depth={depth + 1} text={lines.map((l) => l.trim().replace(/^>\s?/, '')).join('\n')} /></blockquote>
  }
  if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
    return <ul key={key}>{lines.map((l, i) => <li key={i}>{inline(l.replace(/^\s*[-•]\s+/, ''))}</li>)}</ul>
  }
  if (lines.length > 1 && lines.every((l) => l.trim().startsWith('|'))) {
    // (the line under the header only draws it; a table of nothing but such lines is plain text)
    const rows = lines.filter((l, i) => !(i === 1 && /^\s*\|[\s|:-]+\|?\s*$/.test(l))).map(cells)
    if (!rows.length || lines.length < 2) return <p key={key}>{text}</p>
    return (
      <div key={key} className="rule-table-wrap">
        <table className="rule-table">
          <thead><tr>{rows[0].map((c, i) => <th key={i}>{inline(c)}</th>)}</tr></thead>
          <tbody>{rows.slice(1).map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    )
  }
  return <p key={key}>{lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l)}</Fragment>)}</p>
}

export default function RuleText({ text, className = '', depth = 0 }: { text: string | null | undefined; className?: string; depth?: number }) {
  const trimmed = (text ?? '').trim()
  if (!trimmed) return null
  return <div className={`rule-text ${className}`}>{trimmed.split(/\n\s*\n/).map((part, i) => block(part.replace(/^\n+|\n+$/g, ''), i, depth))}</div>
}
