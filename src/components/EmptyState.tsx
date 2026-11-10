import type { ReactNode } from 'react';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon}
      <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)', marginTop: 10 }}>{title}</div>
      {description && <div style={{ fontSize: 13, marginTop: 4, maxWidth: 420 }}>{description}</div>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}
