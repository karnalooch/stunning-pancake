// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { useAuth } from '../core/auth/useAuth';
import { Users } from '../modules/users/Users';
import { renderWithMantine } from '../test-utils/renderWithMantine';

const show = vi.hoisted(() => vi.fn());
vi.mock('@mantine/notifications', () => ({ notifications: { show } }));

const api = vi.hoisted(() => {
  const refuse = () =>
    Promise.reject({ response: { data: { details: { email: ['Taken.'], password: ['Too short.'] } } } });
  return {
    refuse,
    createUser: vi.fn(refuse),
    updateUser: vi.fn(refuse),
    sendInvitation: vi.fn(refuse),
    bulkChangeRole: vi.fn(refuse),
    deleteUser: vi.fn(refuse),
  };
});
vi.mock('../api/client', () => ({
  AdminApi: {
    ...api,
    getUsers: async () => ({
      results: [
        { id: 2, username: 'rider2', role: 'ATHLETE', is_active: true },
        { id: 1, username: 'boss', role: 'GLOBAL_OWNER', is_active: true },
      ],
      next_cursor: null,
      has_more: false,
    }),
    getUserDetail: async (id: number) => (id === 1
      ? { username: 'boss', email: 'boss@example.invalid', role: 'GLOBAL_OWNER', is_active: true }
      : { username: 'rider2', email: 'old@example.invalid', role: 'ATHLETE', is_active: true }),
    getAuditLogs: async () => [],
    getTenants: async () => [],
  },
}));

const REASONS = 'email: Taken.\npassword: Too short.';
const before = useAuth.getState();

beforeEach(async () => {
  // jsdom has none and the window of an edited user scrolls.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  useAuth.setState({ user: { id: 1, username: 'boss', role: 'GLOBAL_OWNER' } as unknown as typeof before.user });
  renderWithMantine(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Users />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('rider2');
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  useAuth.setState({ user: before.user });
});

const press = (name: string, root = screen) => fireEvent.click(root.getByRole('button', { name }));
const fill = (root: ReturnType<typeof within>, label: RegExp, value: string) =>
  fireEvent.change(root.getByLabelText(label), { target: { value } });
const icon = (name: string) => fireEvent.click(document.querySelector(`.lucide-${name}`)!.closest('button')!);
const dialog = async () => within(await screen.findByRole('dialog'));

/** The reasons are in the window, right before its button, and nowhere else. */
async function refusedInside(root: ReturnType<typeof within>, button: string) {
  const alert = await root.findByRole('alert');
  expect(alert.textContent).toContain(REASONS);
  await waitFor(() => expect(document.activeElement).toBe(alert));
  expect(alert.compareDocumentPosition(root.getByRole('button', { name: button })))
    .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(show).not.toHaveBeenCalled();
}

/** The reasons are in a notification that does not go away by itself. */
async function notified() {
  await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
  const { title, message, autoClose, closeButtonProps } = show.mock.calls[0][0];
  expect([title, autoClose, closeButtonProps['aria-label']]).toEqual(['Error', false, 'Close']);
  renderWithMantine(message);
  expect(screen.getByRole('group', { name: 'Error' }).textContent).toBe(REASONS);
}

describe('a refusal of the server is shown in the window of the form', () => {
  it('new user, with what was typed', async () => {
    press('Create User');
    const form = await dialog();
    press('Create User', form as unknown as typeof screen);
    expect((await form.findByRole('alert')).textContent).toContain('Missing fields');
    fill(form, /Username/, 'jan');
    fill(form, /Email/, 'jan@example.invalid');
    fill(form, /^Password/, 'x');
    press('Create User', form as unknown as typeof screen);
    await waitFor(() => expect(api.createUser).toHaveBeenCalled());
    await refusedInside(form, 'Create User');
    expect(form.getByLabelText<HTMLInputElement>(/Username/).value).toBe('jan');
    expect(form.getByLabelText<HTMLInputElement>(/Email/).value).toBe('jan@example.invalid');
    expect(form.getByLabelText<HTMLInputElement>(/^Password/).value).toBe('x');
  });

  it('edited user', async () => {
    icon('eye');
    const form = await dialog();
    await form.findByDisplayValue('old@example.invalid');
    fireEvent.change(form.getByDisplayValue('old@example.invalid'), { target: { value: 'new@example.invalid' } });
    const save = form.getAllByRole('button').find((b) => /save/i.test(b.textContent ?? ''))!.textContent!;
    press(save, form as unknown as typeof screen);
    await refusedInside(form, save);
    expect(form.getByDisplayValue('new@example.invalid')).toBeTruthy();
  });

  it('invitation', async () => {
    press('Invite Staff');
    const form = await dialog();
    fill(form, /Email/, 'jan@example.invalid');
    const send = form.getAllByRole('button').at(-1)!.textContent!;
    press(send, form as unknown as typeof screen);
    await refusedInside(form, send);
    expect(form.getByLabelText<HTMLInputElement>(/Email/).value).toBe('jan@example.invalid');
  });

  it('role of the selected users', async () => {
    fireEvent.click(screen.getByRole('checkbox', { name: /U-2$/ }));
    icon('shield');
    const form = await dialog();
    const start = form.getAllByRole('button').at(-1)!.textContent!;
    press(start, form as unknown as typeof screen);
    await refusedInside(form, start);
  });

  it('deleted user', async () => {
    icon('trash-2');
    const form = await dialog();
    const remove = form.getAllByRole('button').at(-1)!.textContent!;
    press(remove, form as unknown as typeof screen);
    await refusedInside(form, remove);
  });
});

describe('the password of the signed-in person', () => {
  const open = async (index: number, email: string) => {
    fireEvent.click(document.querySelectorAll('.lucide-eye')[index].closest('button')!);
    const form = await dialog();
    await form.findByDisplayValue(email);
    return form;
  };
  const save = (form: ReturnType<typeof within>) =>
    press('Save All Profile Changes', form as unknown as typeof screen);
  const old = (form: ReturnType<typeof within>) => form.getByLabelText<HTMLInputElement>(/^Current password/);

  it('changes only together with the present one', async () => {
    const form = await open(1, 'boss@example.invalid');
    expect(form.queryByLabelText(/^Current password/)).toBeNull();
    fill(form, /^Force Reset Password/, 'new-password');
    expect(old(form)).toBeTruthy();
    api.updateUser.mockImplementationOnce(() =>
      Promise.reject({ response: { data: { details: { old_password: ['This is not your current password.'] } } } }));
    fill(form, /^Current password/, 'wrong');
    save(form);
    expect(await form.findByText('This is not your current password.')).toBeTruthy();
    expect(old(form).getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(old(form));
    expect(form.queryByRole('alert')).toBeNull();
    expect(api.updateUser).toHaveBeenLastCalledWith(
      1, expect.objectContaining({ password: 'new-password', old_password: 'wrong' }));
  });

  it('is needed for a new e-mail address, and not for the same one', async () => {
    const form = await open(1, 'boss@example.invalid');
    const email = form.getByDisplayValue('boss@example.invalid');
    fireEvent.change(email, { target: { value: 'new@example.invalid' } });
    fill(form, /^Current password/, 'present');
    save(form);
    await waitFor(() => expect(api.updateUser).toHaveBeenCalledWith(
      1, expect.objectContaining({ email: 'new@example.invalid', old_password: 'present' })));
    fireEvent.change(email, { target: { value: 'boss@example.invalid' } });
    expect(form.queryByLabelText(/^Current password/)).toBeNull();
  });

  it('is not asked for when the password stays', async () => {
    const own = await open(1, 'boss@example.invalid');
    save(own);
    await waitFor(() => expect(api.updateUser).toHaveBeenCalledTimes(1));
    expect(Object.keys((api.updateUser.mock.calls as unknown[][])[0][1] as object)).not.toContain('old_password');
  });

  it('is not asked for when the password of another account is set', async () => {
    const form = await open(0, 'old@example.invalid');
    fill(form, /^Force Reset Password/, 'new-password');
    fireEvent.change(form.getByDisplayValue('old@example.invalid'), { target: { value: 'new@example.invalid' } });
    expect(form.queryByLabelText(/^Current password/)).toBeNull();
    save(form);
    await waitFor(() => expect(api.updateUser).toHaveBeenCalledTimes(1));
    const sent = (api.updateUser.mock.calls as unknown[][])[0][1] as Record<string, unknown>;
    expect([sent.password, 'old_password' in sent]).toEqual(['new-password', false]);
  });
});

it('a refusal does not stay for the next time the window is opened', async () => {
  icon('trash-2');
  const form = await dialog();
  fireEvent.click(form.getAllByRole('button').at(-1)!);
  await form.findByRole('alert');
  fireEvent.click(form.getAllByRole('button').at(-2)!);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  icon('trash-2');
  expect((await dialog()).queryByRole('alert')).toBeNull();
});

it('an answer after the window was closed comes as a notification', async () => {
  let refuse = () => {};
  api.deleteUser.mockImplementationOnce(
    () => new Promise((_resolve, reject) => { refuse = () => void api.refuse().catch(reject); }),
  );
  icon('trash-2');
  const form = await dialog();
  const [cancel, remove] = form.getAllByRole('button').slice(-2);
  fireEvent.click(remove);
  fireEvent.click(cancel);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  refuse();
  await notified();
});

it('a late answer is not shown in the window opened again', async () => {
  let refuse = () => {};
  api.createUser.mockImplementationOnce(
    () => new Promise((_resolve, reject) => { refuse = () => void api.refuse().catch(reject); }),
  );
  press('Create User');
  const form = await dialog();
  fill(form, /Username/, 'jan');
  fill(form, /Email/, 'jan@example.invalid');
  fill(form, /^Password/, 'x');
  press('Create User', form as unknown as typeof screen);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  press('Create User');
  await dialog();
  refuse();
  await notified();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('a late success does not close the window opened again nor clear what is typed there', async () => {
  let succeed = () => {};
  api.createUser.mockImplementationOnce(
    () => new Promise((resolve) => { succeed = () => resolve({}); }),
  );
  press('Create User');
  const form = await dialog();
  fill(form, /Username/, 'jan');
  fill(form, /Email/, 'jan@example.invalid');
  fill(form, /^Password/, 'x');
  press('Create User', form as unknown as typeof screen);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  press('Create User');
  const again = await dialog();
  fill(again, /Username/, 'ola');
  succeed();
  await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({ color: 'green' })));
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(again.getByLabelText<HTMLInputElement>(/Username/).value).toBe('ola');
});

it('a success after the window was closed leaves nothing typed for the next opening', async () => {
  let succeed = () => {};
  api.createUser.mockImplementationOnce(
    () => new Promise((resolve) => { succeed = () => resolve({}); }),
  );
  press('Create User');
  const form = await dialog();
  fill(form, /Username/, 'jan');
  fill(form, /Email/, 'jan@example.invalid');
  fill(form, /^Password/, 'secret');
  press('Create User', form as unknown as typeof screen);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  succeed();
  await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({ color: 'green' })));
  press('Create User');
  const again = await dialog();
  for (const label of [/Username/, /Email/, /^Password/]) {
    expect(again.getByLabelText<HTMLInputElement>(label).value).toBe('');
  }
});

describe('the sign-in data of an invitation that come late', () => {
  let succeed = () => {};
  const sendAndClose = async () => {
    api.sendInvitation.mockImplementationOnce((() => new Promise((resolve) => {
      succeed = () => resolve({ username: 'jan-invited', temporary_password: 'for-jan' });
    })) as unknown as typeof api.refuse);
    press('Invite Staff');
    const form = await dialog();
    fill(form, /Email/, 'jan@example.invalid');
    press(form.getAllByRole('button').at(-1)!.textContent!, form as unknown as typeof screen);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };
  const sent = () => waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({
    message: expect.stringContaining('jan@example.invalid'),
  })));

  it('are not shown in the window opened again for another address', async () => {
    await sendAndClose();
    press('Invite Staff');
    const again = await dialog();
    fill(again, /Email/, 'ola@example.invalid');
    succeed();
    await sent();
    expect(screen.queryByText('for-jan')).toBeNull();
    expect(again.getByLabelText<HTMLInputElement>(/Email/).value).toBe('ola@example.invalid');
  });

  it('wait in the closed window together with their address', async () => {
    await sendAndClose();
    succeed();
    await sent();
    press('Invite Staff');
    const again = await dialog();
    expect(again.getByText('for-jan')).toBeTruthy();
    expect(again.getByLabelText<HTMLInputElement>(/Email/).value).toBe('jan@example.invalid');
  });
});

it('the windows and the buttons with an icon have names', async () => {
  for (const name of ['Edit Profile / Telemetry rider2', 'Delete User rider2', 'Lock Account rider2']) {
    expect(screen.getByRole('button', { name })).toBeTruthy();
  }
  press('Create User');
  expect((await dialog()).getByRole('button', { name: 'Close' })).toBeTruthy();
});

it('a refusal outside a window stays until it is closed', async () => {
  icon('lock');
  await notified();
});
