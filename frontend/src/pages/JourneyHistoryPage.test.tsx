import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Journey } from '../lib/api';
import JourneyHistoryPage from './JourneyHistoryPage';

const journey: Journey = {
  journey_id: 'cc6ce6df-f9f6-4a25-8f93-c9e2fc87cda3', origin: 'Secunderabad', destination: 'Gachibowli',
  departure_at: '2026-12-20T18:00:00+05:30', transport_type: 'train', status: 'planned', created_at: '2026-12-20T10:00:00+00:00',
};

describe('journey history', () => {
  it('shows backend journeys, retrieves details and allows a status update', () => {
    const onRetrieve = vi.fn(); const onUpdateStatus = vi.fn();
    render(<JourneyHistoryPage journeys={[journey]} selectedJourney={null} loading={false} error="" nextCursor={null} onRetry={vi.fn()} onLoadMore={vi.fn()} onRetrieve={onRetrieve} onUpdateStatus={onUpdateStatus} onPlan={vi.fn()} />);
    expect(screen.getByText(/Secunderabad/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Retrieve record/ }));
    expect(onRetrieve).toHaveBeenCalledWith(journey.journey_id);
    render(<JourneyHistoryPage journeys={[journey]} selectedJourney={journey} loading={false} error="" nextCursor={null} onRetry={vi.fn()} onLoadMore={vi.fn()} onRetrieve={onRetrieve} onUpdateStatus={onUpdateStatus} onPlan={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Mark completed/ }));
    expect(onUpdateStatus).toHaveBeenCalledWith(journey.journey_id, 'completed');
  });

  it('shows backend failure instead of a saved-success state', () => {
    render(<JourneyHistoryPage journeys={[]} selectedJourney={null} loading={false} error="Journey storage unavailable" nextCursor={null} onRetry={vi.fn()} onLoadMore={vi.fn()} onRetrieve={vi.fn()} onUpdateStatus={vi.fn()} onPlan={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toContain('Journey storage unavailable');
    expect(screen.queryByText(/No saved journeys yet/)).toBeNull();
  });
});
