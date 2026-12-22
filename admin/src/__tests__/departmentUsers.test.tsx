// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuth } from '../core/auth/useAuth';
import { DepartmentUsers } from '../modules/departments/DepartmentUsers';
import { Departments } from '../modules/departments/Departments';
import { renderWithMantine } from '../test-utils/renderWithMantine';

const show = vi.hoisted(() => vi.fn());
vi.mock('@mantine/notifications', () => ({ notifications: { show } }));

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), getUsers: vi.fn() }));
vi.mock('../api/client', () => ({
  apiClient: { get: api.get, post: api.post, delete: vi.fn() },
  AdminApi: { getUsers: api.getUsers },
}));

const person = (id: number, username: string) =>
  ({ id, username, email: `${username}@example.invalid`, role: 'ATHLETE' });
const [ola, jan, ewa] = [person(2, 'ola'), person(3, 'jan'), person(4, 'ewa')];
const before = useAuth.getState();
let members = [ola];

function open(role = 'TENANT_ADMIN', path = '/owner/departments/7/users') {
  useAuth.setState({ user: { id: 1, username: 'boss', role } as unknown as typeof before.user, permissions: [] });
  renderWithMantine(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/owner">
          <Route path="departments" element={<Departments />} />
          <Route path="departments/:id/users" element={<DepartmentUsers />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  members = [ola];
  api.get.mockImplementation(async (url: string) => {
    if (url === '/users/departments/7/') return { data: { id: 7, name: 'Class 1a', tenant: 'tenant-a' } };
    if (url === '/users/departments/7/users/') return { data: members };
    if (url === '/users/departments/') {
      return { data: [{ id: 7, name: 'Class 1a', department_type: 'class', member_count: 1 }] };
    }
    return { data: [] };
  });
  api.getUsers.mockImplementation(async ({ search }: { search?: string }) => ({
    results: [ola, jan, ewa].filter((p) => !search || p.username.includes(search)),
    next_cursor: null,
    has_more: false,
  }));
  api.post.mockImplementation(async (url: string, { user_id }: { user_id: number }) => {
    const all = [ola, jan, ewa];
    members = url.endsWith('/assign/')
      ? [...members, all.find((p) => p.id === user_id)!]
      : members.filter((p) => p.id !== user_id);
    return { data: {} };
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  useAuth.setState(before);
});

const openWindow = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Add a person' }));
  return within(await screen.findByRole('dialog'));
};
const field = (form: ReturnType<typeof within>) => form.getByRole<HTMLInputElement>('combobox', { name: 'Person' });
const names = () => screen.queryAllByRole('option', { hidden: true }).map((o) => o.textContent);

async function choose(form: ReturnType<typeof within>, name: string) {
  fireEvent.click(field(form));
  fireEvent.change(field(form), { target: { value: name } });
  await waitFor(() => expect(api.getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ search: name })));
  await waitFor(() => expect(names()).toEqual([`${name} (${name}@example.invalid)`]));
  fireEvent.click(screen.getByRole('option', { hidden: true }));
}
const add = (form: ReturnType<typeof within>) => fireEvent.click(form.getByRole('button', { name: 'Add a person' }));

describe('people of a department', () => {
  it('open from the list of departments', async () => {
    open('TENANT_ADMIN', '/owner/departments');
    fireEvent.click(await screen.findByRole('link', { name: 'People in Class 1a: 1' }));
    expect(await screen.findByRole('heading', { name: 'Class 1a: people' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Back to departments' }));
    expect(await screen.findByRole('link', { name: 'People in Class 1a: 1' })).toBeTruthy();
  });

  it('a person is found in the organization of the department and added', async () => {
    open();
    const form = await openWindow();
    await waitFor(() => expect(api.getUsers).toHaveBeenCalledWith(expect.objectContaining({ tenant_id: 'tenant-a' })));
    fireEvent.click(field(form));
    // Who already belongs is not offered.
    await waitFor(() => expect(names()).toEqual(['jan (jan@example.invalid)', 'ewa (ewa@example.invalid)']));
    await choose(form, 'jan');
    expect(field(form).value).toBe('jan (jan@example.invalid)');
    add(form);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.post).toHaveBeenCalledWith('/users/departments/7/assign/', { user_id: 3 });
    expect(await screen.findByRole('cell', { name: 'jan' })).toBeTruthy();
  });

  it('a refusal is in the window and the choice stays', async () => {
    open();
    const form = await openWindow();
    await choose(form, 'jan');
    api.post.mockRejectedValueOnce({ response: { data: { error: 'user not found in department tenant' } } });
    add(form);
    expect((await form.findByRole('alert')).textContent).toContain('user not found in department tenant');
    expect(field(form).value).toBe('jan (jan@example.invalid)');
    expect(show).not.toHaveBeenCalled();
  });

  it('a late success does not close the window opened again', async () => {
    open();
    const form = await openWindow();
    await choose(form, 'jan');
    let succeed = () => {};
    api.post.mockImplementationOnce(() => new Promise((resolve) => { succeed = () => resolve({ data: {} }); }));
    add(form);
    fireEvent.click(form.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openWindow();
    succeed();
    await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({ color: 'green' })));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('are only shown to a moderator', async () => {
    open('TENANT_MODERATOR');
    expect(await screen.findByRole('cell', { name: 'ola' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a person' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove ola' })).toBeNull();
  });

  it('a failed read is told and can be repeated', async () => {
    api.get.mockRejectedValueOnce({ response: { status: 404, data: { detail: 'Not found.' } } });
    open();
    expect((await screen.findByRole('alert')).textContent).toContain('Failed to load the department.');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByRole('cell', { name: 'ola' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
