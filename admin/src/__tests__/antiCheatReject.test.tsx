// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AntiCheat } from '../modules/anti-cheat/AntiCheat';
import { renderWithMantine } from '../test-utils/renderWithMantine';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../api/client', () => ({ apiClient: api }));

const anomaly = (activity_id: number) => ({
  id: `a${activity_id}`, activity_id, user: `rider${activity_id}`, type: 'ride', score: 0.1,
});

beforeEach(() => {
  // jsdom has none and the lists of options scroll.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView ??= () => {};
  api.get.mockImplementation(async (url: string) => ({
    data: url.includes('anomalies')
      ? [anomaly(7), anomaly(8)]
      : { brouterCutoff: 1.5, mlSensitivity: 0.8, autoBan: true },
  }));
  api.post.mockResolvedValue({ data: {} });
  renderWithMantine(
    <MemoryRouter>
      <AntiCheat />
    </MemoryRouter>,
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const openReject = async (rider: string) => {
  const row = (await screen.findByText(rider)).closest('tr')!;
  fireEvent.click(within(row).getByRole('button', { name: /Reject|Odrzuć/ }));
  return screen.findByRole('dialog');
};
const confirm = (dialog: HTMLElement) =>
  within(dialog).getByRole<HTMLButtonElement>('button', { name: /^(Reject|Odrzuć)$/ });

it('sends the chosen reason and notes, and nothing before a reason is chosen', async () => {
  const dialog = await openReject('rider7');
  expect(confirm(dialog).disabled).toBe(true);
  expect(api.post).not.toHaveBeenCalled();

  fireEvent.click(within(dialog).getByRole('combobox'));
  fireEvent.click((await screen.findAllByRole('option', { hidden: true }))[0]!);
  fireEvent.change(within(dialog).getByRole('textbox', { name: /Notes|Notatk|Uwagi/i }), {
    target: { value: 'skok pozycji' },
  });
  fireEvent.click(confirm(dialog));

  await waitFor(() => expect(api.post).toHaveBeenCalledWith(
    '/activities/admin/reject/7/',
    { reason: 'GPS_SPOOF', notes: 'skok pozycji' },
  ));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

  // The next ride must not inherit the previous reason.
  expect(confirm(await openReject('rider8')).disabled).toBe(true);
});
