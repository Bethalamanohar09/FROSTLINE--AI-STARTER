import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SafePoint } from '../lib/api';
import SafePointsPage from './SafePointsPage';

const demoPoint: SafePoint = {
  id: 'demo-only', name: 'Fictional Hub', address: 'Fictional address', facilities: [], operating_hours: null,
  verification_status: 'demo_unverified', availability_status: 'unknown', last_verified_at: null,
  is_demo: true, notice: 'Not real.',
};

describe('safe-point data boundary', () => {
  it('never shows fictional fixtures as production locations', () => {
    render(<SafePointsPage points={[demoPoint]} meta={null} loading={false} error="" demoToolsEnabled={false} onRetry={vi.fn()} />);
    expect(screen.getByText('No verified places are available for this area.')).toBeTruthy();
    expect(screen.queryByText('Fictional Hub')).toBeNull();
    expect(screen.getByText(/will not substitute fabricated places/)).toBeTruthy();
  });

  it('shows fixtures only within an explicit local developer disclosure', () => {
    render(<SafePointsPage points={[demoPoint]} meta={{ source: 'local fixture', retrieved_at: '2026-12-20T00:00:00Z' }} loading={false} error="" demoToolsEnabled onRetry={vi.fn()} />);
    expect(screen.getByText(/Developer fixture/)).toBeTruthy();
    expect(screen.getByText('Fictional Hub')).toBeTruthy();
    expect(screen.getByText('Not a real location. Not verified as safe.')).toBeTruthy();
  });
});
