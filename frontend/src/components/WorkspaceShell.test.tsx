import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WorkspaceShell, { type WorkspacePage } from './WorkspaceShell';

describe('workspace navigation', () => {
  it('exposes every workspace destination as a keyboard-accessible button', () => {
    const onNavigate = vi.fn();
    render(<WorkspaceShell page="Overview" status="connected" user={null} onNavigate={onNavigate} onRetry={vi.fn()} onSignOut={vi.fn()}><p>Page content</p></WorkspaceShell>);
    const destinations: WorkspacePage[] = ['Overview', 'Plan a journey', 'Journey monitoring', 'Journey history', 'Weather & visibility', 'Safe-handoff points', 'Community intelligence', 'Local disruptions', 'Winter risk insights', 'Check-ins', 'Trusted contacts', 'Notifications', 'AI safety assistant', 'Profile', 'Privacy & security', 'Settings'];
    for (const destination of destinations) {
      const button = screen.getByRole('button', { name: destination });
      expect(button.tagName).toBe('BUTTON');
      fireEvent.click(button);
      expect(onNavigate).toHaveBeenLastCalledWith(destination);
    }
    expect(screen.getByRole('button', { name: 'Overview' }).getAttribute('aria-current')).toBe('page');
  });

  it('announces and controls the mobile navigation drawer', () => {
    render(<WorkspaceShell page="Overview" status="checking" user={null} onNavigate={vi.fn()} onRetry={vi.fn()} onSignOut={vi.fn()}><p>Page content</p></WorkspaceShell>);
    const toggle = document.querySelector('.workspace-topbar .menu-toggle') as HTMLButtonElement;
    expect(toggle).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    const openToggle = document.querySelector('.workspace-topbar .menu-toggle') as HTMLButtonElement;
    expect(openToggle.getAttribute('aria-expanded')).toBe('true');
  });
});
