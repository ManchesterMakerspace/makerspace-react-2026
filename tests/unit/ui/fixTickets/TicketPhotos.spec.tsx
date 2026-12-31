import * as React from 'react';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FixTicketEvent, loadTicketPhoto } from 'api/fixTickets';
import { photoOnlyPendingOrFailed, TicketAttachments, TicketPhotoPicker, useTicketPhotos } from 'ui/fixTickets/TicketPhotos';

const file = (type = 'image/png') => new File(['test'], 'private.png', { type });
const response = (body: unknown, ok = true) => ({ ok, json: async () => body });
const event: FixTicketEvent = {
  id: 'event', kind: 'created', createdAt: '', changes: {}, actor: 'Reporter',
  photos: [{ id: 'a', status: 'pending' }, { id: 'b', status: 'unavailable' },
    { id: 'c', status: 'failed', failureReason: 'Slack returned missing_scope.' }],
  fileLinks: [
    { label: 'Manual', url: 'https://workspace.slack.com/files/U1/F1/manual.pdf' },
    { label: 'Wrong host', url: 'https://workspace.slack.com.evil.test/files/U1/F1' },
    { label: 'Download', url: 'https://files.slack.com/files/U1/F1?token=hidden' },
    { label: 'Script', url: 'javascript:alert(1)' }
  ]
};

describe('Ticket photos', () => {
  let host: HTMLDivElement;
  let root: Root;
  let draft: ReturnType<typeof useTicketPhotos>;
  const originalFetch = globalThis.fetch;
  const request = jest.fn();

  function Picker() {
    draft = useTicketPhotos(true);
    return <TicketPhotoPicker draft={draft} disabled={false} centralSlack />;
  }

  async function choose(...files: File[]) {
    const input = host.querySelector('input')!;
    Object.defineProperty(input, 'files', { configurable: true, value: files });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  }

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
    URL.createObjectURL = jest.fn().mockReturnValue('blob:ticket');
    URL.revokeObjectURL = jest.fn();
    globalThis.fetch = request.mockReset();
    document.cookie = 'XSRF-TOKEN=csrf%20test';
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    globalThis.fetch = originalFetch;
    document.cookie = 'XSRF-TOKEN=;max-age=0';
  });

  it('limits selection, skips invalid files and releases each removed preview', async () => {
    await act(async () => root.render(<Picker />));
    expect(host.textContent).toContain('even if they cannot open this ticket');
    await choose(file(), file(), file(), file());
    expect(draft.photos).toHaveLength(0);
    expect(host.textContent).toContain('Choose up to 3');
    const large = file();
    Object.defineProperty(large, 'size', { value: 10 * 1024 * 1024 + 1 });
    await choose(file('image/gif'), file('image/jpeg'), large);
    expect(host.textContent).toContain('Skipped selection 1, 3');
    await choose(file(), file());
    expect(host.querySelectorAll('img')).toHaveLength(3);
    expect(host.querySelector('input')!.disabled).toBe(true);
    await act(async () => host.querySelectorAll('button')[2].click());
    expect(host.querySelectorAll('img')).toHaveLength(2);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(request).not.toHaveBeenCalled();
  });

  it('stages separate requests, discards failures and reuses successful IDs on a ticket retry', async () => {
    await act(async () => root.render(<Picker />));
    await choose(file(), file(), file());
    request.mockResolvedValueOnce(response({ photoId: 'one' }))
      .mockResolvedValueOnce(response({ error: 'private data', failureReason: 'The image exceeds 10 MiB.' }, false))
      .mockResolvedValueOnce(response({ photoId: 'three' }));
    await act(async () => {
      expect(await draft.upload()).toEqual({ ids: ['one', 'three'], warning: 'Photo 2 failed to upload. The image exceeds 10 MiB.' });
    });
    expect(draft.photos).toHaveLength(2);
    expect(host.textContent).not.toMatch(/private data|private\.png/);
    await act(async () => { expect((await draft.upload()).ids).toEqual(['one', 'three']); });
    expect(request).toHaveBeenCalledTimes(3);
    const uploadIds = new Set();
    for (const [path, options] of request.mock.calls) {
      expect(path).toBe('/api/fix_tickets/photos');
      expect(options.method).toBe('POST');
      expect(options.credentials).toBe('include');
      expect(options.headers['X-XSRF-TOKEN']).toBe('csrf test');
      const body = JSON.parse(options.body);
      expect(body).toEqual({ imageBase64: 'dGVzdA==', uploadId: expect.any(String) });
      uploadIds.add(body.uploadId);
    }
    expect(uploadIds.size).toBe(3);
  });

  it('explains multiple failures and reports only fixed codes for errors outside the portal', async () => {
    await act(async () => root.render(<Picker />));
    await choose(file(), file(), file());
    request.mockRejectedValueOnce(new Error('Bearer xoxb-private'))
      .mockResolvedValueOnce(response({}))
      .mockResolvedValueOnce(response({ failureReason: 'bad token api_key=private' }, false))
      .mockResolvedValueOnce({ ...response({ error: 'https://files.example/?key=secret' }, false), status: 413 })
      .mockResolvedValueOnce(response({}));
    await act(async () => { expect((await draft.upload()).ids).toEqual([]); });
    expect(host.textContent).toContain('Photo 1 failed to upload. The connection to the portal failed.');
    expect(host.textContent).toContain('Photo 2 failed to upload. The portal did not confirm the upload.');
    expect(host.textContent).toContain('Photo 3 failed to upload. The server rejected the upload as too large.');
    expect(host.textContent).not.toMatch(/xoxb|api_key|files\.example|secret/i);
    const audits = request.mock.calls.filter(([path]) => path === '/api/fix_tickets/photo_failure');
    expect(audits.map(([, opts]) => JSON.parse(opts.body))).toEqual([{ code: 'network' }, { code: 'too_large' }]);
  });

  it('fetches only ready JPEGs with credentials and never exposes raw URLs or untrusted links', async () => {
    await act(async () => root.render(<TicketAttachments ticketId="42" event={event} />));
    expect(request).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Photo 1 is processing');
    expect(host.textContent).toContain('Photo 2 is unavailable');
    expect(host.textContent).toContain('Photo 3 failed to upload. Slack returned missing_scope.');
    expect(host.querySelectorAll('a')).toHaveLength(1);
    expect(host.querySelector('a')?.textContent).toBe('Manual');
    expect(host.querySelector('a')?.rel).toBe('noopener noreferrer');
    request.mockResolvedValueOnce({ ok: true, headers: { get: () => 'image/jpeg' }, blob: async () => new Blob(['photo']) });
    await act(async () => root.render(<TicketAttachments ticketId="42"
      event={{ ...event, photos: [{ id: 'a', status: 'ready' }] }} />));
    expect(request).toHaveBeenCalledWith('/api/fix_tickets/42/photos/a', expect.objectContaining({
      cache: 'no-store', credentials: 'include', headers: { Accept: 'image/jpeg' }
    }));
    expect(host.querySelector('img')?.src).toBe('blob:ticket');
    await act(async () => root.render(null));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:ticket');
    expect(request.mock.calls[0][1].signal.aborted).toBe(true);
    request.mockResolvedValueOnce({ ok: true, headers: { get: () => 'text/html' } });
    await expect(loadTicketPhoto('42', 'a', new AbortController().signal)).rejects.toThrow('Could not load photo');
  });

  it('keeps a Slack caption private until import succeeds and leaves no blank failed note', () => {
    const reply: FixTicketEvent = { ...event, kind: 'slack_photo', note: 'Caption',
      photos: [{ id: 'a', status: 'pending' }, { id: 'b', status: 'failed' }] };
    expect(photoOnlyPendingOrFailed(reply)).toBe(true);
    expect(photoOnlyPendingOrFailed({ ...reply, kind: 'note', note: '' })).toBe(true);
    expect(photoOnlyPendingOrFailed({ ...reply, kind: 'note' })).toBe(false);
    expect(photoOnlyPendingOrFailed({ ...reply, photos: [{ id: 'a', status: 'ready' }] })).toBe(false);
    expect(photoOnlyPendingOrFailed({ ...reply, photos: [{ id: 'a', status: 'unavailable' }] })).toBe(false);
  });
});
