import { useState, type FormEvent } from 'react';
import type { RiskAssessment, WeatherLocation, WeatherReport } from '../lib/api';
import { api } from '../lib/api';
import Icon from '../components/Icon';
import SectionHeading from '../components/SectionHeading';
import { EmptyState, ErrorState, LoadingState } from '../components/InlineState';
import '../styles/weather.css';

export default function WeatherPage({ location, weather, weatherLoading, weatherError, risk, riskLoading, riskError, onLoadWeather, onRetryWeather, onAssessRisk }: {
  location: WeatherLocation | null; weather: WeatherReport | null; weatherLoading: boolean; weatherError: string;
  risk: RiskAssessment | null; riskLoading: boolean; riskError: string;
  onLoadWeather: (location: WeatherLocation) => Promise<void>; onRetryWeather: () => void; onAssessRisk: () => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<WeatherLocation[]>([]);
  const [candidate, setCandidate] = useState<WeatherLocation | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchAttribution, setSearchAttribution] = useState<{ text: string; attributionUrl: string; licenseUrl: string } | null>(null);
  const [locationNotice, setLocationNotice] = useState('');

  const search = async (event: FormEvent) => {
    event.preventDefault();
    setSearchError(''); setLocationNotice(''); setSearchLoading(true); setResults([]); setCandidate(null);
    try {
      const response = await api.searchLocations(query.trim());
      setResults(response.items); setSearchAttribution({ text: response.attribution, attributionUrl: response.attribution_url, licenseUrl: response.license_url });
      if (response.items.length === 0) setLocationNotice('No matching India location was returned. Try a city, locality or postal code.');
    } catch (error) { setSearchError(error instanceof Error ? error.message : 'Location search is unavailable.'); }
    finally { setSearchLoading(false); }
  };

  const locateDevice = () => {
    setSearchError(''); setLocationNotice(''); setCandidate(null);
    if (!navigator.geolocation) { setLocationNotice('This browser does not provide geolocation. Search for a location by name instead.'); return; }
    setLocationNotice('Waiting for your browser location permission…');
    navigator.geolocation.getCurrentPosition(position => {
      const lat = position.coords.latitude; const lon = position.coords.longitude;
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        setLocationNotice('The browser returned invalid coordinates. No weather request was sent.'); return;
      }
      setCandidate({ id: 'browser-geolocation', name: 'Current device location', admin1: null, admin2: null, country: 'Not resolved from device location', country_code: 'UN', latitude: lat, longitude: lon, timezone: null, source: 'Browser geolocation · user approved' });
      setLocationNotice('Device location received. Review the coordinates and confirm before requesting weather.');
    }, error => {
      const message = error.code === 1
        ? 'Location permission was denied. You can search for a place by name instead.'
        : error.code === 2 ? 'The browser could not determine a location. Search for a place by name instead.' : 'The location request timed out. You can try again or search by name.';
      setLocationNotice(message);
    }, { enableHighAccuracy: false, timeout: 10_000, maximumAge: 0 });
  };

  const confirm = () => {
    if (!candidate) return;
    setLocationNotice('Location confirmed. Requesting model forecast from the backend…');
    void onLoadWeather(candidate);
  };

  const areaName = location ? [location.name, location.admin1, location.country_code === 'IN' ? location.country : null].filter(Boolean).join(', ') : '';
  return <div className="page-stack weather-page">
    <SectionHeading eyebrow="WEATHER INTELLIGENCE · INDIA" title="Visibility, with its source attached." description="Choose a place to request a model-based weather forecast. Frostline does not request your location on page load or infer coordinates from journey text." />
    <section className="weather-location-panel content-panel">
      <div className="weather-location-heading"><div><p className="eyebrow"><span /> LOCATION CONTROL</p><h2>{location ? `Selected: ${areaName || location.name}` : 'Choose a location'}</h2><p>Search is sent to Open-Meteo only when you submit. Browser location is requested only after you press its button.</p></div><span className="privacy-chip"><Icon name="privacy" size={14} /> IN-MEMORY ONLY</span></div>
      <div className="location-actions-row"><form className="location-search-form" onSubmit={event => void search(event)}><label className="field-control" htmlFor="weather-location-search">Search a city or locality in India<input id="weather-location-search" value={query} onChange={event => setQuery(event.target.value)} minLength={2} maxLength={100} placeholder="e.g. Hyderabad, Telangana" autoComplete="off" /></label><button className="button-primary" disabled={searchLoading || query.trim().length < 2}>{searchLoading ? <><span className="spinner spinner-light" /> Searching…</> : <>Search locations <Icon name="arrow" size={15} /></>}</button></form><button className="button-outline geolocation-button" type="button" onClick={locateDevice}><Icon name="places" size={16} /> Use my device location</button></div>
      {locationNotice && <p className="location-live-message" role="status">{locationNotice}</p>}
      {searchError && <ErrorState message={searchError} />}
      {results.length > 0 && <fieldset className="location-results"><legend>Choose a result, then confirm it</legend>{results.map(item => <label key={item.id} className={`location-result ${candidate?.id === item.id ? 'location-result-selected' : ''}`}><input type="radio" name="weather-location-result" checked={candidate?.id === item.id} onChange={() => { setCandidate(item); setLocationNotice('Location selected. Confirm it below before requesting weather.'); }} /><span><strong>{item.name}</strong><small>{[item.admin2, item.admin1, item.country].filter(Boolean).join(', ')}</small></span><span className="location-coordinate">{item.latitude.toFixed(3)}°, {item.longitude.toFixed(3)}°</span></label>)}{searchAttribution && <small className="location-search-attribution">{searchAttribution.text} <a href={searchAttribution.attributionUrl} target="_blank" rel="noreferrer">GeoNames</a> · <a href={searchAttribution.licenseUrl} target="_blank" rel="noreferrer">CC BY 4.0</a></small>}</fieldset>}
      {candidate && <div className="location-confirmation"><Icon name="info" size={16} /><span><strong>Confirm this location before data is sent.</strong><small>{candidate.name} · {candidate.latitude.toFixed(4)}, {candidate.longitude.toFixed(4)} · {candidate.source}</small></span><button className="button-outline" type="button" disabled={weatherLoading} onClick={confirm}>Confirm &amp; request weather <Icon name="arrow" size={15} /></button></div>}
      {location && <p className="privacy-copy">The selected coordinates exist only in this page session. They are sent to the Frostline backend and Open-Meteo when you confirm or retry a weather request; they are not saved to browser storage or your account.</p>}
    </section>

    {!location && !weatherLoading && <EmptyState icon="weather" title="No weather location selected."><p>Search for an India location or request device location, review the candidate and confirm it. No provider call is made before that confirmation.</p></EmptyState>}
    {weatherLoading && <WeatherSkeleton />}
    {weatherError && <ErrorState message={weatherError} onRetry={onRetryWeather} />}
    {weather && !weatherLoading && <WeatherResults locationName={areaName || location?.name || 'Selected location'} report={weather} />}

    {location && <section className="risk-evidence-panel content-panel"><div className="risk-evidence-intro"><span className="risk-evidence-icon"><Icon name="monitor" size={20} /></span><div><p className="eyebrow"><span /> EXPLAINABLE ASSESSMENT</p><h2>Evidence is still incomplete.</h2><p>Weather does not establish a transport disruption, a verified place to wait, or fresh community evidence. Frostline will not infer these from weather.</p></div></div>{riskError && <ErrorState message={riskError} />}{risk && <RiskAssessmentSummary assessment={risk} />}{riskLoading ? <LoadingState label="Checking evidence and missing factors…" /> : <button className="button-outline" type="button" onClick={onAssessRisk} disabled={!location}>Assess available evidence <Icon name="arrow" size={15} /></button>}</section>}
  </div>;
}

function WeatherSkeleton() {
  return <section className="weather-result-skeleton" aria-label="Loading weather forecast" aria-busy="true"><div className="skeleton-line skeleton-short" /><div className="skeleton-large" /><div className="skeleton-metrics">{[0, 1, 2, 3].map(item => <span key={item} />)}</div><span className="skeleton-caption"><span className="spinner" /> Contacting weather provider…</span></section>;
}

function WeatherResults({ locationName, report }: { locationName: string; report: WeatherReport }) {
  const current = report.current;
  return <section className="weather-report" aria-live="polite">
    {report.freshness.status !== 'fresh' && <div className={`weather-freshness-alert freshness-${report.freshness.status}`}><Icon name="info" size={16} /><span><strong>{report.freshness.status === 'stale' ? 'Forecast data is stale.' : 'Freshness could not be determined.'}</strong> Review an official source before relying on it.</span></div>}
    <div className="weather-report-top"><div><p className="eyebrow"><span /> {report.source.toUpperCase()} · {locationName}</p><h2>Model forecast</h2><p>Forecast time {new Date(current.time).toLocaleString()} · Retrieved {new Date(report.retrieved_at).toLocaleString()}</p></div><span className={`forecast-classification freshness-${report.freshness.status}`}><Icon name="weather" size={15} /> FORECAST · {report.freshness.status.toUpperCase()}{report.freshness.age_minutes === null ? '' : ` · ${Math.round(report.freshness.age_minutes)} MIN OLD`}</span></div>
    <p className="forecast-disclosure">{current.classification_note}</p>
    <div className="weather-metrics">
      <WeatherMetric icon="weather" label="VISIBILITY" value={current.visibility_m} unit={current.visibility_m_unit} detail={current.visibility_m === null ? 'Provider field unavailable' : 'Model forecast'} featured />
      <WeatherMetric icon="snow" label="TEMPERATURE" value={current.temperature_c} unit={current.temperature_c_unit} detail="Current model value" />
      <WeatherMetric icon="info" label="HUMIDITY" value={current.relative_humidity_pct} unit={current.relative_humidity_pct_unit} detail="Current model value" />
      <WeatherMetric icon="route" label="WIND SPEED" value={current.wind_speed_kmh} unit={current.wind_speed_kmh_unit} detail="Current model value" />
      <WeatherMetric icon="monitor" label="PRECIPITATION" value={current.precipitation_mm} unit={current.precipitation_mm_unit} detail="Current model value" />
      <WeatherMetric icon="info" label="WMO WEATHER CODE" value={current.weather_code} unit={current.weather_code_unit} detail={conditionLabel(current.weather_code)} />
    </div>
    {report.forecasts.length > 0 && <div className="hourly-forecast"><div className="section-bar"><div><p className="eyebrow"><span /> NEXT HOURS</p><h2>Model forecast timeline</h2></div><small>Times shown in {report.timezone || 'provider timezone'}</small></div><div className="forecast-timeline">{report.forecasts.slice(0, 6).map((item, index) => <article key={`${item.time}-${index}`}><time>{new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: report.timezone || undefined })}</time><Icon name="weather" size={17} /><strong>{formatValue(item.temperature_c, item.temperature_c_unit)}</strong><span>Visibility {formatValue(item.visibility_m, item.visibility_m_unit)}</span><small>Model forecast</small></article>)}</div></div>}
    {report.unavailable_fields.length > 0 && <p className="weather-unavailable-fields"><strong>Unavailable fields:</strong> {report.unavailable_fields.join(', ')}.</p>}
    <footer className="weather-attribution">{report.attribution} <a href={report.attribution_url} target="_blank" rel="noreferrer">CC BY 4.0 license</a> · <a href={report.provider_terms_url} target="_blank" rel="noreferrer">Provider terms</a>. This non-commercial feed has no uptime guarantee.</footer>
  </section>;
}

function WeatherMetric({ icon, label, value, unit, detail, featured = false }: { icon: 'weather' | 'snow' | 'info' | 'route' | 'monitor'; label: string; value: number | null; unit: string; detail: string; featured?: boolean }) {
  return <article className={`weather-metric ${featured ? 'weather-metric-featured' : ''}`}><div><Icon name={icon} size={17} /><span>{label}</span></div><strong>{formatValue(value, unit)}</strong><small>{detail}</small></article>;
}

function formatValue(value: number | null, unit: string): string {
  return value === null ? 'Unavailable' : `${Number.isInteger(value) ? value : value.toFixed(1)} ${unit}`;
}

function conditionLabel(code: number | null): string {
  if (code === 45) return 'Fog · model forecast';
  if (code === 48) return 'Depositing rime fog · model forecast';
  if (code === 0) return 'Clear sky · model forecast';
  if (code === 1) return 'Mainly clear · model forecast';
  if (code === 2) return 'Partly cloudy · model forecast';
  if (code === 3) return 'Overcast · model forecast';
  if (code !== null && code >= 51 && code <= 67) return 'Drizzle or rain · model forecast';
  if (code !== null && code >= 71 && code <= 77) return 'Snow · model forecast';
  if (code !== null && code >= 80 && code <= 82) return 'Rain showers · model forecast';
  if (code !== null && (code === 85 || code === 86)) return 'Snow showers · model forecast';
  if (code !== null && code >= 95 && code <= 99) return 'Thunderstorm · model forecast';
  return code === null ? 'Condition label unavailable' : 'Other WMO condition · model forecast';
}

function RiskAssessmentSummary({ assessment }: { assessment: RiskAssessment }) {
  return <div className="risk-assessment-result" aria-live="polite"><div><span className="status-tag status-unavailable">{assessment.assessment_status.toUpperCase()} · NO SCORE</span><span className="risk-evidence-meta">{assessment.evidence_completeness.available_factors}/{assessment.evidence_completeness.required_factors} factors available · {new Date(assessment.assessed_at).toLocaleString()}</span></div><p>{assessment.uncertainty}</p><ul>{assessment.factors.map(factor => <li key={factor.name}><span><strong>{factor.name}</strong><small>{factor.explanation}</small></span><b>{factor.value === null ? 'Unavailable' : `${factor.value} ${factor.unit}`}</b></li>)}</ul><p className="risk-missing-list"><strong>Missing:</strong> {assessment.missing_factors.join(', ')}.</p><small>{assessment.weight_note} {assessment.disclaimer}</small></div>;
}
