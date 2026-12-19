import * as React from 'react';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
jest.mock('ui/hooks/useReadTransaction', () => ({ __esModule: true, default: (_api, _args, _delay, key) => ({
  data: key === 'volunteer-managed-shops' ? [{ id: 'wood', name: 'Wood' }, { id: 'art', name: 'Art' }] : [
    { id: 'a', name: 'Saw', shopId: 'wood' },
    { id: 'b', name: 'Press', shopId: 'wood', outOfService: true },
    { id: 'c', name: 'Secret', shopId: 'wood', disabled: true },
    { id: 'd', name: 'Kiln', shopId: 'art' },
  ], refresh: jest.fn(),
}) }));
jest.mock('ui/common/MemberSearchInput', () => () => null);
jest.mock('api/clientConfig', () => ({ loadClientConfig: jest.fn() }));
import { loadClientConfig } from 'api/clientConfig';
import { CreateTaskModal, EditTaskModal, CreateEventModal } from 'ui/volunteer/AdminVolunteerPage';

describe('volunteer task weekdays and credit guidance', () => {
  let root: Root;
  let host: HTMLDivElement;
  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    (loadClientConfig as jest.Mock).mockReset().mockResolvedValue({ volunteer_task_max_credit: 3.5 });
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  const renderCreate = async (save = jest.fn()) => {
    await act(async () => root.render(<CreateTaskModal isOpen onClose={jest.fn()} onSave={save} loading={false} error='' />));
    return save;
  };
  const select = (name: string) => Array.from(document.querySelectorAll('[role="combobox"]')).find(node =>
    node.getAttribute('aria-labelledby')?.split(' ').some(id => document.getElementById(id)?.textContent === name));
  const choose = async (name: string, value: string) => {
    await act(async () => select(name)!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })));
    const option = Array.from(document.querySelectorAll('[role="option"]')).find(node => node.textContent === value) as HTMLElement;
    await act(async () => option.click());
  };
  const setField = async (label: string, value: string) => {
    const node = Array.from(document.querySelectorAll('label')).find(item => item.textContent?.replace(/\s*\*$/, '') === label)!;
    const field = document.getElementById(node.htmlFor) as HTMLInputElement;
    const prototype = field.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    await act(async () => {
      Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return field;
  };

  it('selects multiple affected tools independently and filters hidden and other-shop tools', async () => {
    const save = await renderCreate();
    const label = 'Tool affected (optional)';
    expect(select(label)?.getAttribute('aria-disabled')).toBe('true');
    expect(document.querySelector('[aria-label="About affected tools and prerequisites"]')).toBeTruthy();
    await setField('Title', 'Check tools');
    await setField('Description', 'Check the floor');
    await choose('Shop (optional)', 'Wood');
    await choose(label, 'Saw');
    expect(Array.from(document.querySelectorAll('[role="option"]')).map(node => node.textContent))
      .toEqual(['Saw', 'Press - Out of service']);
    await act(async () => (document.querySelectorAll('[role="option"]')[1] as HTMLElement).click());
    await act(async () => document.querySelector('[role="listbox"]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(select('Prerequisite tool checkouts (optional)')?.textContent).not.toContain('Saw');
    await act(async () => document.getElementById('create-volunteer-task-submit')!.click());
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ affectedToolIds: ['a', 'b'], prerequisiteToolIds: [] }));
  });

  it('restores overlapping fields for editing and clears both on a shop change', async () => {
    const task = { id: 'edit', title: 'Task', description: 'Inspect', status: 'available', creditValue: 1,
      shopId: 'wood', prerequisiteToolIds: ['a'], affectedToolIds: ['a', 'b'] } as any;
    const save = jest.fn();
    await act(async () => root.render(<EditTaskModal task={task} canEditCredits onSave={save}
      onClose={jest.fn()} loading={false} error="" />));
    expect(select('Tool affected (optional)')?.textContent).toContain('Saw, Press');
    expect(select('Prerequisite tool checkouts (optional)')?.textContent).toContain('Saw');
    await choose('Shop (optional)', 'Art');
    await act(async () => document.getElementById('edit-volunteer-task-submit')!.click());
    expect(save).toHaveBeenCalledWith('edit', expect.objectContaining({
      shopId: 'art', affectedToolIds: [], prerequisiteToolIds: [],
    }));
  });

  it('offers Any day plus Monday through Sunday only for multi-use task types and clears Standard selections', async () => {
    const save = await renderCreate();
    expect(select('Day of week')).toBeUndefined();
    for (const type of ['Reusable (any member once)', 'Repeatable (any member, unlimited)', 'Recurring (repeatable with cooldown)']) {
      await choose('Task Type', type);
      expect(select('Day of week')?.textContent).toContain('Any day');
    }
    await act(async () => select('Day of week')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })));
    expect(Array.from(document.querySelectorAll('[role="option"]')).map(node => node.textContent)).toEqual([
      'Any day', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Sunday or Monday',
    ]);
    await act(async () => (Array.from(document.querySelectorAll('[role="option"]')).find(node => node.textContent === 'Sunday or Monday') as HTMLElement).click());
    await setField('Title', 'Clean');
    await setField('Description', 'Clean benches');
    await act(async () => (document.getElementById('create-volunteer-task-submit') as HTMLButtonElement).click());
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ dayOfWeek: '7', taskType: 'recurring' }));
    await choose('Task Type', 'Repeatable (any member, unlimited)');
    expect(select('Day of week')?.textContent).toContain('Any day');
    await choose('Task Type', 'Standard (one-time)');
    expect(select('Day of week')).toBeUndefined();
    await choose('Task Type', 'Reusable (any member once)');
    expect(select('Day of week')?.textContent).toContain('Any day');
  });

  it.each(['reusable', 'repeatable', 'recurring'])('loads Sunday and saves Any day for a %s parent', async status => {
    const save = jest.fn();
    const task = { id: 'parent', title: 'Clean', description: 'Clean benches', status, days: 7, dayOfWeek: 0,
      creditValue: 1, prerequisiteToolIds: [] } as any;
    await act(async () => root.render(<EditTaskModal task={task} canEditCredits onClose={jest.fn()} onSave={save} loading={false} error='' />));
    expect(select('Day of week')?.textContent).toContain('Sunday');
    await choose('Day of week', 'Any day');
    await act(async () => (document.getElementById('edit-volunteer-task-submit') as HTMLButtonElement).click());
    expect(save).toHaveBeenCalledWith('parent', expect.objectContaining({ dayOfWeek: null }));
  });

  it('loads and saves Sunday or Monday when editing a recurring task', async () => {
    const save = jest.fn();
    const task = { id: 'parent', title: 'Clean', description: 'Clean benches', status: 'recurring',
      days: 7, dayOfWeek: 7, creditValue: 1, prerequisiteToolIds: [] } as any;
    await act(async () => root.render(<EditTaskModal task={task} canEditCredits onClose={jest.fn()} onSave={save} loading={false} error='' />));
    expect(select('Day of week')?.textContent).toBe('Sunday or Monday');
    await act(async () => (document.getElementById('edit-volunteer-task-submit') as HTMLButtonElement).click());
    expect(save).toHaveBeenCalledWith('parent', expect.objectContaining({ dayOfWeek: 7, days: 7 }));
  });

  it('uses the configured task creation maximum in inline guidance and prevents an excessive submission', async () => {
    const save = await renderCreate();
    await setField('Title', 'Clean');
    await setField('Description', 'Clean benches');
    expect(document.body.textContent).toContain('Maximum 3.5 credits.');
    const credit = await setField('Credit Value', '4');
    expect(credit.getAttribute('max')).toBe('3.5');
    expect(credit.getAttribute('aria-invalid')).toBe('true');
    expect(document.body.textContent).toContain('configured maximum of 3.5 credits');
    expect((document.getElementById('create-volunteer-task-submit') as HTMLButtonElement).disabled).toBe(true);
    await setField('Credit Value', '3.41');
    await act(async () => (document.getElementById('create-volunteer-task-submit') as HTMLButtonElement).click());
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ creditValue: '3.5' }));
  });

  it('reloads an increased maximum when the same mounted dialog opens again', async () => {
    const save = jest.fn();
    await renderCreate(save);
    expect(document.body.textContent).toContain('Maximum 3.5 credits.');
    await act(async () => root.render(<CreateTaskModal isOpen={false} onClose={jest.fn()} onSave={save} loading={false} error='' />));
    (loadClientConfig as jest.Mock).mockResolvedValue({ volunteer_task_max_credit: 8 });
    await renderCreate(save);
    expect(loadClientConfig).toHaveBeenCalledTimes(2);
    expect(loadClientConfig).toHaveBeenNthCalledWith(2, { refresh: true });
    expect(document.body.textContent).toContain('Maximum 8 credits.');
    await setField('Title', 'Clean');
    await setField('Description', 'Clean benches');
    const credit = await setField('Credit Value', '5');
    expect(credit.getAttribute('max')).toBe('8');
    await act(async () => (document.getElementById('create-volunteer-task-submit') as HTMLButtonElement).click());
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ creditValue: '5' }));
  });

  it('allows server validation when the configuration request fails and keeps the actionable error visible', async () => {
    (loadClientConfig as jest.Mock).mockRejectedValue(new Error('Unavailable'));
    await act(async () => root.render(<CreateTaskModal isOpen onClose={jest.fn()} onSave={jest.fn()} loading={false}
      error='Credit value cannot exceed the configured maximum of 2 credits.' />));
    await setField('Title', 'Clean');
    await setField('Description', 'Clean benches');
    await act(async () => (document.getElementById('create-volunteer-task-submit') as HTMLButtonElement).click());
    expect(document.body.textContent).toContain('configured maximum of 2 credits');
    expect(document.body.textContent).toContain('checked when you save');
  });

  it.each([false, true])('keeps event credits uncapped on edit=%s and has no weekday control', async editing => {
    const save = jest.fn();
    const event = editing ? { id: 'event', title: 'Event', creditValue: 1, prerequisiteToolIds: [] } as any : null;
    await act(async () => root.render(<CreateEventModal isOpen event={event} onClose={jest.fn()} onSave={save} loading={false} error='' />));
    expect(select('Day of week')).toBeUndefined();
    await setField('Title', 'Event');
    const credit = await setField('Credit Value', '1000.5');
    expect(credit.getAttribute('max')).toBeNull();
    await act(async () => (document.getElementById(`${editing ? 'edit' : 'create'}-volunteer-event-submit`) as HTMLButtonElement).click());
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ creditValue: 1000.5 }));
  });
});
