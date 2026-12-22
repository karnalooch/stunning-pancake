// @vitest-environment jsdom
import { Profiler } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { useAuth } from '../core/auth/useAuth';
import { Users } from '../modules/users/Users';
import { renderWithMantine } from '../test-utils/renderWithMantine';

const api = vi.hoisted(() => ({
  getUsers: vi.fn(),
  deleteUser: vi.fn(async () => ({})),
  bulkSetStatus: vi.fn(async () => ({ job_id: '', status: 'queued' })),
  bulkChangeRole: vi.fn(),
  getBulkJobStatus: vi.fn(),
}));
vi.mock('../api/client', () => ({
  AdminApi: { ...api, getAuditLogs: async () => [], getTenants: async () => [] },
}));

const page = (...ids: number[]) => ({
  results: ids.map((id) => ({ id, username: `rider${id}`, role: 'ATHLETE', is_active: true })),
  next_cursor: 'next',
  has_more: true,
});
const idle = () => act(() => new Promise((resolve) => setTimeout(resolve, 300)));
const before = useAuth.getState();
let client: QueryClient;
let renders = 0;
const countRender = () => {
  renders += 1;
  // Ends an endless loop, which would otherwise hang the whole run.
  if (renders > 200) throw new Error('Users renders without end');
};

beforeEach(async () => {
  renders = 0;
  // jsdom has none and the lists of options scroll.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView ??= () => {};
  api.getUsers.mockReset().mockResolvedValue(page(2, 3));
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  useAuth.setState({ user: { id: 1, username: 'boss', role: 'GLOBAL_OWNER' } as unknown as typeof before.user });
  renderWithMantine(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Profiler id="users" onRender={countRender}>
          <Users />
        </Profiler>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('rider2');
  await idle();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  useAuth.setState({ user: before.user });
});

const row = (id: number) => screen.getByRole<HTMLInputElement>('checkbox', { name: new RegExp(`U-${id}$`) });
const bulk = (name: string) => screen.queryByRole('button', { name });
const nothingToActOn = () => {
  for (const name of ['Lock', 'Unlock', 'Change Role']) expect(bulk(name), name).toBeNull();
};
const refresh = () => act(() => client.invalidateQueries({ queryKey: ['users', 'list'] }));

it('keeps the selected rows', async () => {
  fireEvent.click(row(2));
  await idle();
  expect([row(2).checked, row(3).checked]).toEqual([true, false]);
  fireEvent.click(row(3));
  await idle();
  expect([row(2).checked, row(3).checked]).toEqual([true, true]);
});

it('does not render when nothing happens', async () => {
  const settled = renders;
  await idle();
  expect(renders).toBe(settled);
});

describe('another list', () => {
  const choose = (label: string, option: string) => {
    fireEvent.click(screen.getByPlaceholderText(label));
    fireEvent.click(screen.getByRole('option', { name: option, hidden: true }));
  };
  const changes: [string, () => void][] = [
    ['page', () => fireEvent.click(screen.getByRole('button', { name: 'Next' }))],
    ['filter', () => choose('Role Filter', 'Athlete')],
    ['order', () => choose('Sort', 'Username A-Z')],
    ['search', () => fireEvent.change(screen.getByPlaceholderText(/search/i), { target: { value: 'x' } })],
  ];

  it.each(changes)('%s: nothing is selected before the answer, after it and after a failure', async (_name, change) => {
    let fail = (_reason: Error) => {};
    api.getUsers.mockImplementation(() => new Promise((_resolve, reject) => { fail = reject; }));
    const calls = api.getUsers.mock.calls.length;
    fireEvent.click(row(2));
    expect(bulk('Lock')).toBeTruthy();
    change();
    nothingToActOn();
    await waitFor(() => expect(api.getUsers.mock.calls.length).toBeGreaterThan(calls));
    await idle();
    nothingToActOn();

    api.getUsers.mockRejectedValue(new Error('off'));
    await act(async () => fail(new Error('off')));
    expect(await screen.findByText('The list could not be loaded.')).toBeTruthy();
    expect(screen.queryByText('rider2')).toBeNull();
    nothingToActOn();

    api.getUsers.mockResolvedValue(page(2, 3));
    await refresh();
    expect((await screen.findAllByText(/^rider\d$/)).length).toBe(2);
    expect([row(2).checked, row(3).checked]).toEqual([false, false]);
  });

  it('closes the window that changes the role of the selected', async () => {
    fireEvent.click(row(2));
    fireEvent.click(bulk('Change Role')!);
    await screen.findByRole('dialog');
    changes[3][1]();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.bulkChangeRole).not.toHaveBeenCalled();
  });
});

it('a deleted user is not selected, also when the list cannot be refreshed', async () => {
  fireEvent.click(row(2));
  fireEvent.click(row(3));
  api.getUsers.mockRejectedValue(new Error('off'));
  fireEvent.click(document.querySelector('.lucide-trash-2')!.closest('button')!);
  fireEvent.click(within(await screen.findByRole('dialog')).getAllByRole('button').at(-1)!);
  await waitFor(() => expect(api.deleteUser).toHaveBeenCalledWith(2));
  await waitFor(() => expect(screen.queryByText('rider2')).toBeNull());
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(row(3).checked).toBe(true);
  fireEvent.click(bulk('Lock')!);
  expect(api.bulkSetStatus).toHaveBeenCalledWith({ user_ids: [3], is_active: false });
});

it('a refreshed list keeps only the selected users that are still on it', async () => {
  fireEvent.click(row(2));
  fireEvent.click(row(3));
  let answer = (_page: ReturnType<typeof page>) => {};
  api.getUsers.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  act(() => void client.invalidateQueries({ queryKey: ['users', 'list'] }));
  await waitFor(() => expect(screen.queryByText('rider2')).toBeNull());
  nothingToActOn();

  await act(async () => answer(page(3, 4)));
  await screen.findByText('rider4');
  expect([row(3).checked, row(4).checked]).toEqual([true, false]);
  fireEvent.click(bulk('Unlock')!);
  expect(api.bulkSetStatus).toHaveBeenCalledWith({ user_ids: [3], is_active: true });

  api.getUsers.mockResolvedValue(page(2, 3));
  await refresh();
  await screen.findByText('rider2');
  expect([row(2).checked, row(3).checked]).toEqual([false, true]);
});

describe('the progress of a bulk action', () => {
  const bar = () => screen.queryByRole('progressbar', { name: 'Bulk action' });
  const start = async () => {
    api.bulkSetStatus.mockResolvedValueOnce({ job_id: 'j1', status: 'queued' });
    api.getBulkJobStatus.mockResolvedValue({ status: 'running', progress_pct: 50, processed: 1, total: 2 });
    fireEvent.click(row(2));
    fireEvent.click(row(3));
    fireEvent.click(bulk('Lock')!);
    await waitFor(() => expect(bar()).toBeTruthy());
    expect(screen.getByText('Lock or unlock: Queued', { selector: 'p' })).toBeTruthy();
  };

  it('stays on another page and after a refresh, until the end', async () => {
    await start();
    api.getUsers.mockResolvedValue(page(5, 6));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('rider5');
    nothingToActOn();
    expect(bar()).toBeTruthy();
    expect(await screen.findByText('Lock or unlock: 50%, 1 of 2', { selector: 'p' }, { timeout: 3000 })).toBeTruthy();
    await refresh();
    expect(bar()).toBeTruthy();
    api.getBulkJobStatus.mockResolvedValue({ status: 'complete' });
    await waitFor(() => expect(bar()).toBeNull(), { timeout: 3000 });
  });

  it('stays while the server writes the state of each part of a large job', async () => {
    await start();
    api.getBulkJobStatus.mockResolvedValue({
      status: 'running:set_status', action: 'set_status', progress_pct: 37.5, processed: 750, total: 2000,
    });
    expect(await screen.findByText(`Lock or unlock: 37%, 750 of ${(2000).toLocaleString()}`, { selector: 'p' }, { timeout: 5000 })).toBeTruthy();
    expect(bar()).toBeTruthy();
    // A screen reader hears it in steps of a tenth.
    expect(screen.getByRole('status').textContent).toBe(`Lock or unlock: 30%, 750 of ${(2000).toLocaleString()}`);
    // Not a word of it changes before the next tenth.
    const next = (progress_pct: number, processed: number) => api.getBulkJobStatus.mockResolvedValue({
      status: 'running:set_status', action: 'set_status', progress_pct, processed, total: 2000,
    });
    next(39, 780);
    await screen.findByText(/39%, 780 of/, { selector: 'p' }, { timeout: 5000 });
    expect(screen.getByRole('status').textContent).toBe(`Lock or unlock: 30%, 750 of ${(2000).toLocaleString()}`);
    next(42, 840);
    await screen.findByText(/42%, 840 of/, { selector: 'p' }, { timeout: 5000 });
    expect(screen.getByRole('status').textContent).toBe(`Lock or unlock: 40%, 840 of ${(2000).toLocaleString()}`);
  }, 20000);

  it('one lost answer does not end it, three in a row do', async () => {
    await start();
    api.getBulkJobStatus.mockRejectedValueOnce(new Error('off'));
    api.getBulkJobStatus.mockResolvedValueOnce({ status: 'running', progress_pct: 75, processed: 3, total: 4 });
    expect(await screen.findByText(/75%, 3 of 4/, { selector: 'p' }, { timeout: 5000 })).toBeTruthy();
    api.getBulkJobStatus.mockRejectedValue(new Error('off'));
    await waitFor(() => expect(bar()).toBeNull(), { timeout: 6000 });
  }, 15000);

  it('at its end only its own accounts stop being selected and an open window stays', async () => {
    await start();
    api.getUsers.mockResolvedValue(page(5, 6));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('rider5');
    fireEvent.click(row(5));
    fireEvent.click(bulk('Change Role')!);
    await screen.findByRole('dialog');
    api.getBulkJobStatus.mockResolvedValue({ status: 'complete' });
    await waitFor(() => expect(bar()).toBeNull(), { timeout: 3000 });
    expect(row(5).checked).toBe(true);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
