// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AntiCheat } from '../modules/anti-cheat/AntiCheat';
import { renderWithMantine } from '../test-utils/renderWithMantine';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../api/client', () => ({ apiClient: api }));
const auth = vi.hoisted(() => ({ role: '' }));
vi.mock('../core/auth/useAuth', () => ({ useAuth: () => ({ user: { role: auth.role } }) }));

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  api.get.mockImplementation(async (url: string) => ({
    data: url.includes('anomalies') ? [] : { brouterCutoff: 1.5, mlSensitivity: 0.8, autoBan: true },
  }));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ['GLOBAL_OWNER', 1],
  ['TENANT_ADMIN', 0],
  ['TENANT_MODERATOR', 0],
])('offers the setting switch to %s: %i', async (role, switches) => {
  auth.role = role;
  renderWithMantine(
    <MemoryRouter>
      <AntiCheat />
    </MemoryRouter>,
  );
  await screen.findByText(/system clean|system czysty/);

  expect(screen.queryAllByRole('switch')).toHaveLength(switches);
});
