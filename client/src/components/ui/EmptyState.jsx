export default function EmptyState({ title = 'No data available', description = 'This panel will populate once live data is available.' }) {
  return (
    <div className="empty-state">
      <div>
        <div className="nav-font" style={{ fontSize: '1rem' }}>
          {title}
        </div>
        <div style={{ marginTop: 8, maxWidth: 440 }}>{description}</div>
      </div>
    </div>
  );
}
