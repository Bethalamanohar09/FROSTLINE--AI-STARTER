import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WeatherLocation } from '../lib/api';
import WeatherPage from './WeatherPage';

const mocks = vi.hoisted(() => ({ searchLocations: vi.fn() }));
vi.mock('../lib/api', () => ({ api: { searchLocations: mocks.searchLocations } }));

const location: WeatherLocation = {
  id: '123', name: 'Hyderabad', admin1: 'Telangana', admin2: null, country: 'India', country_code: 'IN',
  latitude: 17.385, longitude: 78.486, timezone: 'Asia/Kolkata', source: 'Open-Meteo Geocoding API / GeoNames',
};

function renderWeather(props: Partial<React.ComponentProps<typeof WeatherPage>> = {}) {
  return render(<WeatherPage location={null} weather={null} weatherLoading={false} weatherError="" risk={null} riskLoading={false} riskError="" onLoadWeather={vi.fn().mockResolvedValue(undefined)} onRetryWeather={vi.fn()} onAssessRisk={vi.fn()} {...props} />);
}

describe('weather location consent', () => {
  afterEach(() => cleanup());
  beforeEach(() => mocks.searchLocations.mockReset());

  it('does not send a location query until the user submits the search', async () => {
    mocks.searchLocations.mockResolvedValue({ items: [location], source: location.source, attribution: 'GeoNames CC BY', attribution_url: 'https://www.geonames.org/', license: 'CC BY 4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/' });
    renderWeather();
    fireEvent.change(screen.getByLabelText(/Search a city or locality/), { target: { value: 'Hyderabad' } });
    expect(mocks.searchLocations).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Search locations/ }));
    await waitFor(() => expect(mocks.searchLocations).toHaveBeenCalledWith('Hyderabad'));
  });

  it('requires selecting and confirming a search result before requesting weather', async () => {
    mocks.searchLocations.mockResolvedValue({ items: [location], source: location.source, attribution: 'GeoNames CC BY', attribution_url: 'https://www.geonames.org/', license: 'CC BY 4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/' });
    const onLoadWeather = vi.fn().mockResolvedValue(undefined);
    renderWeather({ onLoadWeather });
    fireEvent.change(screen.getByLabelText(/Search a city or locality/), { target: { value: 'Hyderabad' } });
    fireEvent.click(screen.getByRole('button', { name: /Search locations/ }));
    await screen.findByText('Hyderabad');
    expect(onLoadWeather).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('radio'));
    fireEvent.click(screen.getByRole('button', { name: /Confirm & request weather/ }));
    await waitFor(() => expect(onLoadWeather).toHaveBeenCalledWith(location));
  });

  it('shows the browser permission-denied state and does not send a weather request', () => {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: (_success: PositionCallback, failure: PositionErrorCallback) => failure({ code: 1 } as GeolocationPositionError) } });
    const onLoadWeather = vi.fn();
    renderWeather({ onLoadWeather });
    fireEvent.click(screen.getByRole('button', { name: /Use my device location/ }));
    expect(screen.getByText(/permission was denied/)).toBeTruthy();
    expect(onLoadWeather).not.toHaveBeenCalled();
  });
});
