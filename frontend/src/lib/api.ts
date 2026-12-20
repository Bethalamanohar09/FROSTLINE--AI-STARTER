import { getAccessToken } from './authClient';

export type WeatherLocation = {
  id: string;
  name: string;
  admin1: string | null;
  admin2: string | null;
  country: string;
  country_code: string;
  latitude: number;
  longitude: number;
  timezone: string | null;
  source: string;
};

export type WeatherValue = number | null;
export type WeatherCurrent = {
  time: string;
  classification: 'model_forecast';
  classification_note: string;
  temperature_c: WeatherValue;
  temperature_c_unit: string;
  relative_humidity_pct: WeatherValue;
  relative_humidity_pct_unit: string;
  wind_speed_kmh: WeatherValue;
  wind_speed_kmh_unit: string;
  precipitation_mm: WeatherValue;
  precipitation_mm_unit: string;
  visibility_m: WeatherValue;
  visibility_m_unit: string;
  weather_code: number | null;
  weather_code_unit: string;
};

export type WeatherForecast = Omit<WeatherCurrent, 'classification_note'>;
export type WeatherReport = {
  status: 'available';
  provider: string;
  source: string;
  attribution: string;
  attribution_url: string;
  provider_terms_url: string;
  model_grid_coordinates: { latitude: number; longitude: number };
  timezone: string | null;
  current: WeatherCurrent;
  forecasts: WeatherForecast[];
  retrieved_at: string;
  freshness: { status: 'fresh' | 'stale' | 'unknown'; age_minutes: number | null; stale_after_minutes: number };
  unavailable_fields: string[];
  data_classification: 'model_forecast';
};

export type RiskInput = { latitude: number; longitude: number };
export type RiskFactor = {
  name: string;
  status: string;
  value: number | null;
  unit: string | null;
  classification: string | null;
  source: string | null;
  timestamp: string | null;
  contribution: number | null;
  explanation: string;
};
export type RiskAssessment = {
  assessment_status: 'incomplete' | 'complete';
  risk_level: string | null;
  score: number | null;
  factors: RiskFactor[];
  evidence_completeness: { available_factors: number; required_factors: number; fraction: number };
  missing_factors: string[];
  uncertainty: string;
  data_sources: string[];
  assessed_at: string;
  recommendations: string[];
  design_weight_assumptions: { visibility: 40; transport_disruption: 25; verified_waiting_point: 20; community_report_freshness: 15 };
  weight_note: string;
  validated_prediction: false;
  disclaimer: string;
};

export type JourneyInput = {
  origin: string;
  destination: string;
  departure_at: string;
  transport_type: 'walk' | 'bus' | 'train' | 'car' | 'other' | 'unspecified';
  notes?: string;
};

export type JourneyStatus = 'planned' | 'completed' | 'cancelled';
export type Journey = JourneyInput & { journey_id: string; status: JourneyStatus; created_at: string; updated_at?: string };
export type JourneyPage = { items: Journey[]; next_cursor: string | null };
export type SafePoint = { id: string; name: string; address: string; facilities: string[]; operating_hours: string | null; verification_status: string; availability_status: string; last_verified_at: string | null; is_demo: boolean; notice: string };
export type SafePointsResult = { items: SafePoint[]; data_mode: 'demo' | string; notice: string; retrieved_at: string; source: string };
export type HealthResult = { status: string; service: string };

type ApiEnvelope<T> = { data: T };

export class ApiError extends Error {
  constructor(message: string, readonly status?: number) { super(message); this.name = 'ApiError'; }
}

const baseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    const token = await getAccessToken();
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init?.headers },
    });
  } catch {
    throw new ApiError(`Can't reach the Frostline API at ${baseUrl}. Check that the backend is running.`);
  }
  let payload: unknown;
  try { payload = await response.json(); }
  catch { throw new ApiError('The API returned a response that could not be read.', response.status); }
  if (!response.ok) {
    const detail = payload as { error?: { message?: string } };
    throw new ApiError(detail.error?.message || `The API request failed (${response.status}).`, response.status);
  }
  return payload as T;
}

export const api = {
  baseUrl,
  health: () => request<HealthResult>('/health'),
  searchLocations: async (query: string) => {
    const data = (await request<ApiEnvelope<{ items: WeatherLocation[]; source: string; attribution: string; attribution_url: string; license: string; license_url: string }>>(`/locations/search?q=${encodeURIComponent(query)}`)).data;
    if (!data || !Array.isArray(data.items) || typeof data.source !== 'string') throw new ApiError('The location search returned an unexpected response format.');
    return data;
  },
  weather: async (location: Pick<WeatherLocation, 'latitude' | 'longitude'>) => {
    const params = new URLSearchParams({ latitude: String(location.latitude), longitude: String(location.longitude) });
    const data = (await request<ApiEnvelope<WeatherReport>>(`/weather?${params.toString()}`)).data;
    if (!data || data.status !== 'available' || !data.current || typeof data.retrieved_at !== 'string' || !Array.isArray(data.forecasts) || !Array.isArray(data.unavailable_fields)) {
      throw new ApiError('The weather endpoint returned an unexpected response format.');
    }
    return data;
  },
  assessRisk: async (input: RiskInput) => {
    const data = (await request<ApiEnvelope<RiskAssessment>>('/risk', { method: 'POST', body: JSON.stringify(input) })).data;
    if (!data || !Array.isArray(data.factors) || !Array.isArray(data.recommendations) || !Array.isArray(data.missing_factors) || !data.evidence_completeness) {
      throw new ApiError('The risk endpoint returned an unexpected response format.');
    }
    return data;
  },
  createJourney: async (input: JourneyInput) => {
    const result = (await request<ApiEnvelope<Journey>>('/journeys', { method: 'POST', body: JSON.stringify(input) })).data;
    if (!result || typeof result.journey_id !== 'string' || typeof result.status !== 'string') throw new ApiError('The journey endpoint returned an unexpected response format.');
    return result;
  },
  journeys: async (cursor?: string | null) => {
    const suffix = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const result = (await request<ApiEnvelope<JourneyPage>>(`/journeys${suffix}`)).data;
    if (!result || !Array.isArray(result.items) || !(result.next_cursor === null || typeof result.next_cursor === 'string')) throw new ApiError('The journey list endpoint returned an unexpected response format.');
    return result;
  },
  journey: async (journeyId: string) => {
    const result = (await request<ApiEnvelope<Journey>>(`/journeys/${encodeURIComponent(journeyId)}`)).data;
    if (!result || result.journey_id !== journeyId || typeof result.origin !== 'string' || typeof result.destination !== 'string') throw new ApiError('The journey endpoint returned an unexpected response format.');
    return result;
  },
  updateJourneyStatus: async (journeyId: string, status: Exclude<JourneyStatus, 'planned'>) => {
    const result = (await request<ApiEnvelope<Journey>>(`/journeys/${encodeURIComponent(journeyId)}`, { method: 'PATCH', body: JSON.stringify({ status }) })).data;
    if (!result || result.journey_id !== journeyId || result.status !== status) throw new ApiError('The journey update endpoint returned an unexpected response format.');
    return result;
  },
  safePoints: async () => {
    const result = (await request<ApiEnvelope<SafePointsResult>>('/safe-points')).data;
    if (!result || !Array.isArray(result.items) || typeof result.retrieved_at !== 'string' || typeof result.source !== 'string') throw new ApiError('The safe-points endpoint returned an unexpected response format.');
    return result;
  },
};
