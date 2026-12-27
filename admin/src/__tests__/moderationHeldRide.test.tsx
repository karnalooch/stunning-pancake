// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ModerationInbox } from '../modules/moderation/ModerationInbox';
import { renderWithMantine } from '../test-utils/renderWithMantine';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('../api/client', () => ({ apiClient: api }));
vi.mock('../core/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 1, role: 'TENANT_MODERATOR' }, hasAnyPermission: () => true }),
}));

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const held = { id: 7, user: 'rider', type: 'BIKE', hold_reasons: ['held_speed'] };
  api.get.mockImplementation(async (url: string) => ({
    data: url.includes('queue') ? { results: [held] } : [],
  }));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it('shows a held ride in the queue with why it waits', async () => {
  renderWithMantine(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ModerationInbox />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  fireEvent.click(await screen.findByRole('tab', { name: /(Aktywności|Activities) \(1\)/ }));

  expect(await screen.findByText(/^(Wstrzymana: prędkość|Held: speed)$/)).toBeTruthy();
});
