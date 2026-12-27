// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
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
    data: url.includes('anomalies') ? [] : { brouterCutoff: 1.5, mlSensitivity: 0.8, autoBan: true, version: 3 },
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

const renderOwner = () => {
  auth.role = 'GLOBAL_OWNER';
  renderWithMantine(
    <MemoryRouter>
      <AntiCheat />
    </MemoryRouter>,
  );
};
const autoReject = () => screen.getByRole<HTMLInputElement>('switch');

it('does not allow editing when the setting could not be read', async () => {
  api.get.mockImplementation(async (url: string) => {
    if (url.includes('config')) throw new Error('503');
    return { data: [] };
  });
  renderOwner();
  await screen.findByText(/system clean|system czysty/);

  expect(autoReject().disabled).toBe(true);
  fireEvent.click(autoReject());
  expect(api.post).not.toHaveBeenCalled();
});

it('goes back to the previous value when saving fails', async () => {
  api.post.mockRejectedValue(new Error('503'));
  renderOwner();
  await screen.findByText(/system clean|system czysty/);

  fireEvent.click(autoReject());

  expect(api.post).toHaveBeenCalledWith('/activities/telemetry/config/', {
    brouterCutoff: 1.5,
    mlSensitivity: 0.8,
    autoBan: false,
    version: 3,
  });
  await waitFor(() => expect(autoReject().disabled).toBe(false));
  expect(autoReject().checked).toBe(true);
});

it('shows what the server holds after a save without a clear answer', async () => {
  api.post.mockImplementation(async () => {
    api.get.mockImplementation(async (url: string) => ({
      data: url.includes('anomalies') ? [] : { brouterCutoff: 1.5, mlSensitivity: 0.8, autoBan: false, version: 4 },
    }));
    throw new Error('503');
  });
  renderOwner();
  await screen.findByText(/system clean|system czysty/);

  fireEvent.click(autoReject());

  await waitFor(() => expect(autoReject().disabled).toBe(false));
  expect(autoReject().checked).toBe(false);
});
