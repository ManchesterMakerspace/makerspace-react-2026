import * as React from 'react';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import VolunteerReviewsPage from 'ui/volunteer/VolunteerReviewsPage';
import { listVolunteerReviews, decideVolunteerReview } from 'api/volunteer';

jest.mock('api/volunteer', () => ({ listVolunteerReviews: jest.fn(), decideVolunteerReview: jest.fn() }));

describe('scoped volunteer reviews', () => {
  const claim = { id: 'claim-id', number: 17, title: 'Clean the drill', claimant: 'Test Member',
    description: 'Clear chips', credits: 1, shop: 'Wood', tools: ['Drill'], claimToken: 'submission-1',
    claimedAt: '2026-10-01T08:00:00Z', submittedAt: '2026-10-01T09:00:00Z' };
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    jest.resetAllMocks();
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  const open = async () => {
    await act(async () => root.render(<MemoryRouter initialEntries={['/volunteer?task=claim-id']}>
      <VolunteerReviewsPage />
    </MemoryRouter>));
  };
  const button = (label: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent === label);

  it('shows the exact linked claim, requires a reason for release and rejection, and verifies the displayed version', async () => {
    (listVolunteerReviews as jest.Mock).mockResolvedValueOnce([claim]).mockResolvedValueOnce([]);
    (decideVolunteerReview as jest.Mock).mockResolvedValue(undefined);
    await open();
    expect(host.textContent).toContain('Clean the drill (#17)');
    expect(host.textContent).toContain('Test Member');
    expect(host.textContent).toContain('Prerequisite tools: Drill');
    expect(button('Release')?.disabled).toBe(true);
    expect(button('Reject')?.disabled).toBe(true);
    await act(async () => button('Verify')!.click());
    expect(decideVolunteerReview).toHaveBeenCalledWith(claim, 'verify', '');
    expect(host.textContent).toContain('Decision saved for Clean the drill (#17)');
    expect(host.textContent).toContain('No pending claims to review');
  });

  it('keeps stale or out-of-scope links free of member details and actions', async () => {
    (listVolunteerReviews as jest.Mock).mockResolvedValue([]);
    await open();
    expect(host.textContent).toContain('no longer available');
    expect(host.textContent).not.toContain('Test Member');
    expect(button('Verify')).toBeUndefined();
  });
});
