import Icon from './Icon';

export type ConnectionStatus = 'checking' | 'connected' | 'degraded' | 'unavailable';

export default function StatusPill({ status, onRetry }: { status: ConnectionStatus; onRetry: () => void }) {
  const labels: Record<ConnectionStatus, string> = {
    checking: 'Checking API', connected: 'API reachable', degraded: 'API partly available', unavailable: 'API unavailable',
  };
  return <button className={`connection-pill connection-${status}`} onClick={onRetry} aria-live="polite" title="Retry API health check">
    {status === 'checking' ? <span className="status-spinner" /> : <span className="status-dot" />}
    <span>{labels[status]}</span><Icon name="refresh" size={14} />
  </button>;
}
