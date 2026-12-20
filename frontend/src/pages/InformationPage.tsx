import { useEffect, useState } from 'react';
import type { Journey, RiskAssessment } from '../lib/api';
import type { FrostlineUser, AuthMode } from '../lib/authClient';
import type { WorkspacePage } from '../components/WorkspaceShell';
import Icon from '../components/Icon';
import SectionHeading from '../components/SectionHeading';
import { EmptyState } from '../components/InlineState';

export default function InformationPage({ page, journey, risk, user, mode, onSignOut, onPlan }: {
  page: WorkspacePage; journey?: Journey | null; risk?: RiskAssessment | null; user?: FrostlineUser | null; mode?: AuthMode;
  onSignOut?: () => void; onPlan?: () => void;
}) {
  if (page === 'Profile') return <ProfilePage user={user ?? null} mode={mode ?? 'unconfigured'} onSignOut={onSignOut ?? (() => {})} />;
  if (page === 'Privacy & security') return <PrivacyPage mode={mode ?? 'unconfigured'} />;
  if (page === 'Settings') return <SettingsPage />;
  if (page === 'Journey monitoring') return <MonitoringPage journey={journey ?? null} onPlan={onPlan} />;
  if (page === 'Journey history') return <AvailabilityPage icon="history" eyebrow="PERSONAL JOURNEY RECORD" title="Open your saved journeys." summary="Journey history is available in the account workspace, where saved records can be listed, retrieved and updated." actionLabel="Plan a journey" action={onPlan} />;
  if (page === 'Winter risk insights') return <RiskAvailabilityPage risk={risk ?? null} onPlan={onPlan} />;
  if (page === 'Community intelligence') return <CommunityPage />;
  if (page === 'Local disruptions') return <TransportPage />;
  if (page === 'AI safety assistant') return <AssistantPage risk={risk ?? null} onPlan={onPlan} />;
  if (page === 'Check-ins') return <AvailabilityPage icon="checkin" eyebrow="JOURNEY PROTECTION" title="No check-ins are scheduled." summary="Journey monitoring, reminder scheduling and check-in recording are not connected. Creating a journey does not start monitoring or send alerts." />;
  if (page === 'Trusted contacts') return <AvailabilityPage icon="contacts" eyebrow="CONSENT AND CONTACTS" title="Trusted contacts are not configured." summary="Frostline has no trusted-contact storage or alert workflow yet. No contact information is collected and no alerts are sent." />;
  return <AvailabilityPage icon="notifications" eyebrow="ACCOUNT UPDATES" title="Notifications are not configured." summary="This version does not schedule reminders, send push messages or contact anyone. No notification preferences are being used." />;
}

function ProfilePage({ user, mode, onSignOut }: { user: FrostlineUser | null; mode: AuthMode; onSignOut: () => void }) {
  return <div className="page-stack"><SectionHeading eyebrow="ACCOUNT · PROFILE" title="Your account." description="Identity information comes from the currently configured sign-in mode." /><section className="profile-record"><span className="profile-monogram">{(user?.name || 'F').slice(0, 1).toUpperCase()}</span><div><span className="profile-mode">{mode === 'cognito' ? 'COGNITO USER POOL' : mode === 'development' ? 'LOCAL DEVELOPMENT IDENTITY' : 'IDENTITY PROVIDER UNCONFIGURED'}</span><h2>{user?.name || 'Frostline user'}</h2><p>{user?.email || 'No email available'}</p><small>{user?.groups?.length ? `Groups: ${user.groups.join(', ')}` : 'No elevated roles present.'}</small></div><button className="button-outline" onClick={onSignOut}>Sign out <Icon name="arrow" size={15} /></button></section></div>;
}

function PrivacyPage({ mode }: { mode: AuthMode }) {
  return <div className="page-stack"><SectionHeading eyebrow="ACCOUNT · PRIVACY" title="Privacy and security." description="Clear boundaries for what the current application stores and what it does not do." /><div className="privacy-rows"><article><Icon name="shield" /><div><strong>Account credentials</strong><p>{mode === 'cognito' ? 'Amazon Cognito handles your sign-in credentials.' : mode === 'development' ? 'Local development mode is a demo identity only. Do not use it for real personal data.' : 'No identity provider is configured.'} Frostline does not store your password.</p></div></article><article><Icon name="journey" /><div><strong>Journey records</strong><p>Signed-in users can create, list, retrieve and update status for their own records. Export and deletion controls are not available.</p></div></article><article><Icon name="places" /><div><strong>Location access</strong><p>This frontend does not request browser geolocation or share a private location with other users.</p></div></article><article><Icon name="notifications" /><div><strong>Contact notifications</strong><p>No trusted-contact information is collected, and no notifications are sent.</p></div></article></div></div>;
}

function SettingsPage() {
  const [contrast, setContrast] = useState(() => localStorage.getItem('frostline-high-contrast') === 'true');
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('frostline-reduce-motion') === 'true');
  useEffect(() => { document.documentElement.dataset.contrast = contrast ? 'high' : 'standard'; localStorage.setItem('frostline-high-contrast', String(contrast)); }, [contrast]);
  useEffect(() => { document.documentElement.dataset.motion = reduceMotion ? 'reduced' : 'system'; localStorage.setItem('frostline-reduce-motion', String(reduceMotion)); }, [reduceMotion]);
  return <div className="page-stack"><SectionHeading eyebrow="ACCOUNT · PREFERENCES" title="Make the workspace yours." description="These accessibility preferences are saved only in this browser. They do not change account or journey data." /><div className="settings-list"><PreferenceToggle title="Higher contrast" description="Increase key text and control contrast." checked={contrast} onChange={setContrast} /><PreferenceToggle title="Reduce decorative motion" description="Pause snowfall and other non-essential transitions." checked={reduceMotion} onChange={setReduceMotion} /></div><p className="settings-footnote"><Icon name="info" size={15} /> Your device's reduced-motion setting is respected as well.</p></div>;
}

function PreferenceToggle({ title, description, checked, onChange }: { title: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  const id = `preference-${title.toLowerCase().replace(/\s/g, '-')}`;
  return <div className="preference-row"><div><label htmlFor={id}>{title}</label><p>{description}</p></div><input id={id} className="toggle-input" type="checkbox" role="switch" checked={checked} onChange={event => onChange(event.target.checked)} /></div>;
}

function MonitoringPage({ journey, onPlan }: { journey: Journey | null; onPlan?: () => void }) {
  return <div className="page-stack"><SectionHeading eyebrow="JOURNEY PROTECTION · MONITORING" title={journey ? 'Journey is planned, not monitored.' : 'Monitoring starts with a saved journey.'} description="Frostline will not describe a journey as monitored unless check-ins and reminders are actually scheduled." />{journey ? <section className="journey-detail-record"><div className="journey-detail-label"><span className="status-tag">PLANNED</span><span>{journey.transport_type.toUpperCase()}</span></div><h2>{journey.origin} <span>→</span> {journey.destination}</h2><p>Departure {new Date(journey.departure_at).toLocaleString()}</p><div className="journey-monitor-warning"><Icon name="info" /><span><strong>No monitoring is active.</strong> No check-in schedule, reminder, or escalation has been created for this journey.</span></div></section> : <EmptyState icon="journey" title="No journey in this session."><p>Journey creation is available in the planner. Monitoring remains unavailable in this release.</p>{onPlan && <button className="button-outline" onClick={onPlan}>Open planner <Icon name="arrow" size={15} /></button>}</EmptyState>}</div>;
}

function AvailabilityPage({ icon, eyebrow, title, summary, actionLabel, action }: { icon: 'info' | 'history' | 'checkin' | 'contacts' | 'notifications'; eyebrow: string; title: string; summary: string; actionLabel?: string; action?: () => void }) {
  return <div className="page-stack"><SectionHeading eyebrow={eyebrow} title={title} description={summary} /><EmptyState icon={icon} title="Service not connected"><p>This screen is ready to show backend-backed information when the corresponding API is implemented. Nothing is simulated here.</p>{action && actionLabel && <button className="button-outline" onClick={action}>{actionLabel} <Icon name="arrow" size={15} /></button>}</EmptyState></div>;
}

function RiskAvailabilityPage({ risk, onPlan }: { risk: RiskAssessment | null; onPlan?: () => void }) {
  return <div className="page-stack"><SectionHeading eyebrow="WINTER INTELLIGENCE · RISK" title="Risk needs current evidence." description="Frostline reports available evidence and gaps. It withholds a score until the required transport, waiting-point and community evidence exists." />{risk ? <div className="local-risk-reference"><span className="status-tag status-unavailable">{risk.assessment_status.toUpperCase()} · {risk.score === null ? 'NO SCORE' : risk.score}</span><h2>{risk.risk_level || 'No risk level assigned'}</h2><p>{risk.uncertainty}</p><small>{new Date(risk.assessed_at).toLocaleString()} · {risk.disclaimer}</small></div> : <EmptyState icon="weather" title="No evidence assessment yet."><p>Choose and confirm a location in Weather &amp; visibility, then ask Frostline to review the available evidence.</p>{onPlan && <button className="button-outline" onClick={onPlan}>Open journey planner <Icon name="arrow" size={15} /></button>}</EmptyState>}</div>;
}

function CommunityPage() {
  const categories = ['Fog and low visibility', 'Transport disruption', 'Facility closed', 'Waiting location issue', 'Other winter disruption'];
  return <div className="page-stack"><SectionHeading eyebrow="COMMUNITY INTELLIGENCE · REPORT STATUS" title="Local reports need review." description="No report API or moderation workflow is connected. Frostline is not collecting a report or your location on this screen." /><div className="report-workflow"><div className="report-workflow-heading"><span className="status-tag status-unavailable">NOT CONNECTED</span><h2>What this service will support</h2></div><ul>{categories.map((category, index) => <li key={category}><span>{String(index + 1).padStart(2, '0')}</span>{category}<small>Unavailable</small></li>)}</ul><p>When reporting is implemented, submissions will be timestamped and treated as unverified until reviewed. Expired reports will not remain current by default.</p></div></div>;
}

function TransportPage() {
  return <div className="page-stack"><SectionHeading eyebrow="HYDERABAD · TRANSPORT DATA" title="Transport information unavailable." description="No verified Hyderabad live service or disruption feed is configured." /><section className="transport-source-panel"><Icon name="route" size={21} /><div><strong>Static schedules are not live operations data.</strong><p>Operator source, license, coverage and update cadence need to be confirmed before schedules, positions, delays or disruptions can be shown. No bus or metro data is invented here.</p><span>PROVIDER STATUS · UNAVAILABLE</span></div></section></div>;
}

function AssistantPage({ risk, onPlan }: { risk: RiskAssessment | null; onPlan?: () => void }) {
  return <div className="page-stack"><SectionHeading eyebrow="FROSTLINE ASSISTANT · SERVICE STATUS" title="Answers should follow the evidence." description="There is no AI model connected. This screen gives you the current service status rather than presenting a simulated conversation." /><section className="assistant-status-panel"><span className="assistant-status-icon"><Icon name="assistant" size={23} /></span><div><span className="status-tag status-unavailable">PROVIDER NOT CONFIGURED</span><h2>No assistant response service is active.</h2><p>A future assistant should cite current Frostline data, describe missing sources and distinguish official information from community reports. It must not recommend a location or claim a journey is safe without evidence.</p>{risk && <p className="assistant-risk-note">The latest evidence assessment is {risk.assessment_status}; a score is withheld when required sources are missing.</p>}{onPlan && <button className="button-outline" onClick={onPlan}>Review planner and available data <Icon name="arrow" size={15} /></button>}</div></section></div>;
}
