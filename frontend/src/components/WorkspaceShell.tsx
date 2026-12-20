import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FrostlineUser } from '../lib/authClient';
import Icon from './Icon';
import StatusPill, { type ConnectionStatus } from './StatusPill';

export type WorkspacePage = 'Overview' | 'Plan a journey' | 'Journey monitoring' | 'Safe-handoff points' | 'Community intelligence' | 'Local disruptions' | 'Journey history' | 'Check-ins' | 'Trusted contacts' | 'Notifications' | 'Weather & visibility' | 'Winter risk insights' | 'AI safety assistant' | 'Profile' | 'Privacy & security' | 'Settings';
const groups: { label: string; items: { label: WorkspacePage; icon: Parameters<typeof Icon>[0]['name'] }[] }[] = [
  { label: 'YOUR JOURNEY', items: [{ label: 'Overview', icon: 'overview' }, { label: 'Plan a journey', icon: 'journey' }, { label: 'Journey monitoring', icon: 'monitor' }, { label: 'Journey history', icon: 'history' }] },
  { label: 'LOCAL INTELLIGENCE', items: [{ label: 'Weather & visibility', icon: 'weather' }, { label: 'Safe-handoff points', icon: 'places' }, { label: 'Community intelligence', icon: 'reports' }, { label: 'Local disruptions', icon: 'route' }, { label: 'Winter risk insights', icon: 'monitor' }] },
  { label: 'PERSONAL', items: [{ label: 'Check-ins', icon: 'checkin' }, { label: 'Trusted contacts', icon: 'contacts' }, { label: 'Notifications', icon: 'notifications' }, { label: 'AI safety assistant', icon: 'assistant' }] },
  { label: 'ACCOUNT', items: [{ label: 'Profile', icon: 'profile' }, { label: 'Privacy & security', icon: 'privacy' }, { label: 'Settings', icon: 'settings' }] },
];

export default function WorkspaceShell({ page, status, user, children, onNavigate, onRetry, onSignOut }: {
  page: WorkspacePage; status: ConnectionStatus; user: FrostlineUser | null; children: ReactNode;
  onNavigate: (page: WorkspacePage) => void; onRetry: () => void; onSignOut: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const railRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const wasMenuOpen = useRef(false);
  const navigate = (next: WorkspacePage) => { onNavigate(next); setMenuOpen(false); };
  useEffect(() => {
    if (menuOpen) railRef.current?.querySelector<HTMLButtonElement>('.rail-link')?.focus();
    else if (wasMenuOpen.current) menuButtonRef.current?.focus();
    wasMenuOpen.current = menuOpen;
  }, [menuOpen]);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);
  return <div className="workspace-frame">
    <a className="skip-to-content" href="#main-content">Skip to main content</a>
    {menuOpen && <button className="drawer-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <aside ref={railRef} id="primary-navigation" className={`workspace-rail ${menuOpen ? 'rail-open' : ''}`} aria-label="Workspace navigation">
      <a className="brand-lockup" href="/" aria-label="Frostline AI home"><span className="brand-glyph"><Icon name="snow" size={20} /></span><span>FROSTLINE<small>WINTER MOBILITY</small></span></a>
      <div className="rail-location"><span className="location-dot" /> HYDERABAD PILOT <small>INDIA</small></div>
      <nav className="rail-navigation" aria-label="Workspace sections">{groups.map(group => <section className="rail-group" key={group.label}>
        <h2>{group.label}</h2>
        {group.items.map(item => <button key={item.label} className={`rail-link ${page === item.label ? 'rail-link-active' : ''}`} aria-current={page === item.label ? 'page' : undefined} onClick={() => navigate(item.label)}>
          <Icon name={item.icon} size={17} /><span>{item.label}</span>{page === item.label && <span className="rail-current-mark" />}
        </button>)}
      </section>)}</nav>
      <div className="rail-footer">
        <div className="privacy-note"><Icon name="shield" size={16} /><span><strong>Information, with context</strong><small>Sources and unknowns stay visible.</small></span></div>
        <button className="account-link" onClick={() => navigate('Profile')}><span className="user-monogram">{(user?.name || 'F').slice(0, 1).toUpperCase()}</span><span className="account-copy"><strong>{user?.name || 'Frostline user'}</strong><small>{user?.isDevelopmentUser ? 'Local development' : user?.email || 'Account'}</small></span><Icon name="arrow" size={15} /></button>
      </div>
    </aside>
    <div className="workspace-main">
      <header className="workspace-topbar">
        <button ref={menuButtonRef} className="menu-toggle" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? 'close' : 'menu'} /></button>
        <div className="topbar-context"><span>FROSTLINE / WORKSPACE</span><strong>{page}</strong></div>
        <div className="topbar-actions"><StatusPill status={status} onRetry={onRetry} /><span className="season-marker"><Icon name="snow" size={14} /> WINTER SYSTEMS</span><button className="sign-out-button" onClick={onSignOut}>Sign out <Icon name="arrow" size={14} /></button></div>
      </header>
      <main id="main-content" className="workspace-content" tabIndex={-1}>{children}</main>
    </div>
  </div>;
}
