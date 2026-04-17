export default function PageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow ? <div className="section-heading__eyebrow">{eyebrow}</div> : null}
        <h2 className="section-heading__title">{title}</h2>
        {description ? <div className="section-heading__description">{description}</div> : null}
      </div>
      {action || null}
    </div>
  );
}
