import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type Journey, type JourneyInput, type JourneyStatus, type RiskAssessment, type SafePoint, type WeatherLocation, type WeatherReport } from '../lib/api';
import { useAuth } from '../auth/AuthContext';
import { authMode, type AuthMode, type FrostlineUser } from '../lib/authClient';
import WorkspaceShell, { type WorkspacePage } from './WorkspaceShell';
import OverviewPage from '../pages/OverviewPage';
import PlannerPage from '../pages/PlannerPage';
import WeatherPage from '../pages/WeatherPage';
import SafePointsPage from '../pages/SafePointsPage';
import InformationPage from '../pages/InformationPage';
import JourneyHistoryPage from '../pages/JourneyHistoryPage';

type ConnectionStatus = 'checking' | 'connected' | 'degraded' | 'unavailable';
const demoToolsEnabled = import.meta.env.DEV && authMode === 'development';

export default function Workspace() {
  const navigate = useNavigate();
  const { user, signOut, mode } = useAuth();
  const [page, setPage] = useState<WorkspacePage>('Overview');
  const [connection, setConnection] = useState<ConnectionStatus>('checking');
  const [connectionError, setConnectionError] = useState('');
  const [safePoints, setSafePoints] = useState<SafePoint[]>([]);
  const [safePointsMeta, setSafePointsMeta] = useState<{ source: string; retrieved_at: string } | null>(null);
  const [safePointsLoading, setSafePointsLoading] = useState(true);
  const [safePointsError, setSafePointsError] = useState('');
  const [risk, setRisk] = useState<RiskAssessment | null>(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState('');
  const [weatherLocation, setWeatherLocation] = useState<WeatherLocation | null>(null);
  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState('');
  const [journey, setJourney] = useState<Journey | null>(null);
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [selectedJourney, setSelectedJourney] = useState<Journey | null>(null);
  const [journeyCursor, setJourneyCursor] = useState<string | null>(null);
  const [journeyLoading, setJourneyLoading] = useState(false);
  const [journeyError, setJourneyError] = useState('');
  const endpointFailures = useRef(new Set<string>());
  const [endpointIssues, setEndpointIssues] = useState<string[]>([]);

  const checkBackend = useCallback(async (showLoading = false) => {
    if (showLoading) setSafePointsLoading(true);
    setSafePointsError('');
    const [healthResult, pointsResult] = await Promise.allSettled([api.health(), api.safePoints()]);
    const healthOk = healthResult.status === 'fulfilled' && healthResult.value.status === 'ok';
    const pointsOk = pointsResult.status === 'fulfilled';
    if (healthOk) setConnectionError('');
    else setConnectionError(healthResult.status === 'rejected' ? healthResult.reason.message : 'The health endpoint returned an unexpected response.');
    if (pointsOk) {
      const result = pointsResult.value;
      setSafePoints(result.items);
      setSafePointsMeta({ source: result.source, retrieved_at: result.retrieved_at });
    } else setSafePointsError(pointsResult.reason instanceof Error ? pointsResult.reason.message : 'Safe-point service is unavailable.');
    const status: ConnectionStatus = healthOk && pointsOk
      ? endpointFailures.current.size ? 'degraded' : 'connected'
      : healthOk || pointsOk ? 'degraded' : 'unavailable';
    setConnection(status);
    if (showLoading) setSafePointsLoading(false);
  }, []);

  useEffect(() => {
    void checkBackend(true);
    const timer = window.setInterval(() => void checkBackend(), 30_000);
    return () => window.clearInterval(timer);
  }, [checkBackend]);

  const recordEndpoint = (name: string, failed: boolean) => {
    if (failed) endpointFailures.current.add(name);
    else endpointFailures.current.delete(name);
    setEndpointIssues([...endpointFailures.current]);
    void checkBackend();
  };

  const loadJourneys = useCallback(async (cursor: string | null = null) => {
    setJourneyLoading(true); setJourneyError('');
    try {
      const result = await api.journeys(cursor);
      setJourneys(previous => cursor ? [...previous, ...result.items.filter(item => !previous.some(old => old.journey_id === item.journey_id))] : result.items);
      setJourneyCursor(result.next_cursor);
      setJourney(previous => previous ?? result.items[0] ?? null);
      recordEndpoint('Journey persistence', false);
    } catch (error) {
      setJourneyError(error instanceof Error ? error.message : 'Saved journeys could not be loaded.');
      recordEndpoint('Journey persistence', true);
    } finally { setJourneyLoading(false); }
  }, []);

  useEffect(() => { void loadJourneys(); }, [loadJourneys]);

  const retrieveJourney = async (journeyId: string) => {
    setJourneyLoading(true); setJourneyError('');
    try { setSelectedJourney(await api.journey(journeyId)); recordEndpoint('Journey retrieval', false); }
    catch (error) { setJourneyError(error instanceof Error ? error.message : 'Journey could not be retrieved.'); recordEndpoint('Journey retrieval', true); }
    finally { setJourneyLoading(false); }
  };

  const updateJourneyStatus = async (journeyId: string, status: Exclude<JourneyStatus, 'planned'>) => {
    setJourneyLoading(true); setJourneyError('');
    try {
      const updated = await api.updateJourneyStatus(journeyId, status);
      setSelectedJourney(updated);
      setJourneys(previous => previous.map(item => item.journey_id === journeyId ? updated : item));
      setJourney(previous => previous?.journey_id === journeyId ? updated : previous);
      recordEndpoint('Journey update', false);
    } catch (error) { setJourneyError(error instanceof Error ? error.message : 'Journey status could not be updated.'); recordEndpoint('Journey update', true); }
    finally { setJourneyLoading(false); }
  };

  const loadWeather = async (location: WeatherLocation) => {
    setWeatherLocation(location); setWeatherLoading(true); setWeatherError(''); setRisk(null); setRiskError('');
    try { setWeather(await api.weather(location)); recordEndpoint('Weather provider', false); }
    catch (error) { setWeather(null); setWeatherError(error instanceof Error ? error.message : 'Weather information is unavailable.'); recordEndpoint('Weather provider', true); }
    finally { setWeatherLoading(false); }
  };

  const retryWeather = () => { if (weatherLocation) void loadWeather(weatherLocation); };

  const assess = async () => {
    if (!weatherLocation) return;
    setRiskLoading(true); setRiskError('');
    try { setRisk(await api.assessRisk({ latitude: weatherLocation.latitude, longitude: weatherLocation.longitude })); recordEndpoint('Risk assessment', false); }
    catch (error) { setRiskError(error instanceof Error ? error.message : 'The evidence assessment could not be completed.'); recordEndpoint('Risk assessment', true); }
    finally { setRiskLoading(false); }
  };

  const createJourney = async (input: JourneyInput) => {
    setJourneyLoading(true); setJourneyError('');
    try {
      const created = await api.createJourney(input);
      setJourney(created); setJourneys(previous => [created, ...previous.filter(item => item.journey_id !== created.journey_id)]);
      setSelectedJourney(created); recordEndpoint('Journey creation', false);
    }
    catch (error) { setJourneyError(error instanceof Error ? error.message : 'Journey could not be saved.'); recordEndpoint('Journey creation', true); }
    finally { setJourneyLoading(false); }
  };

  const leaveWorkspace = async () => { await signOut(); navigate('/', { replace: true }); };
  const showPage = (next: WorkspacePage) => setPage(next);
  const renderPage = () => {
    const shared = { journey, risk, demoToolsEnabled, weather, weatherLocation, onPlan: () => showPage('Plan a journey'), onShowHistory: () => showPage('Journey history') };
    if (page === 'Overview') return <OverviewPage {...shared} journeyCount={journeys.length} connection={connection} connectionError={connectionError} endpointIssues={endpointIssues} safePoints={safePoints} safePointsLoading={safePointsLoading} safePointsError={safePointsError} onRetry={() => void checkBackend(true)} onNavigate={showPage} onWeather={() => showPage('Weather & visibility')} />;
    if (page === 'Plan a journey') return <PlannerPage journey={journey} weather={weather} journeyLoading={journeyLoading} journeyError={journeyError} onCreate={createJourney} onWeather={() => showPage('Weather & visibility')} />;
    if (page === 'Journey history') return <JourneyHistoryPage journeys={journeys} selectedJourney={selectedJourney} loading={journeyLoading} error={journeyError} nextCursor={journeyCursor} onRetry={() => void loadJourneys()} onLoadMore={cursor => void loadJourneys(cursor)} onRetrieve={id => void retrieveJourney(id)} onUpdateStatus={(id, status) => void updateJourneyStatus(id, status)} onPlan={() => showPage('Plan a journey')} />;
    if (page === 'Weather & visibility') return <WeatherPage location={weatherLocation} weather={weather} weatherLoading={weatherLoading} weatherError={weatherError} risk={risk} riskLoading={riskLoading} riskError={riskError} onLoadWeather={loadWeather} onRetryWeather={retryWeather} onAssessRisk={() => void assess()} />;
    if (page === 'Safe-handoff points') return <SafePointsPage points={safePoints} meta={safePointsMeta} loading={safePointsLoading} error={safePointsError} demoToolsEnabled={demoToolsEnabled} onRetry={() => void checkBackend(true)} />;
    if (page === 'Profile') return <InformationPage page={page} user={user} mode={mode as AuthMode} onSignOut={() => void leaveWorkspace()} />;
    if (page === 'Privacy & security') return <InformationPage page={page} mode={mode as AuthMode} />;
    if (page === 'Settings') return <InformationPage page={page} />;
    return <InformationPage page={page} journey={journey} risk={risk} user={user as FrostlineUser | null} onPlan={() => showPage('Plan a journey')} />;
  };

  return <WorkspaceShell page={page} status={connection} user={user} onNavigate={showPage} onRetry={() => void checkBackend(true)} onSignOut={() => void leaveWorkspace()}>
    {renderPage()}
  </WorkspaceShell>;
}
