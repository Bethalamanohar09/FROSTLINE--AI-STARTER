export type IconName = 'overview' | 'journey' | 'monitor' | 'places' | 'reports' | 'history' | 'checkin' | 'contacts' | 'notifications' | 'weather' | 'assistant' | 'profile' | 'privacy' | 'settings' | 'arrow' | 'menu' | 'close' | 'snow' | 'route' | 'shield' | 'clock' | 'refresh' | 'info';

const paths: Record<IconName, string> = {
  overview: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',
  journey: 'M5 19 19 5M7 5h12v12M4 8V4h4M20 16v4h-4',
  monitor: 'M3 12h4l3-8 4 16 3-8h4', places: 'M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  reports: 'M4 4h16v13H8l-4 4V4Zm4 5h8m-8 4h5', history: 'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-2v6l4 2',
  checkin: 'M5 12l4 4L19 6', contacts: 'M16 20v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1m6-9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7a4 4 0 0 1 0 8m1 3h1a4 4 0 0 1 4 4v1',
  notifications: 'M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4', weather: 'M6 18a4 4 0 1 1 1-7.9A6 6 0 0 1 19 12a3 3 0 0 1-1 6H6Z',
  assistant: 'M12 3v3m0 12v3m9-9h-3M6 12H3m15.4-6.4-2.1 2.1M7.7 16.3l-2.1 2.1m12.8 0-2.1-2.1M7.7 7.7 5.6 5.6M12 9l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z',
  profile: 'M20 21a8 8 0 0 0-16 0m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', privacy: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Zm-3-11 2 2 4-4',
  settings: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm0-12v2m0 13v2m9-8h-2M5 12H3m15.4-6.4L17 7m-10 10-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6',
  arrow: 'M5 12h14m-6-6 6 6-6 6', menu: 'M4 7h16M4 12h16M4 17h16', close: 'm6 6 12 12M18 6 6 18', snow: 'M12 2v20M4 6l16 12M20 6 4 18m8-16 2 2m-2-2-2 2m2 16 2-2m-2 2-2-2M4 6h3M4 6l1-3m15 3h-3m3 0-1-3M4 18h3m-3 0 1 3m15-3h-3m3 0-1 3',
  route: 'M5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm14 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM7 17h10M5 15V8a3 3 0 0 1 3-3h5m-2-2 2 2-2 2m3-2h2a3 3 0 0 1 3 3v7',
  shield: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Zm-3-11 2 2 4-4', clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l4 2', refresh: 'M20 7v5h-5M4 17v-5h5m-3-3a7 7 0 0 1 12-2l2 2M4 13l2 2a7 7 0 0 0 12-2', info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-14h.01M11 12h1v5h1',
};

export default function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
