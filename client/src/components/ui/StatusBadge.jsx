const BADGE_CLASS = {
  neutral: 'badge badge--neutral',
  success: 'badge badge--success',
  warning: 'badge badge--warning',
  danger: 'badge badge--danger',
  info: 'badge badge--info',
  ai: 'badge badge--ai',
};

export default function StatusBadge({ tone = 'neutral', children, className = '' }) {
  return <span className={`${BADGE_CLASS[tone] || BADGE_CLASS.neutral} ${className}`.trim()}>{children}</span>;
}
