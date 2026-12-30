# Browser checks

## Gift certificates

After `yarn build`, run `node tests/browser/gift-certificates.cjs`. The
production bundle runs with intercepted APIs and synthetic codes in
headless Edge on Windows or Chromium elsewhere. The test covers mobile
and desktop layout, keyboard confirmation, same-tab rescans, signup,
account changes, self-service and staff claims, held credits,
purchase and settlement states, download, refund decisions, the admin
certificate authorizer and both Security → Maintenance switches. It checks
paused signup and continued access to existing purchases while sales are off.
It checks the purchase summary, card order and theme colors for pending,
failed and under-review payments at each width.
At widths 320, 600, 900 and 1280 it also checks the Home links and focus,
the Board view with member access off and with deployment off,
the keyboard-accessible warning tooltip, and recovery after a recheck.
The Board scenario restores sales and the three-month price in two steps.
It checks that both changes reach the form without a page reload and that
an entered redemption code remains in place.
Screenshots go to `tmp/gift-browser`.
No real PDF, payment or live Rails session is used. Run the separate
[Rails-backed cases](../../docs/local-e2e.md#consolidated-tests-and-backups)
for integrated coverage.

## Appearance and responsive layout

After `yarn build`, run `node tests/browser/appearance.cjs`. The test serves
local assets to a disposable browser with intercepted API responses. It blocks
other origins. It checks System, saved Light and Dark, cross-tab changes,
tinted pages and dialogs, logo treatment, Help, in-progress TOTP entry,
enrollment image sizing and route layouts at 320, 600, 899, 900 and 1280 px.
The Members renewal check also verifies the Gift Certificate option order,
keyboard focus, duplicate and validation errors, changing reasons, dialog
width and exclusion from Edit Member. The Playwright `@backup-gift-renewal`
scenario exercises the live API, duplicate rejection and Payment History.
Screenshots go to `tmp/appearance-browser`. Windows defaults to headless Edge.
Use `BROWSER_CHANNEL` to select another installed channel.

With the bundled portal running on a local Rails test server,
`node tests/browser/appearance-pwa.cjs` checks the real service worker, its
offline cache, stored preference, hue and reconnection. It uses `APP_URL`
(default `http://localhost:3035`) and a disposable profile. See the
[local Rails setup](../../docs/local-e2e.md) for prerequisites.

After `yarn build:native` with a test HTTPS `NATIVE_API_ORIGIN`, run
`node tests/browser/appearance-native.cjs`. It loads the packaged HTML and
lazy chunks, simulates Android and iOS plugin calls, fails the first connection
and checks Retry, cached tint, one config request and an override reset.
No remote requests leave the test.

`yarn test --runInBand tests/unit/app` also checks contrast for all 360 hues,
storage and media fallbacks, and fixed colors in UI source. The fixed-color
exceptions are described in the [design standard](../../docs/user-experience.MD#icons-and-imagery).
These checks use synthetic data. Live payment and identity providers, installed
PWA launches and physical-device checks require separate acceptance.

## Virtual makerspace tour

After `yarn build`, run `node tests/browser/tour.cjs`. The production bundle
uses mocked API responses in a disposable headless browser. Checks cover guest
and member navigation, Home and Workshops links, floor changes, refitting a shop,
keyboard and touch interaction, shared and unmapped tools, and tool details
including checkout, Drive, and bounty visibility. Page and dialog layout are
checked at 320, 600, 900 and 1280 px. Screenshots go to `tmp/tour-browser`.
The check loads floor plans from `RAILS_DIR` or the sibling Rails checkout
when available and uses a blank SVG otherwise. The photo fixture is a local
logo. Set `BROWSER_CHANNEL` to override the browser. Windows uses Edge by
default, or Playwright Chromium when `PLAYWRIGHT_BROWSERS_PATH` is set.
This check does not exercise real Rails authorization or eligibility.

## Repair ticket photos

After `yarn build`, run `node tests/browser/fix-ticket-photos.cjs`. This
uses local assets, mocked APIs and headless Edge on Windows or Chromium
elsewhere. It covers the three-photo limit and removal, partial failure,
photo-only follow-ups, required resolution text, dual-role attribution,
retry after a failed save, Slack captions and links, pending refresh, and
keyboard enlargement at 320, 600, 900 and 1280 px. Screenshots are under
`tmp/ticket-photos-browser/`. Also run `node tests/browser/tool-photos.cjs`
and the [existing ticket checks](../../docs/local-e2e.md#ticket-ui-checks-without-backend-credentials).
These checks do not exercise real Slack or Rails storage.

## Tool gallery

After `yarn build`, run `node tests/browser/tool-photos.cjs`. Mocked API
responses exercise **Find tool**, navigation, preview, upload and removal
at mobile and desktop widths without contacting Slack.

## Volunteer weekdays and credit validation

After `yarn build`, run `node tests/browser/volunteer-weekdays.cjs`. The production
bundle uses mocked APIs and headless Edge on Windows (Chromium elsewhere), with
no external writes. It checks multi-use weekday controls, keyboard selection,
Sunday/Any day save and reload, configured creation credit limits (including an
increase while the same SPA remains open), actionable
422 errors and preserved fields on retry, uncapped events/privileged edits, and
the flat ten-item Home ordering at 320/600/900/1280 px. Screenshots are saved under
`tmp/volunteer-weekdays-browser`. This does not replace Rails eligibility,
authorization, timezone, or live API acceptance tests.

## Reservation announcements

After `yarn build`, run `node tests/browser/reservation-announcements.cjs`. It
uses the real shared shop editor with mocked APIs to check a shop-scoped RM's
empty-agenda preference: default off, availability when whole-shop reservations
are off, keyboard focus/toggling, saved true/false reload, failed-save recovery,
and page/dialog overflow at 320/600/900/1280 px. Screenshots are saved under
`tmp/reservation-announcements-browser`. This does not replace server-side
authorization, real Slack delivery, or live canvas-access verification.

## Continuous paid membership

Build with `yarn webpack --config tests/browser/paid-membership/webpack.cjs`, then
run `node tests/browser/paid-membership/check.cjs`. Real profile controls with
mocked APIs cover owner/Admin/Board/Resource Manager visibility, estimated history,
keyboard dialog access/focus, integer/reason validation, success, conflict refresh,
loading/retry, revoked eligibility and overflow at 320/600/900/1280 px. Screenshots
are saved under `tmp/paid-membership-browser`. This does not replace Rails-backed
disposable-data acceptance or processor refund verification.

## Header menu

After `yarn build`, run `node tests/browser/header-menu.cjs`. Mocked sessions cover
admin, Board, Resource Manager and ordinary-member visibility, disabled billing,
the final administrative group/separator, keyboard focus and navigation, and
320/600/900/1280 px layouts. Screenshots are in `tmp/header-menu-browser`.
The check invokes the actual E2E menu helpers for My Profile, Members, generic
navigation, Billing, Rentals, Tool Checkouts and Volunteer, verifying destination
URLs and menu dismissal for each accessible route. Run `node tests/browser/home.cjs`
as well to cover login followed by profile navigation in the smoke-test setup.

## Eventbrite

After building, `node tests/browser/eventbrite-announcements.cjs` checks the
Upcoming Events Channel setting with mocked APIs: keyboard editing, channel
normalization, blank/default behavior, and 320/600/900/1280 px layouts.

After `yarn build`, run `node tests/browser/eventbrite.cjs`. The production bundle
uses mocked APIs in a disposable Edge/Chromium session to verify the staff date
and Open House controls across all three tabs, range validation, staff history,
source selection, inclusive all-day dates, creator details, edit retry, disabled publication during a
hold refresh and after failure, retry and publication with the refreshed warning, locked fields
during delayed Publish and Save changes requests, recovery after a failed save,
keyboard access, ordinary-member denial, provider answer/skip and overflow at
320/600/900/1280 px. Screenshots are in `tmp/eventbrite-browser`. This does not
replace controlled Eventbrite webhook delivery or Rails-backed acceptance.

## Checkout Required sheets

Run `yarn build`. In the Rails checkout, with its disposable test environment
configured, run `bundle exec rails runner scripts/ci/checkout-sheet-fixtures.rb`.
Then run `node tests/browser/checkout-sheets.cjs` here. Set
`CHECKOUT_SHEET_FIXTURE_DIR` to an absolute fixture directory if Rails is not in
the usual sibling checkout. Fixtures come from the real Rails SVG renderer;
the browser flow itself uses mocked APIs and does not reset a database.
The check covers both entry paths, capability-based visibility, retry, SVG
downloads matching previews, one/two signs, keyboard activation and dialog
overflow at 320/600/900/1280 px. It renders normal, long-name, unbroken-name,
long-channel and blank-channel sheets in both copy modes, measures printable
bounds and overlaps, including separation of the complete duplicated sign regions
even when their footers are blank. Touching regions and gaps below 0.25 inches are
allowed; overlapping regions fail. Every single-sign fixture must retain its
10.5 × 3.875 inch region and be centered horizontally and vertically on the page.
The check derives QR crops from SVG geometry, decodes every rendered
QR, and exports Letter landscape
print PDFs and screenshots under `tmp/checkout-sheet-browser/`. Inspect these
artifacts for layout; `long-channel` and `long-channel-single` specifically cover
long Slack footers with an ordinary resource name. There are ten fixture SVGs
in total. Failures exit nonzero. This does not establish physical
printer or native-device acceptance.

## Mobile login persistence

After `yarn build`, run `node tests/browser/mobile-login.cjs`. It uses the real
login UI with mocked APIs, shared phone/tablet/desktop user-agent fixtures, and a
disposable browser. It verifies preference reload/expiry, keyboard access, overflow
at 320/600/900/1280 px, login payloads, and TOTP cancellation. Screenshots go to
`tmp/mobile-login-browser`. Failures return nonzero. This does not establish real
Rails cookie restoration or native-device restart behavior; run Rails auth specs
and physical Android/iPhone acceptance separately.

## Checkout shop filter

Build the fixture with `yarn webpack --config tests/browser/shop-filter/webpack.cjs`,
then run `node tests/browser/shop-filter/check.cjs`. It renders the real request
manager with mocked catalogs, checks shop scoping and restoration of All shops,
focus access and page overflow at 320/600/900/1280 pixels. Screenshots are saved
under `tmp/shop-filter-browser`. This does not replace the Rails API contract tests.

## Member Home

Build web assets, then run `node tests/browser/home.cjs`. This check uses mocked
APIs and headless Edge on Windows (Chromium elsewhere). It verifies member/staff
and TOTP login destinations, protected Home links, checkout request/return refresh,
the E2E authentication/profile/settings page helpers (including restored sessions),
expired-session logout with delayed login-form readiness and immediate sign-in,
rental-agreement signing followed by the profile Dues tab and rental payment,
due-invoice filtering/pagination/actions, volunteer task/event claims and retries,
account settings and menu ordering,
signup ZIP/ZIP+4 and optional phone input, email-based password strength, and
keyboard/layout behavior at 320/600/900/1280 px.
Failures return nonzero. Screenshots are saved under `tmp/home-browser`.

## QR scanning

Build web assets, then run `node tests/browser/qr.cjs`. This check uses generated
QR fixtures in a synthetic camera stream, forces the bundled fallback decoder,
and mocks portal APIs. It checks routing, permissions/retry, camera selection,
cleanup, and layouts at 320/600/900/1280 px. Failures return nonzero. Screenshots
are saved in `tmp/qr-browser`. It launches headless Edge on Windows and Chromium
elsewhere; physical camera acceptance is still required.

## Optional checkout-link check

Build with `npm run build`. `node tests/browser/checkout-links.cjs` skips by
default. To enable it in PowerShell:

```powershell
$env:RUN_CHECKOUT_LINKS_TEST = "1"
node tests/browser/checkout-links.cjs
```

On Unix, use `RUN_CHECKOUT_LINKS_TEST=1 node tests/browser/checkout-links.cjs`.
Setup, browser, and assertion failures log warnings and return exit status zero;
this diagnostic must not gate a build or deployment. It uses mocked APIs and the
tracked `fixtures/shortcode-bootstrap.js`, so a standalone React clone works.
The fixture represents the Rails shell's path replacement before React starts;
keep it aligned when that shell contract changes. Sibling Rails assets are optional.

## Checkout expiration

Build with `yarn webpack --config tests/browser/checkout-expiration/webpack.cjs`,
then run `node tests/browser/checkout-expiration/check.cjs`. Real portal controls
with mocked APIs exercise training links, keyboard opening, individual Never
edits/revision payloads, renewal, bulk count confirmation, and overflow at
320/600/900/1280 px. Screenshots go to `tmp/checkout-expiration-browser`.
This does not replace transactional Rails or disposable-data E2E coverage.

## Reservation terminal history

After `yarn build`, run `node tests/browser/reservations.cjs`.
The production bundle uses mocked APIs in a disposable browser, without external
writes. It checks immediate abandoned history, the voluntary-release explanation,
terminal action suppression, keyboard tabs, and overflow at 320/600/900/1280 px.
Inspect `tmp/reservation-browser/history-*.png` and `managed-*.png`.
It uses Edge on Windows and Playwright Chromium elsewhere.
