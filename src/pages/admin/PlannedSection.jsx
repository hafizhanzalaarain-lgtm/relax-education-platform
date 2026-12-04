// Shown for admin modules that are not built yet. It states what is missing instead of showing fake data.
export default function PlannedSection({ title, phase, description, needs = [] }) {
  return (
    <div className="card form-card planned">
      <span className="pill live">Coming in {phase}</span>
      <h3>{title}</h3>
      <p className="muted">{description}</p>
      {needs.length > 0 && (
        <>
          <p className="small"><strong>Needed before this module is live:</strong></p>
          <ul className="list">
            {needs.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </>
      )}
    </div>
  );
}
