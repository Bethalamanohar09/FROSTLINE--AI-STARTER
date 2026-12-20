import type { SafePoint } from '../lib/api';
import Icon from '../components/Icon';
import SectionHeading from '../components/SectionHeading';
import { EmptyState, ErrorState, LoadingState } from '../components/InlineState';

export default function SafePointsPage({ points, meta, loading, error, demoToolsEnabled, onRetry }: { points: SafePoint[]; meta: { source: string; retrieved_at: string } | null; loading: boolean; error: string; demoToolsEnabled: boolean; onRetry: () => void }) {
  const verified = demoToolsEnabled ? [] : points.filter(point => !point.is_demo && point.verification_status === 'verified');
  const demos = demoToolsEnabled ? points.filter(point => point.is_demo) : [];
  return <div className="page-stack"><SectionHeading eyebrow="SAFE-HANDOFF NETWORK · HYDERABAD" title="A location needs evidence." description="Frostline will only describe a place using information and verification that the network can actually support." />
    <section className="verification-principle"><span className="principle-mark"><Icon name="shield" size={21} /></span><p><strong>Nearby does not mean safe.</strong> A location will not be approved just because it is close. Verification, opening status, source and last review need to be available.</p></section>
    {loading && <LoadingState label="Checking location service…" />}{error && <ErrorState message={error} onRetry={onRetry} />}
    {!loading && !error && verified.length === 0 && <EmptyState icon="places" title="No verified places are available for this area."><p>The service returned no production-approved Hyderabad locations. Frostline will not substitute fabricated places or use proximity as a safety signal.</p></EmptyState>}
    {verified.length > 0 && <div className="location-list">{verified.map(point => <LocationRecord key={point.id} point={point} />)}</div>}
    {demoToolsEnabled && demos.length > 0 && <details className="developer-demo-boundary"><summary>Developer fixture · {demos.length} fictional records (not real locations)</summary><p>Shown only in local development mode. Never use these examples for travel decisions.</p><div className="location-list">{demos.map(point => <LocationRecord key={point.id} point={point} />)}</div><small>{meta?.source} · received {meta?.retrieved_at && new Date(meta.retrieved_at).toLocaleString()}</small></details>}
    <aside className="location-source-note"><Icon name="info" size={16} /><span><strong>Verification workflow is not connected.</strong> Locations cannot currently be submitted, checked or approved through this application.</span></aside>
  </div>;
}

function LocationRecord({ point }: { point: SafePoint }) {
  return <article className="location-record"><div className="location-record-symbol"><Icon name="places" size={18} /></div><div className="location-record-body"><div className="location-record-heading"><h2>{point.name}</h2><span className={point.is_demo ? 'status-tag status-demo' : 'status-tag'}>{point.is_demo ? 'LOCAL DEMO · UNVERIFIED' : point.verification_status.replace(/_/g, ' ')}</span></div><p>{point.is_demo ? 'Fictional demonstration fixture · not a real place.' : point.address}</p><div className="location-record-meta"><span>Availability <strong>{point.availability_status}</strong></span><span>Hours <strong>{point.operating_hours || 'Not supplied'}</strong></span><span>Last verified <strong>{point.last_verified_at ? new Date(point.last_verified_at).toLocaleString() : 'Not supplied'}</strong></span></div>{point.is_demo && <small className="demo-danger-note">Not a real location. Not verified as safe.</small>}</div></article>;
}
