// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ActivitiesList } from '../modules/analytics/ActivitiesList';
import { renderWithMantine } from '../test-utils/renderWithMantine';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../api/client', () => ({ apiClient: api }));
vi.mock('../core/auth/useAuth', () => ({ useAuth: () => ({ user: { role: 'GLOBAL_OWNER' } }) }));
vi.mock('../hooks/useTenantScope', () => ({ useTenantScope: () => ({ isTenantScoped: false }) }));

const activity = (id: number) => ({
  id, user: `rider${id}`, type: 'BIKE', start_time: '2026-01-01T10:00:00Z', distance: 1000, is_verified: false,
});

beforeEach(() => {
  // jsdom has none and the lists of options scroll.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView ??= () => {};
  api.get.mockResolvedValue({ data: [activity(7), activity(8)] });
  api.post.mockResolvedValue({ data: {} });
  renderWithMantine(
    <MemoryRouter>
      <ActivitiesList />
    </MemoryRouter>,
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const openReject = async () => {
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Select all' }));
  fireEvent.click(screen.getByRole('button', { name: 'Reject Selected' }));
  return screen.findByRole('dialog');
};
const confirm = (dialog: HTMLElement) =>
  within(dialog).getByRole<HTMLButtonElement>('button', { name: /^(Reject|Odrzuć)$/ });

it('asks for one reason and sends it for every selected ride', async () => {
  const dialog = await openReject();
  expect(confirm(dialog).disabled).toBe(true);
  expect(api.post).not.toHaveBeenCalled();

  fireEvent.click(within(dialog).getByRole('combobox'));
  fireEvent.click((await screen.findAllByRole('option', { hidden: true }))[0]!);
  fireEvent.change(within(dialog).getByRole('textbox', { name: /Notes|Notatk|Uwagi/i }), {
    target: { value: 'skok pozycji' },
  });
  fireEvent.click(confirm(dialog));

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const body = { reason: 'GPS_SPOOF', notes: 'skok pozycji' };
  expect(api.post.mock.calls).toEqual([
    ['/activities/admin/reject/7/', body],
    ['/activities/admin/reject/8/', body],
  ]);

  // The next group must not inherit the previous reason.
  expect(confirm(await openReject()).disabled).toBe(true);
});
