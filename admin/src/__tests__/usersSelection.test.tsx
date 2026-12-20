// @vitest-environment jsdom
import { Profiler } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { useAuth } from '../core/auth/useAuth';
import { Users } from '../modules/users/Users';
import { renderWithMantine } from '../test-utils/renderWithMantine';

vi.mock('../api/client', () => ({
  AdminApi: {
    getUsers: async () => ({
      results: [2, 3].map((id) => ({ id, username: `rider${id}`, role: 'ATHLETE', is_active: true })),
      next_cursor: null,
      has_more: false,
    }),
    getAuditLogs: async () => [],
    getTenants: async () => [],
  },
}));

const idle = () => act(() => new Promise((resolve) => setTimeout(resolve, 300)));
const before = useAuth.getState();
let renders = 0;
const countRender = () => {
  renders += 1;
  // Ends an endless loop, which would otherwise hang the whole run.
  if (renders > 200) throw new Error('Users renders without end');
};

beforeEach(async () => {
  renders = 0;
  useAuth.setState({ user: { id: 1, username: 'boss', role: 'GLOBAL_OWNER' } as unknown as typeof before.user });
  renderWithMantine(
    <QueryClientProvider client={new QueryClient()}>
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
  useAuth.setState({ user: before.user });
});

const row = (id: number) => screen.getByRole<HTMLInputElement>('checkbox', { name: new RegExp(`U-${id}$`) });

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
