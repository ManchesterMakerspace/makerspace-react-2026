# Member home

`/home` is the authenticated member landing page. Anonymous visits go to login
with the complete Home path, query, and fragment preserved. The Rails catch-all
serves the React shell; personal data comes from authenticated APIs.

## Arrival and navigation

After root/default login or session restoration, regular members go to `/home`.
Pending regular members go to `/home?newMember=true`. Admins, board members, and
resource managers retain their profile landing. Everyone can use the Home menu
entry, which opens plain `/home`. Explicit destinations and required TOTP setup
take precedence over these defaults, including across provider callbacks.
Home includes an Account Settings link to `/members/:id/settings`. The dropdown
omits Account Settings and Personal Information; for members with billing access,
Payment Methods appears directly below Subscriptions.

New signup completion, including choosing no membership, goes to
`/home?newMember=true`. The signup workflow captures this intent before agreement
signing and shares the completion destination with the membership and payment
steps. Existing-member membership changes continue to their profile.
Signing a rental agreement returns to the profile's Dues tab at
`/members/:id/dues`, where the member can pay the new rental invoice. Declining
an agreement returns to `/members/:id/rentals`.

Only the exact query value `newMember=true` displays the Welcome banner and
onboarding paragraph. Plain Home shows membership coverage, status, and
expiration. Paid membership awaiting its start is labeled “Awaiting activation”;
other absent expiration dates are “Not set”. Household roles, subscriptions,
active earned memberships, and prepaid terms are distinguished.

## Member Orientation

Admins set **Member Orientation** in **Portal Settings → Templates**. Clearing the URL restores the server default. Home uses the optional `memberOrientationUrl` from `GET /api/home`. With no URL the original welcome text remains.

Successful signup (including choosing no membership) marks the navigation to Welcome so “in-person orientation” is linked. Login, refresh and history navigation do not qualify as signup. On return visits only members awaiting activation (`paidPendingStart`) see the link, either in the Welcome paragraph or as **Member Orientation** beside the tour link on ordinary Home.

## Data and actions

**Virtual makerspace tour** opens the public `/tour` page. The link appears to
the right of **Get started with Slack** and wraps on small screens. It stays
available on welcome Home and when Slack has no link. Workshops has the same
link at the top. The tour starts on the first floor and lets visitors select
a shop, then a tool. See [Floor maps](user-experience.MD#floor-maps).

`GET /api/home` returns the current member, confirmed Slack acceptance and the
New Members channel link, up to ten eligible safety checkouts, and up to ten
eligible volunteer tasks/events in the ordering below. This response
is private and must not be cached. It never accepts a different member selector.
Home and invoices load independently and expose their own retry actions.

Immediately above **Open unpaid invoices**, **🎁 Gift Certificates** uses
`giftCertificates.canPurchase` and `giftCertificates.canRedeem` from that
same response. **Buy a gift certificate** links to `/gift-certificates#buy`.
**Redeem a gift certificate** links to `/gift-certificates#redeem`. The
heading for the chosen action receives focus after eligibility loads. If
neither action is available, or Home data is unavailable, omit the section.
The member's profile still provides access to existing purchases during
a sales pause.

Slack guidance shows the email-invitation reminder until the member has a valid
linked Slack ID and current-email provisioning records confirm acceptance.
Accepted members see an HTTPS link based on the existing New Members channel
setting and workspace ID. Missing link configuration displays an unavailable
message. Viewing Home does not send invitations or perform provisioning.

The checkout list respects member status, expiration, all prerequisites, existing
checkout records, open requests, and tool/shop visibility and service status.
Orientation sorts first, followed by names alphabetically. Tool annotations
override shop annotations and appear inline. “Request Safety Checkout” opens the
existing request page, which revalidates eligibility before submission. Returning
to Home or refocusing the tab refreshes the recommendations.

For members with status `activeMember`, **Available Volunteer Opportunities**
appears above safety checkouts when recommendations exist. The server returns
up to five eligible multi-use tasks assigned to today's weekday in Eastern time,
then up to five other eligible tasks/events. Each group sorts by credit value
descending, with title and ID breaking ties. These appear in one flat list without
an extra divider; matching-weekday tasks beyond the first five do not reappear
in the second group. Tasks assigned to another weekday are hidden and cannot be
claimed that day. The server applies the existing task and
event claim rules (including prerequisite checkouts and linked repair-bounty
restrictions). It excludes child tasks, recurring tasks in cooldown, reusable
tasks already claimed/completed, and repeatable/recurring tasks the member already
has claimed or pending. Completed repeatable tasks can be recommended again.
Events must be open, dated after today, and not already joined by the member;
undated, same-day, and past events are omitted from Home. Hidden shop names remain
redacted. Task descriptions, credit values, shop names and event dates are shown.
**Claim Task** uses the existing member task claim API; **Join Event** uses the
existing event check-in API. These actions revalidate eligibility and refresh Home
after success. Claim failures show an inline error and allow retry. Loading Home
does not claim anything or send notifications. Other statuses and empty results
omit the section.

Invoices always use the self-service `GET /api/invoices?settled=false&pastDue=true`
endpoint, including for staff. Only due/overdue unpaid invoices appear; upcoming
invoices are excluded by the server before sorting and pagination. Results are
ordered by due date ascending and paginated.
Manual invoices use the existing cart/checkout flow; automatic invoices link to
subscription settings. Payment controls follow the existing billing permission.
The details dialog is read-only on Home.

The signup Postal Code field accepts US ZIP (`#####`) or ZIP+4 (`#####-####`).
It preserves leading zeros, filters nonnumeric characters, inserts the ZIP+4
hyphen automatically, and blocks submission of incomplete codes.
The signup Phone Number field remains optional and accepts only ASCII digits,
`+`, `-`, `(`, `)`, and spaces. Other characters are filtered from typed or pasted
input. The shared password strength checker treats a password containing the
member's full email address as guessable, even with extra characters before or
after it; comparison ignores case. Guessable passwords receive a weak score and
are blocked by password form validation.

## Delivery and checks

Deploy the additive Rails API before the React bundle. No data migration or new
environment variable is needed. Rails request/service/API specs cover privacy,
eligibility and Slack states; React tests cover content, navigation, signup
completion and invoice actions. The browser check uses mocked APIs and verifies
320/600/900/1280 px layouts and keyboard operation. Follow the shared
[user-experience standard](user-experience.MD).
