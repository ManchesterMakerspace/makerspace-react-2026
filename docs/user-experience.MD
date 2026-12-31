# User experience and visual design standard

## Member billing history

For admins and Board members, a member’s **Dues** and **Payment History**
start at midnight 181 days ago and run through the end of today in Eastern
time. **Dues** shows paid and unpaid invoices, newest **Created** date first.
Self-service dues for ordinary members and **Outstanding Invoices / Dues**
in Billing Central still open with unpaid items.

**Filters** offers **Filter by Transaction Start** and **Filter by Transaction
End**. Use **Apply dates** or Enter to submit the pair. Either date can be
left open. The end must be on or after the start. Clear both to reset a
member history search. Dates on Dues refer to invoice creation. Payment
History uses transaction creation, including gift redemptions.

**Manage Subscription** on another member’s profile opens **Subscriptions**
with the current subscription ID, all statuses and the same 181-day range.
The dates filter subscription creation. To include an older active subscription,
clear **Filter by Subscription Start** and leave the end date in place.
The general Subscriptions list still starts with Active and no date range.

Deploy Rails before the portal. The invoice list uses the existing client's
`makeRequest` to carry the new filters until a regenerated client includes them.

## Gift Certificate renewals

Under **Portal Settings** → **Security** → **Maintenance**, admins control
**Gift Certificate Purchase Enabled** and **Gift Certificate Redemption Enabled**
independently. Both default to off. Only admins and Board members can use a
paused action for themselves or assist with redemption. Resource Managers
follow ordinary member settings. Global availability and eligibility still apply.

An unavailable action has a disabled **Off** switch. Show the reason
inline and in a tooltip on hover or keyboard focus. An **On · Blocked**
switch can be turned off. Otherwise the saved preference takes effect again
as soon as the configuration passes. Use **Retry** when a check failed.

On `/gift-certificates`, admins and Board members see **Member access**
even when deployment is off. **Recheck configuration** also refreshes the
account's eligibility and term prices without a page reload. Show both
saved settings, the reasons for any blocks, and the plan IDs with their
source. A single valid term is
still offered. The green check means full configuration, independent of
the two switches and any temporary sales pause. [Home](member-home.md)
links eligible users directly to the available actions above invoices.

When purchases are paused, keep **My purchases**, downloads and refund
requests available. When redemption is paused, hide the signup choice and
direct anyone who scans a gift or visits **Redeem a gift** to staff.
After settlement and redemption, Rails also sends the Treasurer Channel
the buyer, term and price. Redemption adds the recipient and new expiration,
with a follow-up date for credits held until the first fob.

When Rails enables portal gifts, **Gift Certificates** on the signed-in
member's own profile opens `/gift-certificates`. The account shows a
one-time total and saved payment choices for eligible buyers, including
inactive members. Missing methods link to **Payment Methods**. A price
change requires a fresh confirmation. For an uncertain response, check
**My purchases** or contact staff before retrying the same request.
**Payment pending** becomes downloadable after verified settlement.
Protect the PDF and all reprints. **Request refund** freezes the gift.

**My purchases** shows the total and nonzero status counts across all
pages. Show available certificates as **available** and order cards by the
purchase date, falling back to the creation date, newest first. Use the
theme's red error color with the text for pending, failed and under-review
payments. **Refresh purchases** updates the cards and counts together.

Scan the printed QR code, or choose **Gift Certificate** at signup after
signing the agreements. A free household invitation skips this choice.
The code stays in memory, disappears from the address bar, and must be
entered again after a reload. Self-service, signup and assisted redemption
check all 14 digits and the check digit before sending a claim. The
confirmation identifies the recipient and explains that recurring payments
continue, with the next date when available. If a different account signs
in elsewhere in the browser, the portal rejects a self-service claim and
clears the code. Refresh, sign in to the intended account and scan again.
A successful claim consumes the certificate immediately, even when
**Held until first fob**. **Held for review** means staff should check the
credit before attempting to apply it again.

Board members and admins can select **Renew** → **Redeem portal gift**
on an individual member. The purchased term is fixed. **Billing** →
**Gift Certificates** defaults to settled unredeemed gifts, including
frozen ones, with a separate available count. Filter by status, public
number, purchaser or recipient profile ID, and dates. **Deny refund**
requires a reason. A full refund is available only when Rails allows it.
Staff reports do not expose redemption codes or PDFs. Admins set
**Gift certificate — Authorized By** under **Portal Settings** →
**Templates**. Use one printable line up to 80 characters. Clearing it
restores Manchester Makerspace. Reprints retain their original name.

Deploy Rails, indexes and keys first, then the full web and mobile builds.
The portal uses local typed wrappers for the new routes. Publishing the
generated client and replacing those wrappers is a separate release step.

### Earlier certificates

Staff open **Renew Membership** from the Members list or profile. For an
individual membership, **Gift Certificate** follows **Class membership**.
Verify the original legacy purchase and term first. Never enter a portal
number, code or suffix in this manual flow.
The required label **Gift Certificate Number or last 5 of transaction ID**
wraps above the field on small screens. Enter 1–64 letters or digits and
choose 1, 3, 6 or 12 months. Changing the reason clears the gift field.
Edit Member and rental renewals do not offer it.

Rails checks the reference across members without regard to case. A five-character
entry also matches the end of a longer reference, in either order. Distinct
longer references may share a suffix. A duplicate leaves the dialog open with
the error beside the reference. Success refreshes the profile. If the first
fob is outstanding, the portal explains when the paid term starts.

**Payment History** and **Transactions** show the gift term, status and $0.00.
**View Transaction** shows the prefixed ID. **Held for review** calls for staff
follow-up. Gifts have no refund action. The download includes each gift and
adds zero to the payment total. The staff audit entry records the redemption.

## Checkout Required sheets

Shop details and physical tools on Workshops, and selected shops/tools on Tool
Checkouts, offer **Checkout Required Sheet** only when the server returns
`canGenerateCheckoutRequiredSheet`. The Tool Checkouts shop action reads this
capability from the authenticated `/api/shops` record, even when `/api/admin/shops`
omits it; a missing or false authenticated capability hides the action.
One shared dialog previews the exact SVG
that **Download SVG** saves. **Signs per sheet** defaults to two stacked signs;
one sign keeps its size and is centered on the same 11 × 8.5 inch landscape
US Letter page. Show loading, recoverable errors with Retry, and no download
until a valid SVG is available. A missing shop channel warns that the footer is
blank. Print guidance reads “Print on US Letter, landscape, at 100% / actual size.”
Each sign centers the resource name at the top and parent shop channel at the
bottom in matching small type, with larger “Operation & Safety” beneath the name.
A 2.4-inch round red-and-white logo and 2.3-inch shortcode QR flank the large
burgundy “Checkout” / “Required” heading. Beneath the QR, show “Scan QR to” /
“Request Checkout”. Keep all content within 0.25-inch page margins, with a
0.25-inch gap between duplicated signs. This printable artifact uses the reference
sign's colors. Changing copy count regenerates the preview; closing or changing the
resource discards stale responses and releases Blob URLs. Existing QR dialogs
and native file-sharing behavior are unchanged.

## Tool group controls

Add Tool dialogs in Workshops and tool management share the same component and
begin with Tool/Group radio buttons, defaulting to Tool. Workshop resource loading
shows an in-dialog Retry resources action on failure; retry reloads both tools and
managed shops, clears stale errors and shows loading before reopening the form. Group create/edit uses
`ToolGroupForm`: a name, optional description, disjoint physical-tool selectors,
Requestable/Reservable/Announce flags and optional announcement channel.
Groups follow individual tools and carry a Group chip. Group details reuse each
child's wiki/Drive links, annotation and authorized notes; group records do not
copy restricted child content. Group approval displays the current revision's
held/proposed checkouts and prerequisites, and stale submissions require reopening
the review. Group delete explains that open requests are cancelled while saved
checkouts and reservations remain.
Available checkout tools and groups share one filtered, sorted and paginated
catalog, with physical tools preceding groups. The group overview shows loading
and retry on failure, and clears load errors when automatic refresh recovers.
Approver tables show explicit named group assignments with Group chips in an
Authorized Groups column, separately from effective tool grants. Selecting a whole
shop clears its selected individual tools and groups; removing the shop does not
restore those independent grants. Group catalog loads in checkout
and approver-scope dialogs expose a loading state and recoverable error with Retry
tool groups; submission stays disabled until the catalog is complete. An all-held
group review with an open request offers Resolve request without new checkouts.
Group approval review loading is visible within the dialog; load failures appear
immediately with Retry review, independent of form edits. Retrying clears the old
error and keeps approval disabled until a fresh review arrives. Stale-revision
conflicts offer the same recovery.
The Available Tools shop selector defaults to All shops and scopes both tool and
group requests on the server; changing shops clears the selected resource and
resets pagination. Search and pagination then apply to the combined scoped catalog.
Saved reservation group snapshots remain visible on ordinary edits; changing resources drops groups that are no
longer selectable from the new selection.
Approvers (admin, board, the shop's resource manager, or an approver assigned to the tool) see a
**Check Out Member** button on a tool's Workshops entry when the server reports `canCheckoutMember`
for it. It opens a dialog to find the member by **Scan member's fob** (phone NFC; hidden where NFC
is unavailable) or by search, then shows a confirmation with the member's name, status, expiry and
whether they are eligible; nothing is recorded until the approver presses **Check Out**. An
ineligible member shows the reason and a disabled button, and a lost or refused fob shows the
server's message. The same fob option appears in the Tool Checkouts roster's Check Out Member
dialog once a tool or group is chosen, which is how a member is checked out on a group by fob (the
group's review then follows). The public tool page's "Approver? Sign in to check out a member"
link returns to `/tools/:id/check-out-member`, which opens that tool with the dialog already open.
On the open checkout requests list, an approver who selects a request can Decline it
(outlined error-colored button beside Check Out Member). The dialog requires a reason of
at most 255 characters, validated inline with the message "Enter a reason for declining.",
and states that the member will be told the request was declined along with the reason.

This document records the user-interface conventions currently used by the
Manchester Makerspace member portal. It is both an inventory of the existing
application and the standard to follow when adding or changing UI.

## WelcomePi station administration

The admin-only WelcomePi Stations tab in Member Portal Settings manages station names, shop and tool grants, one-time credentials, and irreversible station deletion. Generate or enter a token in the add or replacement dialog and copy it before saving. Station changes are recorded in the settings audit log.

## Design foundation

The application uses [Material UI (MUI)](https://mui.com/material-ui/) as its
component and theme foundation. Prefer MUI components, their documented
variants, and the application theme over one-off HTML and CSS. The interface is
deliberately functional and restrained: content is arranged in 12-column grids,
forms and administrative data are placed in `Paper`, `Card`, tables, and modal
dialogs, and actions use familiar Material buttons and icons.

The persistent visual elements are:

- a static MUI `AppBar` with the Manchester Makerspace logo, Appearance, Help,
  account identity, and a compact menu;
- content with 12 px horizontal page padding;
- a centered footer containing icon links to the public site, wiki, calendar,
  Slack, and email;
- the Manchester Makerspace gear/logo SVGs in `src/assets`, including a
  rotating outline and interior mark for loading states;
- MUI elevation on cards, menus, dialogs, and papers, supplemented by subtle
  custom shadows on membership promotions, payment cards, loading overlays,
  and sign-up feedback; and
- rounded corners, generally 4 px for legacy cards and controls and up to
  12–16 px for the sign-up notification sheet.

Use spacing values from MUI or the established 4/8 px rhythm where possible.
Keep related actions together, put the primary action first, and use clear
labels. Icons must reinforce—not replace—an accessible text label unless an
icon-only control has an `aria-label` and tooltip/title.

Editor save actions use MUI's `medium` icon-button and icon sizes on desktop so
the primary commit control remains prominent and has a comfortable target.

See the [appearance audit](appearance-audit.md) for the affected screens, exceptions,
regression checks and deployment order.

## Typography and fonts

No web font or custom `font-family` is loaded by this React bundle. MUI's
default typography supplies the intended stack, and `src/app/BaseStyles.tsx`
applies it (and the theme text color) to `body` so text outside a MUI component
does not fall back to the browser's serif default:

```text
Roboto, Helvetica, Arial, sans-serif
```

Roboto is the preferred face, while Helvetica, Arial, or the available system
sans-serif renders when Roboto is not supplied by the embedding application or
user device. Do not introduce a new typeface or add a remote font dependency
for an isolated feature.

Use MUI `Typography` variants to preserve hierarchy and responsive behavior:

- page titles: `h4` or the existing page-level heading variant;
- section and card titles: `h5`/`h6` as appropriate;
- introductory copy: `subtitle1` where established;
- ordinary labels and content: `body1` or `body2`; and
- supplementary state or metadata: `caption`.

Existing exceptions include 16 px hosted payment fields, 11 px uppercase card
labels, 10 px bold uppercase-style role chips, and relative `em` sizing in the
legacy payment form. Preserve these when maintaining those features, but use
MUI typography for new work. Do not encode hierarchy with size or weight alone;
use semantic headings in order.

## Color choices

Use `portalTheme(mode, hue)` in [theme.ts](../src/app/theme.ts) for the portal.
The Appearance icon beside Help opens a keyboard-accessible menu on public,
sign-in, verification, enrollment and signed-in pages. **System** follows
`prefers-color-scheme: dark` on startup and when it changes. **Light** and
**Dark** override the system until the person picks System again. Keep the
selection through navigation and sign-out. Store it in `makerspace.appearance`
on this device, scoped to the browser origin or app WebView. Tabs sharing
storage follow each other. An unreadable or invalid choice uses System.
Without media queries the system fallback is light. If storage is blocked,
a change still applies to the current page.

| Role | Light | Dark |
| --- | --- | --- |
| Primary action, link, selection | `#1976d2` on neutral, `#1565c0` on tinted surfaces | `#90caf9` |
| Brand emphasis | `#791100` | `#ffb4a5` |
| Text | MUI primary black at 87%, secondary at 65% | `#f5f5f5`, `#bdbdbd` |
| Untinted page / paper / dialog | `#ffffff` | `#121212` / `#1e1e1e` / `#272727` |
| Error | `#c62828` | `#ff9992` |
| Warning | `#a44800` | `#ffb74d` |
| Information | `#01649b` | `#81d4fa` |
| Success | `#2e7d32` | `#81c784` |

### Deployment tint and launch

Rails converts the optional `BGCOLOR` into a hue. CSS color names, `#RGB`,
`#RRGGBB` and six unprefixed hex digits are accepted. Quote leading hashes in
environment files, for example `BGCOLOR="#336699"`. Missing, invalid, or
achromatic settings leave neutral surfaces. The server sends an integer from
0 through 359 in `meta[name="background-hue"]` and `GET /api/config` as
`background_hue`. Red (0) is a valid hue. No raw CSS enters the client.

| Surface | Light saturation / lightness | Dark saturation / lightness |
| --- | --- | --- |
| Page | 55% / 97% | 22% / 9% |
| Paper, cards and forms | 45% / 99% | 9% / 13% |
| Dialogs and popovers | 45% / 99% | 6% / 16% |

The server HTML, the static webpack shell and the cached offline page resolve
the choice before React starts. Keep their page calculations in sync with
`surfaces()`. React sets the document color scheme, background, and browser
theme color for the effective mode. A successful public configuration read
updates or clears the optional cached `makerspace.backgroundHue`. On failure
keep the initial hue. Capacitor reuses its CSRF bootstrap response. The
platform's initial launch screen appears before browser storage or remote
configuration can be read. See [mobile startup](nfc-mobile.md#appearance-at-startup).

### Applying the palette

Status colors are read from the theme (`src/app/theme.ts`) everywhere; do not
write a status color as a hex literal. Use a MUI `color` prop, a theme path such
as `success.main` in `sx`, or the helpers in `src/ui/common/statusColors.ts`:
`softTone(tone)` for chips and badges, `toneNotice(tone)` for inline callouts,
`infoBoxSx`/`warningBoxSx` for the rental-page callouts, and
`ROLE_BADGE_COLORS` for role badges. `BaseStyles` also publishes
`--color-primary`, `--color-success`, `--color-error`, `--color-warning`, and
`--color-info` CSS variables for SCSS that cannot reach the theme.

Raw `<a>` elements without a class use the theme's primary blue (not the
browser default) through the same base styles; MUI `Link`/`Button` keep their
own styling.

Some domain-specific or third-party visuals intentionally retain their own
colors: the board-member badge purple, Google, Slack, and Microsoft marks,
PayPal/Venmo controls, and credit-card brands. Floor-map colors are controlled
by the Google Calendar color palette, not by this theme. These are not
general-purpose palette additions.

For new work:

1. Use semantic MUI theme values (`primary`, `secondary`, `error`, `warning`,
   `info`, `success`, `text.*`, `divider`, and `background.*`) rather than a new
   hex literal.
2. Use `secondary` for Manchester Makerspace brand emphasis and destructive
   actions only where that matches the surrounding established UI. Prefer
   MUI `error` for unambiguously destructive or failed states.
3. Never communicate status by color alone; pair it with text and/or an icon.
4. Maintain WCAG 2.1 AA contrast for text and enabled interactive states,
   including focus, hover, selected, and error states. Inactive controls are
   exempt from the WCAG contrast criteria and may retain MUI's default
   reduced-opacity disabled styling.
5. Keep official third-party brand colors isolated to that provider's mark or
   branded control.

## Icons and imagery

The primary icon set is `@mui/icons-material`, using filled or outlined
Material icons already present in the application. Common symbols include
add, edit, delete, save, cancel/close, check, warning/error/info, menu, filter,
security/lock, visibility, send, refresh, back, QR code, event, assignment, and
construction. Import an icon directly from its package path to preserve tree
shaking, for example:

```tsx
import AddIcon from "@mui/icons-material/Add";
```

The footer uses bundled MUI SVG icons for home, help center, calendar, chat, and
mail. Its glyphs require neither a host-provided icon font nor a remote font
request, including in the packaged native application.

Brand imagery consists of the SVG files in `src/assets` and `favicon.png`.
Reuse these assets rather than redrawing the logo. Always give meaningful
images alternative text; decorative images should use empty alternative text.
Do not use emoji as application icons. Keep icon size aligned with MUI's
`small`, `medium`, or `large` sizing and the adjacent typography.

Use the original burgundy SVG in light mode. The `makerspace-logo` class
renders the same opaque shapes in white in dark mode. Apply it to the header,
landing, login, maintenance and loading artwork only. The loading mark overlays
its two images and stops rotating when reduced motion is requested. Favicons
and launcher icons use a white mark on an opaque burgundy tile.

| Area | Appearance and accessibility rules |
| --- | --- |
| Shared components | Theme menus, form fields, search suggestions, tooltips, tables, notifications and loading overlays. Give fields names, preserve visible focus and expose status in words. Use the shared confirmation dialog for destructive prompts. Cancel on dismissal, page change or owner unmount. |
| Member and administrative pages | Wrap account actions, let long tabs scroll, and confine wide data to its table. Theme settings, audit detail, role badges and status icons. Analytics charts have matching text tables under **View data** and error recovery. |
| Signup, billing and checkout | Keep form state when switching. Turnstile starts in the resolved mode and keeps a live challenge until its next render. Hosted card fields use light input wells with dark text, themed outer labels, validation and focus. Keep branded wallet buttons and card marks legible and provide payment text without the image. |
| Maps, workshops, reservations and tour | Theme surrounding panels, controls, legends, popups and agenda entries. Preserve the light floor plan, calendar colors, marker meanings, and original tool photos. Never invert arbitrary uploaded content. |
| Print, QR, signatures and documents | Keep QR backgrounds and margins white and the signature pad on white with dark ink. Resize the pad without discarding strokes. Treat document frames, labels, Checkout Required sheets and exported graphics as independent light content. Preserve their colors and geometry. |

## Responsive design

The UI is mobile-first and primarily uses MUI `Grid` and responsive `sx`
properties. MUI's default breakpoints are the shared vocabulary:

| Breakpoint | Minimum width | Typical behavior |
| --- | ---: | --- |
| `xs` | 0 px | Single-column/mobile layout; controls and content may use all 12 columns |
| `sm` | 600 px | Split forms and summary fields into practical columns |
| `md` | 900 px | Center main content at roughly 10 columns or create two-column layouts |
| `lg` | 1200 px | Allow wider desktop presentation where needed |
| `xl` | 1536 px | MUI default; currently rarely needed |

The credit-card form has one legacy custom breakpoint at 476 px. The sign-up
feedback notification uses a 600 px media query: it is a bottom sheet on small
screens and a bottom-right floating panel otherwise. The landing-page logo is
hidden at `xs`, while page content and calls to action remain available.

When implementing responsive behavior:

- start at `xs`, then add only the `sm`/`md` overrides the layout needs;
- use MUI breakpoints and responsive `sx`/`Grid` props instead of adding an
  arbitrary media query;
- stack form fields and action groups when their labels or targets would become
  cramped, and allow tables to scroll horizontally rather than clipping data;
- avoid fixed content widths; use `width: 100%`, `maxWidth`, grid columns, and
  intrinsic sizing. A fixed minimum or width is acceptable only for an
  established specialized widget with a mobile override;
- keep primary content within the existing 12 px page gutter and use the MUI
  spacing scale for internal gaps;
- test at 320 px, the `sm` boundary (600 px), the `md` boundary (900 px), and a
  representative desktop width; and
- account for touch targets, zoomed text, long names, validation messages,
  reduced-motion preferences, keyboard focus, and mobile safe-area insets.

## Active Fobs

Keep the full **Braintree non-recurring pre-paid** and **Cash/check** labels visible on separate bars. Allow long labels to wrap on narrow screens. Show each count and its estimated portion beside the label. Make the whole row a keyboard-accessible link to Members with a removable reason filter. Return to Active Fobs on Back.

Only mount the Personal Information editor after the requested member record loads. Keep unsaved field values across re-renders for the same member.

## Slack channel labels

Shop and tool channel labels display exactly one leading `#`, whether the stored
name has no prefix, one prefix, or repeated prefixes. Linked and plain-text
labels use the same formatting; missing channels show "Not configured".

## Interaction, feedback, and accessibility

The member profile's continuous paid membership control follows the shared MUI
patterns. Its estimated-history chip includes a text explanation. Admin increases
use a titled dialog with current/proposed values and a required correction reason.
Loading/error states disable saving, Retry reloads failed reads, and a conflict
refreshes current value/revision while preserving the proposed correction for
review. See [feature behavior](continuous-paid-membership.md).

Shop editing in `/workshops` reuses `EditShopModal` from `/tool-checkouts`.
Tool creation and editing in both catalogs use `ToolEditorModal`, with the same
fields, validation, and save behavior, including the pending-member checkbox. Load complete, permission-scoped management records before
rendering these forms; do not seed them from workshop summaries or introduce
separate reduced edit forms. Shop managers see service status and edit controls
for their shops and tools.

- Use contained buttons for the main action and outlined/text buttons for
  secondary actions. Use icon buttons only for universally understood actions.
- Display asynchronous work with MUI progress indicators or the branded loading
  mark. Disable repeat submission while an action is pending.
- Use MUI alerts, helper text, status chips, and the existing toast/feedback
  patterns. State what happened and, for errors, how the user can recover.
- Preserve visible keyboard focus and logical tab order. Every form input needs
  an associated label, and every dialog needs an accessible title.
- Respect semantic HTML beneath MUI components. Do not make a non-interactive
  element clickable when a button or link expresses the behavior.
- Animations should be brief and purposeful. New animation must honor
  `prefers-reduced-motion`.

## Floor maps

### Virtual makerspace tour

The **Virtual makerspace tour** link on Home and Workshops opens `/tour`
without requiring a login. Start on **1st floor** and offer **2nd floor**.
Selecting a colored area or a shop button frames that shop. Keep the full
color key below the map and tool list. Each named button refits its shop,
even after panning, and switches floors when necessary. **Show entire floor**
restores the overview.

Use Workshops glyphs with text-only name tooltips and keyboard focus. A
shared marker opens **Choose a tool**. Include unmapped tools in the named
list. Selecting a tool opens a modal above the map. **Close** or Escape
returns to the same shop. A failed photo must leave tool details usable.

The tour always excludes hidden tools and shops, private Notes and outage
notes. Show the public daily photo, description, requester annotation
(shop default when blank), service and reservation status, and separate
checkout and reservation prerequisites. Training plans, Wiki links and
authorized Google Drive folders open in a new tab. Signed-in viewers see
their checkout status and a link to request checkout when applicable.
The request page rechecks eligibility. Only members whose Google Drive
provisioning is complete receive a folder ID.

See [Bounty Tasks](VolunteerCredit.MD#tour-bounties) for guest and member
links. The tour uses local API wrappers for `/api/tour` and
`/api/tour/tools/:id`. Deploy Rails before the full portal bundle.

### Shop Map and Workshops

Shop and tool locations are drawn on a [Leaflet](https://leafletjs.com/) map
(`FloorMap`, used by `ShopLocationMap` and `ShopMapView`) over the floor-plan
SVGs in `app/assets/images/shopFloorPlans` (`floor-B`, `floor-1`, `floor-2`).
The plan is a plain image, so positions are stored as percentages of it and
`floorMapGeometry.ts` is the only place they are converted to map coordinates.

- A shop can span floors: each location has its own floor (defaulting to the
  shop's home floor), and a floor switch appears when more than one applies.
- Editors get a mode toolbar (Select, Add marker, Draw area). Nothing is
  created unless a mode is chosen, so a stray click never drops a marker. In
  Select mode, click an area or marker to choose it and see its details; drag
  the chosen marker to move it, or its red corner points to reshape the area.
  A small dot at the middle of each edge adds a corner when dragged, and
  double-clicking (or right-clicking / long-pressing) a corner removes it; a
  shape always keeps at least three. Each drag saves when released. A marker placed or moved inside an area is
  nested in it automatically (the smallest area containing it); the "Inside"
  field in the form shows and can change this. Everything is also reachable
  from the keyboard through the list under the map, which selects an item.
  Hints and messages sit below the map so changing text never moves it.
- Markers use a fixed set of MUI glyphs (`markerIcons.tsx`, mirrored by
  `Location::ICONS` on the server). A glyph is never the only label: every
  interactive marker has a name as its tooltip and accessible label, and is
  reachable and activatable from the keyboard. Shaded areas are mouse/touch
  targets; the hierarchy list beneath the map names everything on them.
- The map has a fixed height that shrinks on narrow screens
  (`min(420px, 90vw)`), a documented exception to the no-fixed-size guidance
  because a map needs a definite height. The page does not capture the scroll
  wheel; zoom with the +/- buttons, pinch, or double-click.
- In **Workshops** > **Tools**, **Find tool** opens Details at that tool's
  photo gallery for every signed-in member who can see the tool. A mapped
  tool also gets a ring and label on the map. Unmapped tools show **Not on
  the map yet** and still offer **Place on map** to managers. Changes refresh
  Workshops without interrupting map editing. The deep link is
  `/workshops?findTool=<tool-id>`.

- Shop colors are Google Calendar's 11 event colors, so shops can share one.
  The color picker offers every color, marks the ones other shops already use,
  and warns (without blocking) when a shared color is chosen: shops that share
  a color look the same on the maps and in Google Calendar.
- The "find this tool" pulse is disabled under `prefers-reduced-motion`.
- Leaflet's stylesheet is bundled as a string (`asset/source` rule in the
  webpack configs) and injected once, instead of going through the Rails
  stylesheet pipeline.

## Gallery controls

Select a thumbnail, **Previous**, or **Next**, then choose the large
image to enlarge it. **Retry** refreshes the gallery after a failed read.
Managers, board members, admins and eligible checkout approvers can use
**Choose photo**, preview a still JPEG or PNG (10 MiB and 25 megapixels
maximum), then **Upload photo**. A failed upload can be retried. The
management Tools tab also offers **Photos** for the selected tool.

Every photo may appear on the public tool page. Leave people and private
information out. Only admins, board members and the shop's managers can
use **Remove photo** and confirm **Remove**. Slack keeps its private file
and cached public copies may last up to seven days. Rails supplies opaque
photo IDs and enforces both capabilities again for each write. The portal
uses authenticated API requests for photo bytes on web and native clients.

## Open Tickets in Slack

In **Member Portal Settings → Slack**, choose the **Fix Tickets Channel**
with care. If it matches **RM Channel**, one central announcement covers both
destinations. A separate production channel gets an **Open Tickets** canvas.
Everyone there can see titles and descriptions, even for private tickets.
The canvas omits submitter details. Avoid identifying information in free text.

New and reopened tickets appear at the top. Select a title to open the portal
ticket with your existing permissions. Each entry shows shop, tool, status,
creation and update times, then category and description. Edits stay in place.
Resolved, rejected and withdrawn tickets leave the list. Admins can refresh
the whole list under **Jobs → Reservation Canvas Rebuild**.

## Repair ticket photos

After rollout, **Report a problem**, **Add note** and **Change status** offer
**Choose photos**. Each submission accepts up to three still JPEGs or PNGs,
each at most 10 MiB and 25 megapixels. Check the numbered previews and use
**Remove photo** to discard a selection. Keep faces, badges and private text
out of the frame. The central Slack channel can include people who cannot
read the ticket in the portal, even on a private report.

A description is still required for reports. **Add note** accepts photos alone,
including after resolution, without changing status. Written notes must contain
at least two non-whitespace characters and at most 10,000 characters.
Closing, reopening and changing confirmation to **Could not confirm** still
require a written note. A reporter who is also assigned must choose **Respond
as** for notes and photos. Ticket permissions come from Rails.

Open a thumbnail below the description or beside a note to enlarge it.
**Close** or Escape returns to the ticket. Imported Slack photos show the
contributor's name and plain-text caption. Forwarded file links open in Slack
and require separate Slack access. Pending photos refresh while viewing the
ticket. The warning identifies each failed photo by number and gives the
uploader a safe cause when available. Use **Add note** to resubmit that photo.
Valid text, status changes and successful uploads are retained. If all photos
in a photo-only note fail, there is no new note. Photos removed from Slack
storage can become unavailable without removing the rest of the history.

Deploy the matching Rails endpoints, indexes and workers before the portal.
The local [ticket wrapper](../src/api/fixTickets.ts) sends one image per
request and reads private JPEGs with credentials and caching disabled.
For failures before a staging response, it sends a fixed diagnostic code
to the authenticated audit endpoint without image data or exception text.
Ticket photos are separate from tool galleries. No generated client upgrade
is needed for this portal change.

## Checklist for UI changes

Check both modes, a tinted deployment, keyboard navigation, reduced motion,
blocked device storage and the [appearance browser check](../tests/browser/README.md#appearance-and-responsive-layout).

Before considering a UI change complete, confirm that it:

- uses MUI components, typography, spacing, palette roles, and icons where
  possible;
- is usable without color or an icon being the only label;
- works with keyboard navigation and exposes useful accessible names;
- handles loading, empty, success, validation, and failure states;
- fits at mobile and desktop widths without clipped content;
- reuses the existing logo and visual language rather than inventing a parallel
  style; and
- updates this document when deliberately changing the shared standard.

## Checkout training plans and expiration

Tool/group editors include Checkout Training Plan URL; tool editors also offer
Checkouts expire after (Never, 1–5 years). Training plan chips use a separate
browsing context with noopener/noreferrer on request creation, pending requests,
workshops, and existing checkouts. Empty/unsafe URLs produce no link.

My Tool Checkouts includes expired and history filters, Eastern expiration dates,
and a server-authorized Request renewal action. Renewal submits a normal request
and keeps the expired checkout until approval. Expiration is distinct from
revocation and does not offer the reinstatement action.

Server capabilities control Edit expiration and Set checkout expirations. The
individual dialog permits any date or Never and sends the displayed revision;
a conflict displays the error and refreshes data. Bulk management confirms the
tool and current non-revoked count, requires a future Eastern date, and displays
the final affected count. Loading/errors prevent premature submission. Saved
changes refresh roster, catalog/eligibility, and request data.

Admin Jobs offers Checkout Expiration Notices and Checkout expiration advance
notice (days), default 14 and minimum 4. Non-admin viewers do not receive these
controls. Run Now is manual; no schedule is added. Local wrappers handle the
new Rails contracts without a generated-client package release. Deploy Rails
and its expiration index first, then the complete portal bundle.

The Reinstated status filter is limited to the authorized management roster,
which uses the admin endpoint supporting reinstated pairs. My Tool Checkouts
omits it; switching to that view resets an unsupported selection to Active.

## Reader reservation release and history

Abandoned bookings appear immediately in member history and manager terminal lists,
even before their original end. The status is **Abandoned**, with “Released after
no check-in within 15 minutes” and a note that fees are unchanged. Ordinary early
owner logoff is **cancelled**, with its release explanation. Neither terminal state
offers edit/approve/cancel actions or appears in active agendas.

The reservation browser check covers small/medium/large layouts and keyboard tabs.
The shared header logo has an SVG namespace and a shrinkable container so it does
not push the menu beyond a narrow viewport.
## Eventbrite and signup attribution

The optional source question shares a component across password signup, first
provider onboarding and staff member editing. It offers dated events, existing
sources, Other with free text, an explicit decline and Referral from Member.
Event loading failure leaves other answers available and offers Retry; Refresh
event choices recovers a stale selection. Existing event snapshots survive edits.

Resource Managers, Board and Admins see **Events** in the menu and Eventbrite history in the member profile.
The Events, Orders and Attendees tabs filter by event start date in Eastern
time, from today through six calendar months ahead. **From** and **To** accept
one-sided ranges. **Show all dates** clears both. Titles containing Open House
are initially hidden. **Show Open House** and **Hide Open House** toggle those
events independently. Switching tabs retains the filters and starts on page one.
Event titles show each local date once, including dates already written in the
title. Multi-day events show both dates. Orders sort by Eastern event day then
buyer email, and attendees sort by email.
Member profiles open with the member's full linked history.
The staff browser uses Events/Orders/Attendees tabs, labeled filters, responsive
cards, paging, and a details dialog for tickets/attendees. Loading, empty, error/
Retry, invalid, refunded and email-link mismatch states are explicit. Ordinary
members do not fetch imported history. Details use text and existing MUI styling;
no private URLs, credentials or raw API payloads appear in the UI.

The Events tab defaults both Google and Eventbrite on. A linked occurrence appears once
with both badges and the Eventbrite details. Select one source for its own details or
clear both to empty the list. A venue of **silent reminder** on either linked copy hides
that date from staff Events, even with a single source selected. The marker matches the
whole venue after trimming whitespace, ignoring case. Other dates in the series remain eligible.
All-day Google entries show dates through the last included day. Timed entries use Eastern time.

**Create New** accepts an Eastern start and 1–24 whole hours. For a repeated time, select the
first or second occurrence. **Next** places a private hold and opens the details form. Shop
defaults to All. Timing and shop edits refresh scheduling warnings. Enter Summary (title),
Description and Location. Publish becomes available once the hold refresh succeeds for the
current draft, including when it returns warnings. If the refresh fails, use **Retry hold**.
The editor locks its fields while Publish or Save changes is pending. If the request
fails, the fields reopen with the submitted values. Publish confirms the same event and makes it public. Cancel draft
removes the hold. The creator can resume from Create New. If publication already started,
**Retry publication** finishes it using the saved details. After publication, the creator or
an admin can use Edit in event details, including visibility or a confirmed deletion.
**Portal Settings → Jobs → Sync Google Calendar** refreshes stored occurrences. Deploy Rails,
indexes, writer access and the initial sync before releasing this bundle and its wiki instructions.

The generated client 2.11.0 is temporarily a tested local package in `vendor/`
(including the Eventbrite and paid membership contracts).
After npm publication, replace its file dependency with registry version 2.11.0
and regenerate `yarn.lock` before the coordinated release.

## Upcoming Eventbrite channel

Portal Settings → Slack includes Upcoming Events Channel using the existing
editable setting row. Blank restores upcoming-events. The helper explains that
existing messages remain in their original channel. The local settings wrapper
handles the additive field without a generated-client release.

## Header menu groups

The right-hand menu keeps everyday navigation and Logout ahead of a final group,
separated by a divider: Analytics, Audit Log, Billing, Events, Portal Settings.
Use the shared capabilities to hide inaccessible items; Billing also requires its
feature flag. Portal Settings remains admin-only. Hide the final divider when none
of these items is available. Tool Checkouts remains available to all signed-in
members for self-service, regardless of checkout-management capabilities.
Navigation links use MUI MenuItem so arrow-key navigation, focus styling, Escape
and keyboard activation work consistently with the other menu actions.

### Volunteer claim review

After rollout, checkout approvers open **Volunteer** to see submitted tasks for which they cover every prerequisite. A Slack **Review claim** button opens the same decision in Slack. Both interfaces show the claimant and task, offer **Verify**, **Release**, and **Reject**, and require a reason for release or rejection. Staff use the existing Volunteer management screen.
