import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PlannerPage from './PlannerPage';

describe('journey planner', () => {
  it('preserves the journey API request and links weather to explicit location selection', async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    const onWeather = vi.fn();
    render(<PlannerPage journey={null} weather={null} journeyLoading={false} journeyError="" onCreate={onCreate} onWeather={onWeather} />);
    fireEvent.change(screen.getByLabelText('Starting point'), { target: { value: 'Secunderabad' } });
    fireEvent.change(screen.getByLabelText('Destination'), { target: { value: 'Gachibowli' } });
    fireEvent.change(screen.getByLabelText('Departure date & time'), { target: { value: '2026-12-22T18:00' } });
    fireEvent.change(screen.getByLabelText('Transport mode'), { target: { value: 'train' } });
    fireEvent.click(screen.getByRole('button', { name: /Save journey/ }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(onCreate.mock.calls[0][0]).toMatchObject({ origin: 'Secunderabad', destination: 'Gachibowli', transport_type: 'train' });
    expect(onCreate.mock.calls[0][0].departure_at).toBe(new Date('2026-12-22T18:00').toISOString());
    fireEvent.click(screen.getByRole('button', { name: /Choose a weather location/ }));
    expect(onWeather).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Prototype risk heuristic')).toBeNull();
  });
});
