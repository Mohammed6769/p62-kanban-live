const STAGES = [
  { name: 'Achiziție', count: 12, tone: 'verificare' },
  { name: 'Service & RAR', count: 9, tone: 'pregatire' },
  { name: 'Gata de vânzare', count: 14, tone: 'gata' },
  { name: 'Livrat', count: 31, tone: 'livrat' },
];

function TruckEmblem() {
  return (
    <svg className="auth-emblem" viewBox="0 0 120 64" width="120" height="64" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h66v34H4z" />
      <path d="M70 22h22l14 14v10H70z" />
      <path d="M78 27h11l8 9H78z" />
      <path d="M4 52h112" strokeDasharray="2 6" opacity="0.5" />
      <circle cx="24" cy="50" r="7" fill="var(--auth-bg)" />
      <circle cx="52" cy="50" r="7" fill="var(--auth-bg)" />
      <circle cx="94" cy="50" r="7" fill="var(--auth-bg)" />
      <path d="M14 22h46M14 30h46M14 38h30" opacity="0.45" />
    </svg>
  );
}

export function AuthShowcase() {
  return (
    <aside className="auth-showcase" aria-hidden="true">
      <div className="auth-brand">
        <TruckEmblem />
        <div className="auth-wordmark">P62 <span>Fleet Board</span></div>
        <p className="auth-tagline">Dealership and fleet operations, in one live pipeline.</p>
      </div>
      <div className="auth-preview">
        <div className="auth-preview-head">
          <span className="auth-live"><i /> Live</span>
          <span>Pipeline · 66 trucks</span>
        </div>
        <ol className="auth-stages">
          {STAGES.map((stage, index) => (
            <li key={stage.name} data-tone={stage.tone}>
              <span className="auth-stage-count">{stage.count}</span>
              <span className="auth-stage-name">{stage.name}</span>
              <span className="auth-stage-bar"><b style={{ width: `${30 + index * 20}%` }} /></span>
            </li>
          ))}
        </ol>
        <div className="auth-ticket">
          <span className="auth-ticket-title">MAN TGX 18.470 · 2021</span>
          <span className="auth-ticket-meta">Service & RAR → Gata de vânzare</span>
        </div>
      </div>
    </aside>
  );
}
