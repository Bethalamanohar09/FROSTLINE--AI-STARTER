import { useState, type FormEvent } from 'react';
import type { Journey, JourneyInput, WeatherReport } from '../lib/api';
import Icon from '../components/Icon';
import SectionHeading from '../components/SectionHeading';
import { ErrorState } from '../components/InlineState';

export default function PlannerPage({ journey, weather, journeyLoading, journeyError, onCreate, onWeather }: {
  journey: Journey | null; weather: WeatherReport | null; journeyLoading: boolean; journeyError: string;
  onCreate: (journey: JourneyInput) => Promise<void>; onWeather: () => void;
}) {
  const [origin, setOrigin] = useState(''); const [destination, setDestination] = useState(''); const [departure, setDeparture] = useState(''); const [transport, setTransport] = useState<JourneyInput['transport_type']>('unspecified'); const [notes, setNotes] = useState('');
  const submit = (event: FormEvent) => { event.preventDefault(); void onCreate({ origin: origin.trim(), destination: destination.trim(), departure_at: new Date(departure).toISOString(), transport_type: transport, notes: notes.trim() || undefined }); };
  return <div className="page-stack planner-page"><SectionHeading eyebrow="JOURNEY PLANNER · HYDERABAD PILOT" title="Plan the trip. See what is missing." description="Save a journey with the backend. Weather is requested separately only after you select and confirm a location." />
    <section className="planner-intro-banner"><Icon name="info" size={18} /><p><strong>Evidence status</strong> Weather is model-based forecast data, not a direct observation. Transport, verified waiting locations and journey monitoring are not connected.</p></section>
    <div className="planner-layout"><form className="content-panel journey-form" onSubmit={submit}>
      <div className="form-heading"><span className="form-step">01</span><div><p className="eyebrow"><span /> SAVE A JOURNEY</p><h2>Where are you going?</h2><p>Journey details are sent to the backend under your authenticated account.</p></div></div>
      <label className="field-control">Starting point<input required maxLength={120} value={origin} onChange={event => setOrigin(event.target.value)} placeholder="e.g. Secunderabad" autoComplete="off" /></label>
      <label className="field-control">Destination<input required maxLength={120} value={destination} onChange={event => setDestination(event.target.value)} placeholder="e.g. Gachibowli" autoComplete="off" /></label>
      <div className="form-row"><label className="field-control">Departure date &amp; time<input required type="datetime-local" value={departure} onChange={event => setDeparture(event.target.value)} /></label><label className="field-control">Transport mode<select value={transport} onChange={event => setTransport(event.target.value as JourneyInput['transport_type'])}><option value="unspecified">Not specified</option><option value="walk">Walk</option><option value="bus">Bus</option><option value="train">Train / metro</option><option value="car">Car</option><option value="other">Other</option></select></label></div>
      <label className="field-control">Notes <span className="field-optional">OPTIONAL</span><textarea rows={3} maxLength={500} value={notes} onChange={event => setNotes(event.target.value)} placeholder="Optional reminder for yourself" /></label>
      {journeyError && <ErrorState message={journeyError} />}
      {journey && <div className="saved-journey-state" role="status"><Icon name="checkin" size={17} /><div><strong>Journey created by the backend</strong><small>{journey.origin} → {journey.destination} · {journey.status} · {new Date(journey.created_at).toLocaleString()}</small></div></div>}
      <button className="button-primary form-action" disabled={journeyLoading || !departure}>{journeyLoading ? <><span className="spinner spinner-light" /> Saving journey…</> : <>Save journey <Icon name="arrow" size={16} /></>}</button>
    </form>
    <section className="planner-side"><div className="content-panel missing-data-panel"><p className="eyebrow"><span /> AVAILABLE CONTEXT</p><h2>{weather ? `Weather context for ${weather.provider}` : 'Select a location for weather context.'}</h2><div className="missing-data-list"><div><Icon name="weather" /><span><strong>Weather &amp; visibility</strong><small>{weather ? `${weather.current.classification} · retrieved ${new Date(weather.retrieved_at).toLocaleTimeString()}` : 'No location has been confirmed yet'}</small></span><b>{weather?.freshness.status ?? 'Not requested'}</b></div><div><Icon name="route" /><span><strong>Transport</strong><small>Hyderabad feed not verified</small></span><b>Unavailable</b></div><div><Icon name="places" /><span><strong>Waiting point</strong><small>No approved locations</small></span><b>Unavailable</b></div></div><small className="form-footnote">Weather comes from a model forecast. A missing data point is not a clear condition.</small><button type="button" className="button-outline planner-weather-link" onClick={onWeather}>Choose a weather location <Icon name="arrow" size={15} /></button></div></section></div>
  </div>;
}
