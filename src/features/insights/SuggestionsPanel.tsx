import { Hourglass, Lightbulb } from 'lucide-react'
import { applySuggestion, dismissSuggestion } from '../../db/suggestionActions'
import { useTodayKey } from '../../hooks/useData'
import type { Learning, Suggestion } from '../../lib/suggestions'

export function SuggestionItem({ suggestion }: { suggestion: Suggestion }) {
  const today = useTodayKey()
  return (
    <li className="suggestion">
      <div className="suggestion-icon" aria-hidden="true"><Lightbulb size={16} /></div>
      <div className="suggestion-body">
        <strong>{suggestion.title}</strong>
        <p><span className="why-label">Why:</span> {suggestion.why}</p>
        <div className="suggestion-actions">
          <button type="button" className="primary-button small" onClick={() => void applySuggestion(suggestion)}>{suggestion.applyLabel}</button>
          <button type="button" className="ghost-button small" onClick={() => void dismissSuggestion(suggestion, today)}>Dismiss</button>
        </div>
      </div>
    </li>
  )
}

export function SuggestionsPanel({ suggestions, learning, limit }: { suggestions: Suggestion[]; learning: Learning[]; limit?: number }) {
  const shown = limit ? suggestions.slice(0, limit) : suggestions
  return (
    <section className="card suggestions-card" aria-labelledby="suggestions-title">
      <div className="card-heading-row">
        <h2 id="suggestions-title">Suggestions</h2>
        <span className="hint small">Calculated on this device. Every change can be undone.</span>
      </div>
      {shown.length === 0 ? (
        <p className="muted small">No suggestions right now. Your plan looks balanced for the data so far.</p>
      ) : (
        <ul className="suggestion-list">{shown.map((suggestion) => <SuggestionItem key={suggestion.id} suggestion={suggestion} />)}</ul>
      )}
      {learning.length > 0 && (
        <div className="learning">
          <h3 className="section-label"><Hourglass size={14} aria-hidden="true" /> Still learning</h3>
          <ul>{learning.map((item) => <li key={item.message}>{item.message}</li>)}</ul>
        </div>
      )}
    </section>
  )
}
