import * as React from 'react';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fixRequest } from 'api/fixTickets';
import FixBountyPage from 'ui/fixTickets/FixBountyPage';

jest.mock('api/fixTickets', () => ({ fixRequest: jest.fn() }));
const request = fixRequest as jest.Mock;

describe('bounty details opened from the tour', () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    request.mockReset();
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  async function render(ticketId?: string) {
    request.mockResolvedValueOnce({ id: 'a', title: 'Inspect', ticketId,
      affectedToolNames: ['Planer'], prerequisiteToolNames: ['Orientation'], capabilities: { canClaim: true } });
    await act(async () => root.render(<MemoryRouter initialEntries={['/volunteer/tasks/a']}>
      <Routes><Route path="/volunteer/tasks/:id" element={<FixBountyPage />} /></Routes>
    </MemoryRouter>));
  }

  it('shows distinct requirements and follows a child claim through completion', async () => {
    await render();
    expect(host.textContent).toContain('Affected tools: Planer');
    expect(host.textContent).toContain('Required checkouts: Orientation');
    expect(host.textContent).not.toContain('ticket assignee');
    request.mockResolvedValueOnce({ id: 'child' }).mockResolvedValueOnce({
      id: 'child', status: 'claimed', capabilities: { canSubmitCompletion: true },
    });
    await act(async () => host.querySelector('button')!.click());
    expect(request).toHaveBeenLastCalledWith('/api/volunteer/tasks/child/detail');
    expect(host.textContent).toContain('Task claimed');
    request.mockResolvedValueOnce({ id: 'child' }).mockResolvedValueOnce({ id: 'child', status: 'pending' });
    await act(async () => host.querySelector('button')!.click());
    expect(request).toHaveBeenCalledWith('/api/volunteer/tasks/child/complete', {});
    expect(host.textContent).toContain('Completion submitted');
  });

  it('keeps the ticket assignment message on a linked repair', async () => {
    await render('ticket');
    expect(host.textContent).toContain('ticket assignee');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/fix-tickets/ticket');
  });
});
