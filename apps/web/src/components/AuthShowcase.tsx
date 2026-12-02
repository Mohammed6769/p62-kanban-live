const COLUMNS = [
  { name: 'Backlog', tone: 'backlog', cards: ['Plan the roadmap', 'Write the onboarding guide'] },
  { name: 'In Progress', tone: 'progress', cards: ['Build the invite flow'] },
  { name: 'Review', tone: 'review', cards: ['Check the pricing sheet'] },
  { name: 'Done', tone: 'done', cards: ['Set up the team', 'Launch the beta'] },
];

const EXAMPLES = ['Software', 'Operations', 'Sales', 'Fleet'];

function BoardMark() {
  return (
    <svg className="auth-emblem" viewBox="0 0 48 48" width="48" height="48" fill="none" aria-hidden="true">
      <rect x="4" y="6" width="10" height="36" rx="3" fill="currentColor" opacity="0.5" />
      <rect x="19" y="6" width="10" height="24" rx="3" fill="currentColor" opacity="0.75" />
      <rect x="34" y="6" width="10" height="15" rx="3" fill="currentColor" />
    </svg>
  );
}

export function AuthShowcase() {
  return (
    <aside className="auth-showcase" aria-hidden="true">
      <div className="auth-brand">
        <BoardMark />
        <div className="auth-wordmark">P62 <span>Board</span></div>
        <p className="auth-tagline">Customizable workflows, columns, labels, roles and tasks for any team or business.</p>
      </div>
      <div className="auth-preview">
        <div className="auth-preview-head">
          <span className="auth-live"><i /> Live</span>
          <span>Your workflow</span>
        </div>
        <ol className="auth-flow">
          {COLUMNS.map((column) => (
            <li key={column.name} data-tone={column.tone}>
              <span className="auth-flow-name">{column.name}<b>{column.cards.length}</b></span>
              {column.cards.map((card) => <span key={card} className="auth-flow-card">{card}</span>)}
            </li>
          ))}
        </ol>
        <div className="auth-examples">
          <span>Built for</span>
          <ul>{EXAMPLES.map((example) => <li key={example}>{example}</li>)}</ul>
        </div>
      </div>
    </aside>
  );
}
