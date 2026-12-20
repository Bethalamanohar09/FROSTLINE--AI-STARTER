import type { ReactNode } from 'react';
import Icon, { type IconName } from './Icon';

export function LoadingState({ label }: { label: string }) { return <div className="inline-state" role="status"><span className="spinner" />{label}</div>; }
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) { return <div className="state-error" role="alert"><Icon name="info" /><p>{message}</p>{onRetry && <button className="quiet-button" onClick={onRetry}>Try again <Icon name="refresh" size={14} /></button>}</div>; }
export function EmptyState({ icon = 'info', title, children, action }: { icon?: IconName; title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="empty-state-v2"><span className="empty-state-icon"><Icon name={icon} size={22} /></span><h2>{title}</h2><div>{children}</div>{action}</div>;
}
