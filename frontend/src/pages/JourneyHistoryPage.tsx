import type { Journey, JourneyStatus } from '../lib/api';
import Icon from '../components/Icon';
import SectionHeading from '../components/SectionHeading';
import { EmptyState, ErrorState, LoadingState } from '../components/InlineState';
import '../styles/journeys.css';

export default function JourneyHistoryPage({ journeys, selectedJourney, loading, error, nextCursor, onRetry, onLoadMore, onRetrieve, onUpdateStatus, onPlan }: {
  journeys: Journey[]; selectedJourney: Journey | null; loading: boolean; error: string; nextCursor: string | null;
  onRetry: () => void; onLoadMore: (cursor: string) => void; onRetrieve: (journeyId: string) => void;
  onUpdateStatus: (journeyId: string, status: Exclude<JourneyStatus, 'planned'>) => void; onPlan: () => void;
}) {
  return <div className="page-stack journey-history-page">
    <SectionHeading eyebrow="YOUR JOURNEY RECORDS" title="Saved to your account." description="These journeys are loaded from the backend for your signed-in account. Journey identifiers and owner records are checked server-side." actions={<button className="button-primary" onClick={onPlan}>Plan a journey <Icon name="arrow" size={15} /></button>} />
    {error && <ErrorState message={error} onRetry={onRetry} />}
    {loading && journeys.length === 0 && <LoadingState label="Loading saved journeys…" />}
    {!loading && !error && journeys.length === 0 && <EmptyState icon="history" title="No saved journeys yet."><p>Create a journey and it will appear here when the backend confirms it was stored.</p><button className="button-outline" onClick={onPlan}>Open journey planner <Icon name="arrow" size={15} /></button></EmptyState>}
    {journeys.length > 0 && <div className="journey-record-list">{journeys.map(journey => <article className="journey-record-card" key={journey.journey_id}>
      <div className="journey-record-copy"><span className={`status-tag ${journey.status === 'planned' ? '' : 'status-unavailable'}`}>{journey.status.toUpperCase()}</span><h2>{journey.origin} <span>→</span> {journey.destination}</h2><p>{new Date(journey.departure_at).toLocaleString()} · {journey.transport_type}</p><small>Saved {new Date(journey.created_at).toLocaleString()}</small></div>
      <button className="button-outline journey-retrieve-button" type="button" onClick={() => onRetrieve(journey.journey_id)}>Retrieve record <Icon name="arrow" size={14} /></button>
    </article>)}</div>}
    {nextCursor && <button className="button-outline journey-load-more" disabled={loading} onClick={() => onLoadMore(nextCursor)}>{loading ? 'Loading…' : 'Load more journeys'}</button>}
    {selectedJourney && <section className="journey-detail-record" aria-live="polite"><div className="journey-detail-label"><span className="status-tag">RETRIEVED FROM API</span><span>{selectedJourney.status.toUpperCase()}</span></div><h2>{selectedJourney.origin} <span>→</span> {selectedJourney.destination}</h2><p>Departure {new Date(selectedJourney.departure_at).toLocaleString()} · {selectedJourney.transport_type}</p><p>Journey ID: <code>{selectedJourney.journey_id}</code></p><p>Saved {new Date(selectedJourney.created_at).toLocaleString()}{selectedJourney.updated_at ? ` · Updated ${new Date(selectedJourney.updated_at).toLocaleString()}` : ''}</p>{selectedJourney.status === 'planned' && <div className="journey-status-actions"><button className="button-outline" onClick={() => onUpdateStatus(selectedJourney.journey_id, 'completed')}>Mark completed</button><button className="button-outline" onClick={() => onUpdateStatus(selectedJourney.journey_id, 'cancelled')}>Cancel journey</button></div>}</section>}
  </div>;
}
