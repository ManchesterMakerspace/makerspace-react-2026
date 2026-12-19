# Volunteer tasks, events, and credits

This guide explains how members volunteer, how staff verify their work, and how
volunteer credits become membership subscription discounts. Credits are volunteer
points; a credit is not a dollar or a payment-method balance.

Verified against source on **October 4, 2026**:

- React revision `d8f311b8a6d2948e1a49ba82c65ae1fdda6c3330`.
- Rails revision `5789f76b051490c20ad283771b115048ba727662`.

Defaults below describe the code, not the settings of a particular deployment.
Rails links are pinned to the reviewed revision. React links point to source in
this repository. Material differences between portal and Slack behavior are
identified explicitly.

The weekday options, task credit rounding, release of approved one-time tasks,
ordered Home opportunities, creation-limit guidance, and concise validation
errors described below require newer versions of both Rails and React.
The [updated Rails task model](https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/bf9f83452b593fbca208ee8145a670b99edb7564/app/models/volunteer_task.rb)
defines the weekday, rounding, and release rules.
Deploy the matching Rails API before the React bundle. The four corresponding
wiki-page updates remain unpublished in the
[held wiki patch](../../makerspace-rails-2026/docs/wiki-volunteer-weekdays.patch)
until that deployment; they have not changed the live wiki.

The pinned Rails revision includes five-day approval reminders and saved
final-outcome updates. It still uses the older channel labels/defaults and does
not send shop resource managers individual review DMs.

The **proposed notification rollout** below adds shop RM review DMs and direct
review links, renames `slack_channel_admin` to **Members Relations Channel** in
the portal, and changes the absent-setting defaults to `members_relations` for
that key and `resource_managers` for **RM Channel** (`slack_channel_rm`). Sections
marked **After rollout** require deploying the Rails commit containing the
notification and routing changes together with the React review-link handling
and labels. They do not describe behavior already present in the pinned Rails
revision. Explicitly saved nonblank channel settings keep their configured values; saved
reminder receipts keep their original channel.

Claim messages also communicate the monthly processing policy described below.
That policy is followed by volunteer approvers; the application does not schedule
credits for a future month or change the ledger's date calculations.

## Contents

- [Quick answers and navigation](#quick-answers-and-navigation)
- [Permissions and eligibility](#permissions-and-eligibility)
- [Creating and publishing opportunities](#creating-and-publishing-opportunities)
- [Claiming and verifying tasks](#claiming-and-verifying-tasks)
- [Joining and closing events](#joining-and-closing-events)
- [Notification matrix](#notification-matrix)
- [Accumulating and correcting credits](#accumulating-and-correcting-credits)
- [Redeeming credits for membership discounts](#redeeming-credits-for-membership-discounts)
- [Lifetime totals and leaderboard](#lifetime-totals-and-leaderboard)
- [Technical appendix](#technical-appendix)

## Quick answers and navigation

| Question | Current behavior |
| --- | --- |
| Who creates a task or event? | Admins and board members globally; resource managers for their assigned shops. Ordinary members cannot create them. |
| Does creating an event announce it on Slack? | No ordinary event announcement is posted. The event is open immediately, and an existing shop volunteer canvas can be refreshed. |
| Does a task claim need approval? | No. An eligible claim is recorded immediately. Review starts after the claimant submits completion. |
| Who hears about submitted completion? | The configured pending-volunteer channel, default `general`. **After rollout**, eligible RMs assigned to the task's shop also receive one DM per completion submission, with a direct review link; the claimant is excluded from task-review DMs. Tasks without a shop send no RM review DMs. |
| What happens if review waits more than five days? | The reminder job updates one saved channel message as the wait grows. **After rollout**, new reminders use **Members Relations Channel**, default `members_relations`; existing receipts retain their original channel. Events receive one message per event. Approval, denial, or event closure updates a saved message with the outcome and elapsed wait; the proposed update also finalizes cancellation/status edits. |
| How does the claimant hear the decision? | Task verification sends an award DM. A staff release or rejection sends a DM with the reason, if the member has a current linked Slack identity. |
| How does event attendance earn credit? | An authorized staff member closes the event, issuing approved credits to its eligible recorded attendees. There is no individual attendance-approval stage. |
| When should I expect activity credits? | Volunteer approvers apply credits in the month following the activity date: an April task completion is reflected in May credit totals. This is a monthly processing policy followed by approvers, not an automatic scheduling rule. |
| How are points cashed in? | Normal award/approval flows automatically evaluate configured subscription-discount thresholds. There is no member cash-in button. |
| Can points pay shop fees or rent? | No redemption path is implemented for shop fees, rentals, invoices, or cash payouts. The credit-redemption integration applies Braintree subscription discounts. |
| Does redemption reduce lifetime points? | No. It marks credits as used for discounts. Lifetime totals remain, subject to reversals or record deletion. |

Use these entry points:

| Location | What it provides |
| --- | --- |
| Staff **Volunteer** page, `/volunteer` | **Credits**, **Bounty Tasks**, and **Events** tabs. Admins, board members, and RMs can enter; individual actions still require Rails authorization. |
| Direct review links, `/volunteer?task=:id` and `/volunteer?event=:id` | **After rollout**, opens the matching tab and selects the exact task claim (including a child claim) or event after it loads successfully. **Show all** removes the review selectors from the URL and retains the current tab, so switching tabs or reloading preserves the full-list view. Missing/deleted records show a recovery message. Authentication and existing review permissions still apply. These are React routes, not public Rails resources. |
| Your own profile, `/members/:id/volunteer` | Summary, **Open Events**, **My Active Claims**, **Available Bounty Tasks**, and **Credit History**. The Volunteer tab is shown on your own profile, not someone else's profile. |
| **Home**, `/home` | Up to five eligible tasks scheduled for today's weekday, followed by up to five other eligible tasks/events, for members with status `activeMember`. Each group sorts by credit value descending in one list. **Claim Task** and **Join Event** act immediately. See [Member home](member-home.md). |
| **Workshops**, `/workshops` | Shop-specific tasks on the Volunteer tab and upcoming event information. Authorized users can use **Create Bounty Task** to open the staff task form with that shop preselected. |
| Bounty link, `/volunteer/tasks/:id` | Task/bounty details and available claim/completion actions; linked bounties include source-ticket access. |
| Slack, `/volunteer` | Help and subcommands for personal progress, task/event listings, claims, completion submissions, and authorized staff actions. [Command reference](#slack-command-reference) below. |
| Public displays | `/volunteer/bounties` and `/volunteer/leaderboard`; separate from the authenticated React staff page. |

After rollout, changing **Filter by Status** on the staff task or event tab also
leaves the linked-record view and removes the review selectors. The chosen filter
is stored in `taskStatus` or `eventStatus` (`all` for **All**) and restored when
you return to the tab or reload. Selecting **Open** or **Closed** replaces a
previous `eventStatus=all` choice. List navigation also removes the one-time
`createTask=true` flag while retaining the shop selection, so changing filters
does not reopen a closed or successfully submitted workshop task form.

Sources: [staff UI][react-admin], [member UI][react-member],
[profile tabs][react-profile], [routes][react-routing],
[workshops][react-workshops], and [bounty detail][react-bounty].

## Permissions and eligibility

### Staff permissions

An **assigned RM** is a resource manager recorded as a manager of the relevant
shop. An RM role by itself does not authorize managing every shop or a task/event
with no shop. Administrative listings can show records outside an RM's managed
shops; seeing a record does not authorize changing it.

| Action | Admin / board member | Resource manager | Ordinary member |
| --- | --- | --- | --- |
| Create or manage task/event | Any shop or no shop | Assigned shops only | No |
| Move opportunity to another shop or remove its shop | Allowed for ordinary opportunities | Destination must also be assigned; cannot remove shop | No |
| Verify task completion or release a task | Another member's claim in any shop or with no shop | Another member's claim in an assigned shop | No |
| Reject pending task completion | Any pending claim, including own | Any pending claim in an assigned shop, including own | No |
| Add/remove event attendees or close event | Globally | Assigned shop | Only own check-in/removal through self-service |
| Edit task credit value in portal | Yes; positive value, no update maximum | Field is not offered | No |
| Award standalone credit in portal | Another eligible member | Another eligible member; not shop-scoped | No |
| Approve/reject standalone credit | Cannot review a credit awarded to oneself | Same rule; not shop-scoped | No |
| Reverse or delete general credit | Yes; reversal requires a reason | No | No |
| Delete ordinary task/event | Yes | No | No |
| Publish repair-ticket bounty | Global authority; cannot be ticket reporter | Assigned ticket shop; cannot be reporter | No |

For ordinary tasks the API permits an authorized RM to edit credit values even
though the portal hides that field; linked bounty credit changes require admin or
board authority. Portal deletion requires every selected ID to match a loaded
record, with no list request pending or failed. Task delete buttons require
terminal tasks; event delete buttons require closed events. The ordinary delete
API does not enforce those status restrictions. Linked repair bounties cannot
be deleted through that API and have no portal delete action.

Standalone credit review prevents the recipient reviewing their own credit. It
does not require a reviewer different from the person who submitted the manual
award. Repair-report rewards have a stricter independent-review rule described
under [credit sources](#credit-sources).

Sources: [shop authorization][rails-auth], [task administration][rails-admin-tasks],
[event administration][rails-admin-events], [credit administration][rails-admin-credits],
and [portal capabilities][react-permissions].

### Member eligibility

The model's `active_membership_status?` accepts both `activeMember` and `pending`.
That name does not mean all volunteer actions require the same membership status
or an unexpired paid term. **Privileged** below means admin, board member, or RM.
Required checkouts must be current, unrevoked and unsuperseded for every prerequisite.

| Path | Membership and expiration | Prerequisites and other restrictions |
| --- | --- | --- |
| Ordinary task claim, portal or Slack | Exactly `activeMember`; no membership-expiration check | Required checkouts for ordinary members; privileged roles bypass ordinary-task prerequisites. Task must be claimable. |
| Linked repair-bounty claim | Fully active and unexpired | Actual required checkouts for every role; ticket reporter cannot claim; linked ticket must still allow claiming. |
| Task detail page and signed-in tour offers | Claiming from the detail page requires fully active, unexpired membership. Linked-ticket read authority also allows viewing the detail page. | Offers follow the task's checkout and repair restrictions, weekday, cooldown and prior reusable claims. Claiming a multi-use parent opens the new child claim. |
| Submit task completion | Current claimant of a `claimed` task | No new membership/prerequisite test in the completion transition. |
| Verify task through portal API | Claimant must still exist and be `activeMember` or `pending` | Authorized staff different from claimant; task must be pending. |
| Verify task through Slack | Rejects an existing claimant outside those statuses | Same staff/shop/self-review rules; missing-claimant handling differs from portal API. |
| Event check-in or staff addition | `activeMember` or `pending`; no expiration check | Ordinary attendees need prerequisites; privileged attendees bypass them. Open event and no duplicate attendee. |
| Event credit at closure | Attendee still exists and is `activeMember` or `pending` | Closure does not recheck prerequisites or expiration. |
| Standalone manual award | Recipient `activeMember` or `pending` | Cannot award oneself; positive value and description required. |
| Home suggestions | Exactly `activeMember` | Applies opportunity eligibility, plus the recommendation exclusions below. |

Home excludes child tasks, cooling recurring tasks, previously used reusable
tasks, and repeatable/recurring tasks for which the member already has a claimed
or pending child. This is recommendation filtering: the underlying repeatable
claim operation allows simultaneous claims. Home recommends only events dated
**after today** that the member has not joined; same-day and undated events may
still be joined elsewhere.

The task API and Slack do not enforce a one-active-standard-task limit per
member. Each standard task can have one claimant, but a member may hold multiple
different tasks. The profile UI contains a one-task message/check that searches
the claimable feed; claimed tasks are absent from that feed, so this is not a
reliable server-enforced restriction.

Task projections redact hidden shop/tool identifiers and names for viewers
without catalog-management access. Redaction does not remove stored
prerequisites or make an ineligible claim valid.

Sources: [membership status][rails-member], [task model][rails-task],
[event model][rails-event], [member APIs][rails-member-api],
[Home eligibility][rails-home], [linked bounty rules][rails-bounty],
and [detail access][rails-detail] / [capabilities][rails-detail-serializer].

## Creating and publishing opportunities

### Ordinary tasks

On `/volunteer`, open **Bounty Tasks**, choose **Create Task**, enter the title,
description, credit value, task type, and optional shop/checkouts, then submit.
The record is immediately in its selected type/status; no draft or publish step
follows. A workshop's **Create Bounty Task** button opens this form with its shop
preselected.

| Setting | Behavior |
| --- | --- |
| Title and description | Required. |
| Credit value | Defaults to 1. Enter a positive, finite number. The form rounds up to the nearest tenth of a credit (1.21 becomes 1.3 and 1.2 stays 1.2). The rounded value must fit the creation maximum, set by `volunteer_task_max_credit`, then `VOLUNTEER_TASK_MAX_CREDIT`, then 2. The form reads and shows the effective maximum each time it opens. An excessive value displays the maximum and prevents submission. If configuration cannot load, the server checks the value when you save. |
| Shop | Optional for admin/board; must be an assigned shop for an RM. |
| Prerequisite tools | Optional; require a shop, and every selected tool must belong to it. |
| Tool affected | Choose one or more visible physical tools in the selected shop, or leave blank. This associates the work with tools on the tour. Only the prerequisite list sets checkout requirements for claiming and review. A tool can appear in both. Changing shops clears both lists. |
| Recurrence interval | Required positive whole number of days for recurring tasks. Portal starts with 7 days. |
| Day of week | When creating or editing a Reusable, Repeatable, or Recurring task, choose **Any day** (the default) or a single weekday. Recurring tasks also offer **Sunday or Monday**. The task appears and accepts new claims on either selected day in Eastern time once its shared cooldown has elapsed. Existing child claims can be completed and reviewed on any day. Standard tasks and events have no weekday control. |

| Type | What a claim does | Repeat rules |
| --- | --- | --- |
| Standard (`available`) | Changes that task to `claimed` | One member claims it at a time. After verification, staff can release the completed task for another claim. |
| Reusable (`reusable`) | Creates a numbered child claim; parent stays available as a template | Each member may have one claimed, pending, or completed child. A denied/cancelled attempt permits another claim. |
| Repeatable (`repeatable`) | Creates a numbered child claim; parent stays on the board | Repeated and simultaneous claims are permitted. |
| Recurring (`recurring`) | Creates a child and sets the parent's next-available date | Shared cooldown begins at claim, across all members, not at completion. |

Each child copies its parent's title, description, credit value, shop,
prerequisites and current affected tools. Parent edits do not update existing children. Recurring parents
retain status `recurring` during cooldown but disappear from claimable listings.
For example, a **Sunday or Monday** task with a seven-day interval claimed on
Sunday becomes available at midnight Eastern the following Sunday. The Monday
immediately after the claim is still within that cooldown. **Reset Cooldown** clears the
timing fields. Releasing or rejecting a child leaves the cooldown in place.

In the portal, **Edit** is offered for available, claimed, and multi-use parent
statuses. Admin and board members can edit a task's credit value without a
maximum. Edits use the same upward rounding to tenths as creation, and the API
records credit-value changes in the audit log. The generic
ordinary-task API accepts broader lifecycle edits than the portal exposes.
Task and event create/edit forms display the server's validation message,
including the configured maximum when a task creation credit value is too high.
Event credits and privileged task credit edits retain their existing uncapped behavior.

Source: [task model][rails-task], [task administration][rails-admin-tasks],
and [task forms][react-admin].

### Tour bounties

In the [Virtual makerspace tour](user-experience.MD#virtual-makerspace-tour),
**Bounty available** lists current parent tasks explicitly assigned to the
selected tool. Keep the title suitable for public display. Visitors see
titles even with **Require Token** enabled. When protection is off each
title opens the public bounty board. The tour never includes a token.

Signed-in members see only tasks they can open and claim. The detail page
requires active, unexpired membership for ordinary tasks. Weekdays, cooldowns,
prior reusable claims and the linked-ticket rules still apply. **Claim bounty**
opens the individual claim for multi-use tasks so **Submit completion for
verification** acts on that claim. Only repair bounties assign a ticket.

### Ordinary events

On `/volunteer`, open **Events**, choose **Create Event**, fill in the form, and
submit. Title and positive credit value are required; description, date, shop,
and prerequisites are optional. Credits default to 1. Rails does not impose the
ordinary-task creation maximum on event credits. Shop and prerequisite ownership
rules match tasks.

The date is a calendar date, not a scheduled start/end time. A new event is
immediately `open`. The only normal states are `open` and `closed`; there is no
draft, publish, cancellation, or reopen action. Staff may edit metadata even
after closure, but doing so does not change credits already issued.

Source: [event model][rails-event], [event administration][rails-admin-events],
and [event forms][react-admin].

### Slack visibility and canvases

Creating, editing, or deleting an ordinary task/event does **not** post a new
Slack channel announcement, use a tool's `announce_channel`, or DM event
attendees about the change. Applicable controller actions enqueue a refresh of
an existing volunteer canvas for the associated shop, using `shop.slack_channel`.
Reassignment refreshes the old and new shops. A global opportunity has no shop
canvas destination. Portal availability does not wait for Slack delivery.

The canvas shows claimable parent tasks and open events dated today or later.
It omits undated events, child claims, and cooling recurring parents. A claim
refresh can show the just-claimed task struck through. An existing canvas can
be refreshed to show empty lists when opportunities disappear.

The ordinary sync job does not create a missing canvas. The operational
`reservations:rebuild_slack_canvases` task can create one when the shop has a
resolvable Slack channel and at least one qualifying opportunity. It grants
ownership to linked admins, board members, and assigned RMs. See the [jobs
inventory][rails-jobs-doc] for the rebuild procedure and its wider effects.

Slack `/volunteer close` does not enqueue the event canvas refresh that portal
closure enqueues. Rebuilding canvases refreshes stale content.

Sources: [volunteer canvas][rails-canvas], [canvas sync job][rails-canvas-job],
and [canvas rebuild integration][rails-reservation-canvas].

### Repair-ticket bounties

Reporting a repair ticket does not automatically create a volunteer task. An
authorized admin/board member or assigned-shop RM, different from the reporter,
can turn an active ticket into a bounty. This creates an available task, fixes
its shop to the ticket's shop, makes the ticket public read-only, and records the
bounty event. A prior cancelled bounty can be replaced while preserving history.
**Make this a bounty** preselects the ticket's visible catalog tool. Remove
it or select additional tools from the same shop before saving.

Claiming a linked bounty also assigns the claimant to the ticket, allowing
ticket notes and status updates. The reporter cannot claim it, and even
privileged claimants need an active, unexpired membership and actual prerequisite
checkouts. Linked bounty creation has its own `ticket_bounty_max_credit`, default
2, independent of the ordinary-task maximum.

Linked bounty creation DMs the ticket reporter/current assignees and can publish
a broadcast reply in the central ticket thread when central publication is
enabled. Bounty creation alone does not trigger the optional shop/tool
announcement. That separate ticket branch requires announcement consent plus
ticket creation or specified ticket-field changes, and selects the tool announce
channel, then tool users channel, then shop channel. These ticket notifications
do not establish ordinary task/event publication broadcasts.

While an available, claimed, or pending bounty is active, ticket public
visibility is locked. Generic bounty edits are limited to title, description,
credits, prerequisites and affected tools. Only admin/board can change linked credits. Linked
bounties cannot be deleted. A claimed bounty must be released, or pending
completion rejected, before direct cancellation so ticket assignment/access is
cleaned up. Closing/withdrawing the ticket cancels an unclaimed
available bounty; claimed/pending work remains for review. Release/rejection
removes bounty-derived assignment while preserving manual assignment, and ends
cancelled if the ticket is already inactive.

Sources: [ticket service][rails-ticket-service], [ticket policy][rails-ticket-policy],
[bounty lifecycle][rails-bounty], and [ticket delivery][rails-ticket-delivery].

## Claiming and verifying tasks

### Member steps

1. On your own profile's **Volunteer** tab, select a task under **Available
   Bounty Tasks** and choose **Claim Task**. Home and workshop claim buttons use
   the same member API. In Slack, use `/volunteer tasks`, then
   `/volunteer claim 42` for task number 42.
2. Perform the work. The claim appears in **My Active Claims**, including child
   records created by multi-use tasks. Claiming itself creates no credit.
   Ordinary claims send no reviewer notification; linked repair-bounty claims
   also produce ticket assignment messages and participant DMs. Slack
   `/volunteer myclaims` lists these claimed/pending records.
3. Select the claim and choose **Mark Complete**, or use `/volunteer done 42`.
   Only that claim's member can submit completion. It becomes `pending`
   verification and posts the submission to the pending-volunteer channel.
   **After rollout**, assigned shop RMs also receive individual review DMs with
   the claim link; the task claimant is excluded. No shop means no RM DMs.
4. Wait for a volunteer approver to review your activity. Our approvers are unpaid
   volunteers and will review it when they can; thank you for your patience.
   A successful verification creates an approved credit; a release/rejection
   issues no credit. Check **Credit History** as well as Slack.

Claim confirmations, completion guidance, and `/volunteer myclaims` explain
that credits are applied in the **month following the activity date**. For
example, a task completed in April is reflected in the member's May credit
totals. For tasks, the activity date is when the work was completed, not when it
was claimed. Volunteer approvers follow this monthly processing policy; the
software still adds an approved credit to totals when the approver records it.
No activity-month allocation or automatic next-month scheduling was added.

If submitted completion is still pending **more than five elapsed days** after
`completed_at`, the daily reminder job posts to its configured escalation channel
(**Members Relations Channel** after rollout).
The wait starts when completion is submitted, rather than when the task was
claimed. Later runs update the same message with the elapsed whole days. This
reminder does not approve the task or change the next-month processing policy.

```mermaid
stateDiagram-v2
    [*] --> Available: Staff creates standard task
    Available --> Claimed: Eligible member claims
    Claimed --> Pending: Claimant submits completion
    Pending --> Completed: Other authorized staff verifies and awards credit
    Claimed --> Available: Claimant or staff releases with reason
    Pending --> Available: Staff rejects with reason
    Available --> Cancelled: Staff cancels
    Completed --> Available: Staff releases verified task for reuse
```

The diagram shows the ordinary standard workflow. Multi-use claims start as
separate `claimed` children. Releasing/rejecting them makes the child `denied`,
retains the claimant/history, and leaves the parent unchanged. Linked bounties
also apply the ticket rules above.

### Reviewer steps

On `/volunteer` → **Bounty Tasks**, filter for **Pending Verification**, select
the claim, and use **Verify** or **Reject**. For multi-use parents, choose
**View** to manage their individual claims. Admins and board members can review
globally. RMs can review claims in their assigned shops. Within that scope,
staff can reject their own pending submission. Verification and release require
an authorized staff member other than the claimant.

**Verify** changes pending to completed, records the verifier, creates an
approved credit at the claim's value, DMs the claimant, evaluates subscription
discounts, and posts confirmation to the pending-volunteer channel.
If an overdue channel reminder exists, its message is updated in place
with the approval outcome and the total review wait.

Select a **Claimed** task and choose **Release** to clear the active claim.
A standard task returns to **Available**. A child claim becomes **Denied**.
To offer an approved one-time task again, select its **Completed** row and
choose **Release**. The status tooltip reads “Claimed and approved, release
the task to allow future claims”. The task returns to **Available** and the
member keeps the approved credit. Completed child claims stay in the member's
history. Release requires a reason. A staff release sends the reason to the former claimant by DM.
After this rollout, release your own unfinished claim in Slack with `/volunteer release <task#> <reason>`. Use the child number if you hold several claims. The release announcement omits the reason.

Choose **Reject** for a **Pending Verification** submission. Enter a reason,
which is sent to the claimant by DM. A standard task returns to **Available**,
and a child claim becomes **Denied**. Rejection updates an existing overdue
reminder with the denial, reviewer, reason, and elapsed review wait. The notification receipt is
retained if the ordinary task becomes available or is claimed again.

Cancelling/deleting an ordinary task does not automatically reverse an existing
credit. The portal limits cancellation to available/multi-use parents, while
the generic ordinary cancel API accepts broader states. Use the normal review
actions to preserve the intended claim history.
**After rollout**, cancelling a task or changing its status away from pending
through an ordinary staff edit finalizes its saved overdue reminder with the
actual outcome and elapsed wait. A status edit that sets `completed` does not
run the verification/credit-award flow, and its final notice says no credits
were issued by that edit. Deleting the underlying task/event still removes its
stored notification state without finalizing the Slack message; a deleted
record cannot participate in future retry scans.

Slack also provides `/volunteer verify 42`, `/volunteer release 42 reason`, and
`/volunteer reject 42 reason`. For a multi-use parent number, Slack selects a
matching child: an invoker's claimed child for `done`, a pending child for
`verify`, your own unfinished child for `release`, or the oldest applicable child for a staff release/reject. Use the specific
child number when several claims exist.

Sources: [member APIs][rails-member-api], [task transitions][rails-task],
[review controller][rails-admin-tasks], and [Slack commands][rails-slack].

### Reviewing a submitted task after rollout

Use **Review claim** in a Slack completion notice, or open its portal link. Read the task, claimant, tools, credit and submission time. **Verify** awards credit. **Release** frees the claim without credit. **Reject** records a denial. Supply a reason for release or rejection. The portal's **Volunteer** entry opens a scoped list for checkout approvers. A stale link asks you to refresh after the claim changes.

## Joining and closing events

### Member participation

Select an **Open Event** on your profile's Volunteer tab and choose **Check In**,
or use Home's **Join Event**. In Slack, use `/volunteer events`, then
`/volunteer checkin E7`.

Check-in immediately records you as an attendee and attempts a confirmation DM.
It is not an attendance claim awaiting individual approval. Future check-in is
allowed; staff must reconcile actual attendance before closing the event.
Joining alone issues no credits and sends no individual reviewer notification.

The check-in guidance explains the same month-following processing policy:
April event activity is reflected in May credit totals after the volunteer
approver reviews attendance and closes the event. The relevant activity date is
the event's activity date, not the earlier check-in date. Approvers are unpaid
volunteers; please be patient while they review activities when they can.

The portal's event API allows open events dated today, later, or left undated.
It hides/rejects past-dated events. Slack listing/check-in uses open events without
that past-date restriction. Home is narrower and suggests only future-dated
events. These paths all retain their membership/prerequisite checks.

Members can choose **Remove Check-in** while the event is open and its date has
not passed; undated events can also be left. This records a removal audit entry
and sends no self-removal DM. There is no Slack self-removal subcommand.

### Staff reconciliation and closure

On `/volunteer` → **Events**, use **Add Attendee** or **Manage Attendees** to
correct the list while the event is open. Staff can add eligible members after
the event date and remove absent participants. Removal history is retained as
`attendeeRemovals` in event API data; this dialog shows current attendees.
Staff addition sends the check-in DM; removal by someone else sends the member
a DM identifying the remover.

Choose **Close Event**, or use `/volunteer close E7`. Authorized closers are
admin/board globally or an RM for that event's shop. Closure issues one approved
credit at the event's current value to each recorded attendee who still exists
and has status `activeMember` or `pending`. An organizer who attended may receive
their own attendance credit when closing the event; task self-verification
restrictions do not apply to this attendance case.

```mermaid
flowchart LR
    Create[Staff creates open event] --> Join[Members check in]
    Join --> Reconcile[Staff reconciles attendee list]
    Reconcile --> Close[Staff closes event]
    Close --> Credit[Approved credits for eligible attendees]
    Credit --> Notify[Award DMs and discount evaluation]
```

The date passing does not close an event or award credits. Once an open dated
event is **more than five calendar days** past its `event_date`, the daily
reminder job posts one escalation-channel message for the whole event, showing
its age and attendee count. Future runs update that message in place. An
undated event cannot trigger this age-based reminder. Until closure, no
individual event credit is pending for approval.

**After rollout**, the job also sends each eligible assigned shop RM one DM as
soon as a dated open event is ready for closure: its event date is before today
in the application time zone. This DM does not wait for the five-day escalation
threshold and links directly to the event's staff review page. Events without
a shop or date send no RM closure DMs. Joining an event still has no individual
attendance approval stage.

Closure marks the event closed **before** processing attendees. Missing/ineligible
members are skipped; individual failures are reported and later attendees are
still attempted. The event remains closed, and repeating Close Event is blocked.
If someone is missed or credit creation fails, staff must inspect the ledger and
arrange a correction, such as a manual award followed by approval. Closed events
cannot accept attendance edits or be reopened through the normal API. Deleting
an event does not remove or reverse issued credits.

Closing an event updates its existing overdue reminder with the closer and
elapsed days from the event date to closure. The message reports that the event
was closed; it does not guarantee every attendee award succeeded. Removing an
individual attendee does not create an individual approval or denial reminder.

Slack's closure summary reports the stored attendee count, which may exceed the
number of credits actually issued when people were skipped or processing failed.

Sources: [event lifecycle][rails-event], [member check-in APIs][rails-member-api],
[staff event APIs][rails-admin-events], and [Slack closure][rails-slack].

## Notification matrix

**Pending channel** means `volunteer_pending_slack_channel`, default `general`.
**After rollout**, **Members Relations Channel** means `slack_channel_admin`,
default `members_relations`, and **RM Channel** means `slack_channel_rm`, default
`resource_managers`. These are separate from the pending-volunteer channel and
from individual reviewer DMs. The pinned baseline uses the older Admin label
and `general` default for `slack_channel_admin`; saved reminders retain the
conversation ID from their original post.
**Member DM** requires a non-invalidated linked `SlackUser`. **Treasurer** and
**logs** use the configured Slack connector destinations, default `treasurer`
and `interface-logs`. A Slack command's public reply goes to its originating
channel; this is separate from configured channel notifications.

| Trigger | Destination / recipient | Conditions and content |
| --- | --- | --- |
| Ordinary task/event create, edit, delete | Existing shop volunteer canvas | No new channel post or attendee DM. Refresh only when there is a shop; initial canvas creation requires the rebuild path. |
| Ordinary task claim | No staff channel post or member DM | Slack command gives an ephemeral acknowledgment with completion instructions, monthly timing, and unpaid-approver guidance; shop canvas sync can reflect claim. Linked bounty claims additionally use ticket assignment notifications. |
| Unfinished claim older than five hours | Claimant DM on the next daily 08:00 scan | Shows the elapsed time, task number and title, and the done and release commands. Later runs edit that DM. Submission or release closes it. |
| Claimant submits completion | Pending channel and eligible reviewer DMs **after rollout** | The **Review claim** button opens the exact submission in Slack. Shop RMs and checkout approvers covering every prerequisite receive one DM per submission across their roles. Slack also acknowledges privately with monthly timing and unpaid-approver guidance. |
| Task verified | Member DM and pending channel; existing overdue channel message | Credit awarded notice and reviewer confirmation; discount check follows. An existing reminder is updated with approval and elapsed review days. Slack `verify` additionally replies publicly in its originating channel. |
| Claim released | Originating Slack channel, or pending-volunteer channel for DM/portal releases | Announces availability and the task number. A staff release DMs the former claimant the reason. A self-release closes the existing claimant reminder. |
| Completion rejected | Former claimant DM and any existing overdue channel message | The claimant receives the reason. The overdue notice records the denial and elapsed time. The Slack reject command also replies in its originating channel. |
| Standalone credit created in portal | None | Pending credit only; no automatic pending-channel message. Staff must inspect the Credits tab. |
| Standalone credit approved | Recipient DM | Award notice, then discount evaluation. |
| Standalone credit rejected | None | Status changes without a rejection DM. Member can see it in history. |
| `/volunteer award` | Recipient DM and originating channel | Immediate approved one-credit award. |
| Event self-check-in or staff addition | Attendee DM | Confirmation that credit will be issued when event closes, with monthly timing and unpaid-approver guidance. Slack self-check-in also gives an ephemeral acknowledgment. No pending-channel post or reviewer DM. |
| Event self-removal | None | Removal audit entry is retained. |
| Event removal by staff | Removed attendee DM | Identifies remover; no automatic negative credit because event is still open. |
| Dated open event ready for closure | Assigned shop RM DMs **after rollout** | Once per eligible RM per event, starting when event date is before today in the application time zone; includes direct event review link. No shop/date means no RM DM. This is separate from the five-day channel escalation. |
| Event closure | Award DM for each credited attendee; existing overdue channel message | Discount evaluation per award. A saved reminder is updated with closure and elapsed days, without promising all attendee awards succeeded. Slack `close` also posts a public summary. |
| Task completion pending more than five elapsed days | Members Relations Channel **after rollout**, otherwise baseline Admin destination | First post saves its Slack `ts` and channel on the claim. Later runs update that same message with whole days since completion submission. Reviewer DMs are separate and do not repeat on every reminder run. |
| Dated event still open more than five calendar days after event date | Members Relations Channel **after rollout**, otherwise baseline Admin destination | One saved message per event, updated on later runs with age and current title/attendee count. Final text retains the original subject snapshot. No per-attendee reminders and no automatic closure. |
| Pending task cancelled or status edited | Existing overdue channel message **after rollout** | Updates the saved reminder with the actual outcome and elapsed wait. A generic edit to completed explicitly says that the edit did not issue credits. |
| Task/event deleted | No finalization of saved Slack reminder | Stored notification data is removed with the record, so an existing Slack message may remain and cannot be retried by the job. Issued credits are not automatically reversed. |
| Final reminder update failed | Saved original channel | Future reminder runs retry the persisted outcome and closure time, including prior task claims retained in notification history. Approval/denial/closure is not rolled back. |
| Eligible checkout-approver credit | None | Approved 0.25 credit recorded silently; no discount evaluation at that award. |
| General credit reversal | Member DM | Reason and reversal actor. If original was marked used for discount, also requests treasurer review. |
| Subscription discount applied | Member DM and treasurer channel | Billing-cycle discount details. |
| Threshold reached without subscription | Logs channel | No credit-use marking; award DM may include a subscription nudge. |
| Discount error | Logs channel / error reporting | Requires staff follow-up; no guaranteed billing success. |
| Volunteer discount setting changed | Logs and treasurer channels | Audit notice describing old/new discount. |

Repair-ticket bounty/reporter-reward notifications follow ticket routing and
privacy rules in addition to relevant credit notices; consult the [ticket
delivery service][rails-ticket-delivery]. They are not ordinary event broadcasts.

Portal claim confirmations and the personal Volunteer tab show the same timing
and patience guidance. Slack `/volunteer myclaims` includes it even when the
member has no active claims; pending rows say they await volunteer approver review
and do not ask the member to submit completion again. Shared copy lives in
[the React message constants](../src/ui/volunteer/volunteerMessages.ts) and Rails'
`VolunteerCreditMessaging` module. These notices describe the manual monthly
policy; they do not schedule credit issuance.

Credit-award, reversal, and billing messages use editable Google Doc text
templates with checked-in ERB fallbacks. Despite the service name
`EmailTemplate` and the `DOC_*` variables, these volunteer notices are **Slack
messages**, with no email fallback. Task release/rejection and event check-in
notices use inline message text.
Overdue and final-outcome reminders use inline text in
`Service::VolunteerApprovalReminder`; no editable Google Doc template or email
fallback is used for these messages.
Proposed reviewer DMs use inline text in `VolunteerApproverNotification` and
have no email fallback. They require a current linked Slack identity. The
service selects assigned members with role `resource_manager`, excluding the
task claimant and managers whose direct notifications are suppressed (`revoked`
or `suspended`). It rechecks the submission, shop assignment, and suppression
before sending. Membership expiration is not an
additional recipient filter in this implementation.
Admin/board members retain their broader approval authority but do not receive
these RM DMs solely because of their role.

Claimant award/release and event check-in DM helpers do not apply the general direct-notification
suppression rules for revoked/suspended members. A missing/invalidated Slack link prevents that member's
DM. Delivery helpers report failures; a missing DM does not prove a credit was
not recorded. Inspect the ledger before repeating an award.

In Rails test environments `send_slack_message` sends nothing. Unless
`SLACK_ENV` is exactly `production`, its channel posts and DMs are redirected to
the fixed `test_channel` destination. Canvas APIs and slash-command response-URL replies
do not use that redirection, so their behavior differs.

Sources: [task notifications][rails-task], [event notifications][rails-event],
[credit notifications][rails-credit], [Slack commands][rails-slack],
[connector routing][rails-connector], [Slack identities][rails-slack-user],
[template registry][rails-templates], and [email inventory][rails-email-doc].

## Accumulating and correcting credits

### Credit sources

| Source | Value and initial credit status | Review and side effects |
| --- | --- | --- |
| Task verification | Task/child value; `approved` | Authorized verifier different from claimant; award DM and discount evaluation. Submission itself creates no credit. |
| Event closure | Current event value for each eligible attendee; `approved` | Closing manager issues credits; award DM and discount evaluation. |
| Portal **Award Credit** | Any positive value; `pending` | Another eligible member plus required description. Separate approval needed; no creation notice. |
| Slack `/volunteer award @member reason` | Exactly 1; `approved` | Admin/board/RM, not self; award DM, public reply, discount evaluation. |
| Helpful repair-report reward | 1; `pending` nomination | After ticket resolution, reviewer must differ from reporter and nominator. Approval uses generic “Helpful tool report” credit text and normal discount evaluation. |
| Eligible additional checkout approver | 0.25; `approved` | Created when that approver performs a new tool checkout. Silent, without threshold evaluation at creation. |

The checkout credit rewards creating a new tool-use authorization/sign-off for
another member as an eligible additional approver. It does not reward physical
tool borrowing or merely requesting to become an approver. Admin/board and an RM
managing that shop are excluded. An RM assigned as an approver in another shop
can qualify. The credit links to the checkout and has a uniqueness constraint to
prevent duplicate awards. Revoking the checkout silently creates an offsetting
reversal; a previously discounted award can still trigger treasurer review.

Reporter rewards are reviewed through the repair-ticket reward workflow. Their
restricted ticket provenance is not exposed in general credit projections, and
ticket-associated credits are excluded from general staff credit listing and
mutation endpoints. Do not use the ordinary Credits tab to approve them.

### Credit history, approval, and rejection

| Status | Counts in member totals? | Meaning |
| --- | --- | --- |
| `pending` | No | A credit record awaiting review; distinct from a task pending verification, which has no credit yet. |
| `approved` | Yes, positive value | Verified award. Can remain visible after funding a discount. |
| `rejected` | No | Denied credit record. Standalone rejection sends no DM. |
| `reversal` | Yes, negative value | Offsets a prior award while retaining its history. |

For a manual portal award, use `/volunteer` → **Credits** → **Award Credit**,
select the member, enter a positive value and description, and submit. Select
the resulting pending credit and choose **Approve** or **Reject**. Neither
action can be performed by its recipient, but the original submitter can review
someone else's standalone award.

The UI offers approval/rejection for pending credits. The underlying general
API methods do not enforce a pending-only transition, so they should not be
replayed as idempotent review commands. Reapproval can resend notices and
reevaluate discounts.

History shows description, value, creation date, status, task title when linked,
discount-use markers, and reversal details. Task credits store `task_id`. Event
credits identify attendance in a description containing the title and `E#`;
they do not store an `event_id` association.

### Reversal and deletion

Admin/board can select an approved, unreversed credit and choose **Reverse
Credit**, supplying a reason. This preserves the original approved record,
marks it reversed, records actor/time, and creates an equal negative reversal
record linked to the original. The linked member receives a reversal DM.

For example, reversing a 1.5-credit award creates a -1.5 record. The original
and reversal net to zero in lifetime totals. Period totals depend on each
record's own creation date; reversing a previous-year award reduces this year's
net total without rewriting the earlier year's record.

Reversal does not automatically remove a Braintree discount. If the original
was marked used, the treasurer receives a request to review billing manually.
Deleting a general credit instead removes it outright, without creating an
offset or invoking those reversal notices. Deleting a task/event also does not
reverse its credits. Use reversal when an accounting correction needs a
retained audit trail.

Sources: [credit accounting][rails-credit], [manual credit APIs][rails-admin-credits],
[Slack award][rails-slack], [reporter rewards][rails-ticket-service],
[reward policy][rails-ticket-policy], and [checkout credit service][rails-checkout-credit].

## Redeeming credits for membership discounts

### Automatic subscription discount flow

There is no spendable volunteer wallet or member cash-in control. When normal
task/event/manual-award/reporter-reward approval invokes threshold evaluation,
Rails checks eligible calendar-year credits and applies a configured Braintree
subscription discount if the next threshold has been met.

| Requirement or setting | Default / effect |
| --- | --- |
| `volunteer_discount_id` | Blank disables automatic discounts. Select/configure a real Braintree discount to enable them. |
| `volunteer_credits_per_discount` | 8 eligible credits per discount. |
| `volunteer_max_discounts_per_year` | 2 discounts per calendar year. |
| Member subscription ID | Required for gateway application. No subscription means no application. |
| Currently active earned membership | Suppresses application. |
| Credit earned while earned membership was active | Permanently excluded from discount eligibility, even after conversion to paid membership. Still counts in displayed totals and leaderboard. |
| Dollar amount | Braintree discount catalog amount; not a dollars-per-point formula. |

One successful evaluation adds **one billing cycle** of that discount. If the
subscription already has that discount, the service increases its configured
cycle count; otherwise it adds the discount. Multiple earned applications queue
cycles for successive subscription bills. This updates subscription discount
settings rather than paying an existing shop-fee or rental invoice.

Rails selects oldest unmarked eligible approved records and marks whole records
`discount_applied`, with a timestamp, until their values reach the threshold.
It does not split a large credit record. Those markers track discount usage;
they do not subtract the values from lifetime/year/rolling totals.

Sources: [threshold logic][rails-credit], [Braintree application][rails-discount],
and [discount configuration][rails-config-controller].

### Worked examples

Assume a configured subscription discount of **$10 for one billing cycle**,
an eligible paid subscriber, defaults of 8 credits and 2 discounts/year,
one-credit awards approved in sequence, and successful gateway updates. The
$10 amount is illustrative, not a repository default.

| Eligible current-year total | Result |
| --- | --- |
| 7 | No cycle yet; 1 credit short of first threshold. |
| 8 | Eighth approval applies one $10 discount cycle. The total remains 8. |
| 15 | First cycle already earned; 1 credit short of second threshold. |
| 16 | Sixteenth approval adds another $10 cycle. If the first has not run yet, two cycles are queued. Total remains 16. |
| 17 and above | Default annual limit reached; additional credits still accumulate in totals. |

A 0.5-credit award and a 1.5-credit award contribute 2 credits, not two full
discounts. Redeeming the default threshold requires a sum of 8 eligible points,
not eight records. Pending/rejected awards contribute nothing.

Calendar-year thresholds and use counts start again with records created in the
new year. Lifetime history remains. Previous-year points are not carried into
the next year's threshold; a billing cycle already queued in Braintree is not
removed by the year changing.

### Important billing limits and recovery

- **No subscription:** the evaluation leaves points unmarked and reports to
  logs. An award DM can nudge a member who has earned a discount or is at most
  one point short. Subscription creation alone has no implemented catch-up hook;
  a later qualifying award/approval can evaluate accumulated points. There is
  no scheduled redemption reconciliation in this workflow.
- **Earned membership:** credits created during an active earned membership
  retain a permanent exclusion flag. A member can therefore have 8 displayed
  points but fewer than 8 discount-eligible points. Current progress messages
  use general yearly totals, so they can overstate billing progress in this case.
- **Silent checkout awards:** 0.25 checkout credits count in totals and can be
  eligible for later evaluation, but their creation does not run the threshold
  check. Crossing 8 through those awards alone does not immediately apply a cycle.
- **Large awards and catch-up:** each evaluation applies at most one cycle.
  Whole-record marking can overshoot a threshold. The displayed used-discount
  count is the floor of marked approved, unreversed current-year values divided
  by `max(credits_per_discount, 1)`, rather than a separate gateway-success
  ledger. Do not infer the number of successful
  Braintree changes from this counter alone. With defaults, one 16-point award
  can mark all 16 points, queue one cycle, and show two discounts used.
- **Gateway failure:** credits are marked before the gateway update, and failure
  does not automatically roll back the markers. Error/log messages require
  treasurer investigation. A “Discount Applied” badge or progress message alone
  is not a successful Braintree receipt.
- **Reversals:** net totals fall, and reversed awards are excluded from the
  calculated used-discount count. Previously queued gateway discounts are not
  automatically undone. Treasurer review is required for a billing correction.

There is no implemented point-redemption integration with shop fees, rentals,
ordinary invoice checkout, cash withdrawal, or member-to-member transfer. The
current mechanism applies the configured discount to the member's Braintree
subscription. Generic billing can independently accept a catalog discount ID,
including a volunteer-named discount; that is not redemption of accumulated
volunteer credits and does not consult this ledger.

## Lifetime totals and leaderboard

### Personal counters

Each total sums **credit values** for `approved` and `reversal` records. Pending
and rejected records are excluded. A reversed original remains approved and is
offset by its negative reversal; it is not subtracted a second time.

Under the communicated processing policy, approvers record April activity
credits in May. The totals below continue to use record creation dates, not
activity dates; they are not automatically backdated or held until next month.
The monthly guidance is an expectation for manual processing, not a change to
calendar-year, rolling, lifetime, or billing calculations.

| Counter | Included dates | Reset / interpretation |
| --- | --- | --- |
| Lifetime | All record creation dates | Does not reset or decrease when credits fund discounts. Reversals/deletions can reduce it. |
| This year | Creation dates from the beginning of the current calendar year | Calendar-year accounting, not membership-anniversary accounting. Includes reversals created this year. |
| Rolling | Creation dates in the last configured number of days | Default 90 days. Older records leave this display window without being deleted. |
| Pending approval | Count of pending credit records | A record count, not a sum of values; excludes pending task submissions that have no credit yet. |
| Discounts applied | Calculated from marked, approved, unreversed current-year credit values | Billing-use counter with the limits described above; does not reduce lifetime totals. |

Credits earned while an earned membership is active are included in all three
net credit totals and in the leaderboard. Their exclusion concerns billing
eligibility only. The rolling total is currently a display measure; it does not
implement automatic promotional Slack-channel membership.

The profile summary and Slack progress do not separate earned-membership-period
points from billing-eligible points. Administrative analytics uses approved
records without reversal offsets and reports both record counts and values;
its totals can differ from the member's net counters and public leaderboard.

Sources: [credit totals][rails-credit], [summary API][rails-member-api],
and [administrative analytics][rails-analytics].

### Public leaderboard and bounty feeds

`GET /volunteer/leaderboard` renders a standalone HTML display;
`GET /volunteer/leaderboard.json` or a JSON Accept header returns entries.
The leaderboard aggregates net lifetime approved/reversal values, sorts highest
first, omits deleted member records, and assigns sequential ranks. It does not
filter by current membership status. Entries contain `rank`, full member `name`,
and `lifetime_credits` rounded to one decimal. Sorting uses the unrounded totals;
equal displayed scores do not imply a defined tie-break or shared rank.

`volunteer_leaderboard_top` defaults to 10; callers cannot override the count.
The implementation fetches up to three times that number before resolving
members, so many deleted members can leave a shorter result. Empty results are
successful responses.

Both leaderboard and bounty feeds are accessible without a member session
unless optional shared-token protection is enabled. `volunteer_bounty_token_enabled`
falls back to `VOLUNTEER_BOUNTY_TOKEN_ENABLED` and enables protection only for the
exact string `true`. The token setting falls back to `VOLUNTEER_BOUNTY_TOKEN`.
With protection enabled, a missing/empty/incorrect token, or an empty configured
secret, produces 403. Use placeholders in examples rather than actual secrets.

The leaderboard publishes full names and lifetime totals. Choose token protection
and display placement appropriate to that audience. See [Public Volunteer
Resources][rails-public-doc] for formats, filtering, token examples, visibility,
and privacy considerations. Bounties support HTML/JSON/XML; the leaderboard
supports HTML/JSON, not XML.

Sources: [leaderboard controller][rails-leaderboard] and [public-resource
guide][rails-public-doc].

## Technical appendix

### API reference

Member APIs use the authenticated session. React's [volunteer wrapper][react-api]
sends cookies and the `X-XSRF-TOKEN` header for mutations. Path `:id` values are
database IDs, not displayed task/event numbers. Most volunteer serializers expose
camelCase entity fields; summary fields use snake_case. See [entity
types][react-types], [routes][rails-routes], and the pinned [Swagger
specification][rails-swagger] for full contracts. This guide does not add endpoints.

| Group | Endpoints and inputs |
| --- | --- |
| Personal credits | `GET /api/volunteer/credits`; `GET /api/volunteer/summary`. Always current member. |
| Tasks and claims | `GET /api/volunteer/tasks`; `GET /api/volunteer/tasks/my_claims`; `POST /api/volunteer/tasks/:id/claim`; `POST /api/volunteer/tasks/:id/complete`. |
| Task/bounty detail | `GET /api/volunteer/tasks/:id/detail`. Returns task capabilities for the current viewer; supports ordinary tasks as well as linked bounties. |
| Event self-service | `GET /api/volunteer/events`; `POST /api/volunteer/events/:id/checkin`; `DELETE /api/volunteer/events/:id/checkin`. |
| Staff credit list/create | `GET /api/admin/volunteer_credits` with `member_id`, `status`; `POST` with `member_id`, `description`, `credit_value`. Ticket-associated rewards are excluded. |
| Staff credit review/correction | `POST /api/admin/volunteer_credits/:id/approve`, `/reject`, `/reverse` (reverse requires `reason`); `DELETE /api/admin/volunteer_credits/:id`. |
| Staff task list/create/edit | `GET /api/admin/volunteer_tasks` with `status`, `parent_task_id`, `children_only=true`, `parents_only=true`. Use `POST` to create and `PUT`/`PATCH` to `/:id` to edit. Fields include `title`, `description`, `credit_value`, `shop_id`, `status`, `days`, `day_of_week`, `prerequisite_tool_ids` and `affected_tool_ids`. Omit the last field to preserve assignments or send an empty list to clear them. Responses include `affectedToolIds` and `affectedToolNames`. Linked edits are narrower. |
| Staff task actions | `POST /api/admin/volunteer_tasks/:id/complete`, `/cancel`, `/release`, `/reject_pending`, `/reset_cooldown`; release/reject require `reason`. `DELETE /api/admin/volunteer_tasks/:id` for ordinary tasks. |
| Staff events | `GET /api/admin/volunteer_events` with `status`; `GET /:id`; collection `POST`; `PUT`/`PATCH /:id`; `POST /:id/close`, `/add_attendee` with `member_id`; `DELETE /:id/remove_attendee` with `member_id`; `DELETE /:id`. Prefix all `/:id` paths here with `/api/admin/volunteer_events`. |
| Event create/edit fields | `title`, `description`, `credit_value`, `event_date`, `shop_id`, `prerequisite_tool_ids`. No publish/reopen/status field. |
| Repair-ticket integrations | `POST /api/fix_tickets/:id/bounty`; nominate reward with `PUT`/`PATCH /api/fix_tickets/:id` using `nominate_reward: true` while resolving; `POST /api/fix_tickets/:id/reward` with `decision: approve` or `reject`. Ticket capabilities govern access. |
| Analytics | `GET /api/admin/analytics/volunteer_summary`; metrics differ from net member totals. |
| Slack intake | `POST /slack/commands/volunteer`; processes linked-member commands through `SlackVolunteerJob`. |
| Operational jobs | `GET /api/admin/system_configs`; `POST /api/admin/system_configs/run_job` with `key: volunteer_event_reminder` or `reservation_canvas_rebuild`. |
| Public feeds | `GET /volunteer/bounties[.json/.xml]` and `GET /volunteer/leaderboard[.json]`; optional shared token. |

React's admin-list wrapper names its argument `memberId` and currently sends
that name, while Rails filters on `member_id`; direct API callers must use the
Rails parameter. The standard Credits tab does not supply that member filter.

### Slack command reference

Commands require a linked portal member. Task arguments use displayed numbers
(`42` or `#42`); event arguments use `E7`. Use actual Slack mentions when a
command names a member.

| Command | Purpose |
| --- | --- |
| `/volunteer` | Command help. |
| `/volunteer status [@member]` | Own progress; privileged staff may request another member's status. Brackets mean the mention is optional. |
| `/volunteer tasks` | Eligible task listing, capped at 15. |
| `/volunteer claim 42` | Claim a task; confirmation includes completion instructions, monthly timing, and unpaid-approver guidance. |
| `/volunteer done 42` | Submit the claimant's work for verification; acknowledgment includes monthly timing and unpaid-approver guidance. |
| `/volunteer myclaims` | Your active claimed/pending task records, including children, plus monthly timing and unpaid-approver guidance even when empty. |
| `/volunteer events` | List up to ten open events, including past-dated open events. |
| `/volunteer checkin E7` | Join an event; confirmation includes closure, monthly timing, and unpaid-approver guidance. |
| `/volunteer award @member reason` | Staff: award exactly one approved credit. |
| `/volunteer verify 42` | Eligible reviewer: verify another member’s pending task. |
| `/volunteer release 42 reason` | Release your unfinished claim or a claim you manage, with a reason. |
| `/volunteer reject 42 reason` | Eligible reviewer: reject pending completion with a reason. |
| `/volunteer close E7` | Authorized staff: close event and issue attendee credits. |

There are no ordinary task/event creation, event self-removal,
manual-credit rejection, or cash-in subcommands. See [SlackVolunteerJob][rails-slack]
for parent/child selection and response behavior.

### Configuration

Admins can open `/admin/system-settings`: the **Volunteer** tab controls
thresholds, discount selection, counters, and public-feed token settings; the
**Slack** tab controls notification channels; **Jobs** exposes manual job runs.
This React route is admin-only, although the backing system-config APIs permit
admin/board access. See [settings UI][react-settings] and [capabilities][react-permissions].

These are portal `SystemConfig` keys unless an actual environment fallback is
listed. Seed comments mentioning older discount/channel environment variables
do not establish runtime support. Discount amount is read from Braintree;
`volunteer_discount_amount` in the seed script is not used by current redemption.

| Key | Runtime default / fallback | Purpose |
| --- | --- | --- |
| `volunteer_pending_slack_channel` | `general` | Task completion submission and verification notices. |
| `slack_channel_admin` | `members_relations` **after rollout**; pinned baseline `general` | Members Relations Channel for new overdue task/event approval reminders. Saved-message updates retain their original destination. |
| `slack_channel_rm` | `resource_managers` **after rollout**; pinned baseline `members_relations` | RM Channel for channel-based resource manager notifications, separate from assigned shop reviewer DMs. |
| `volunteer_task_max_credit` | `VOLUNTEER_TASK_MAX_CREDIT`, then `2.0` | Ordinary task creation maximum, not update maximum. |
| `ticket_bounty_max_credit` | `2` | Linked repair-bounty creation maximum. |
| `volunteer_credits_per_discount` | `8` | Eligible points per subscription discount. |
| `volunteer_max_discounts_per_year` | `2` | Annual discount cap. |
| `volunteer_discount_id` | Blank | Selected Braintree discount; blank disables redemption. |
| `volunteer_rolling_days` | `90` | Rolling counter window. |
| `volunteer_leaderboard_top` | `10` | Maximum public leaderboard entries. |
| `volunteer_bounty_token_enabled` | `VOLUNTEER_BOUNTY_TOKEN_ENABLED`, then `false` | Shared public-feed protection; exact `true` enables it. |
| `volunteer_bounty_token` | `VOLUNTEER_BOUNTY_TOKEN`, then empty | Public-feed shared secret. |
| `slack_channel_treasurer` | `treasurer` | Successful discounts and manual billing-review notices. |
| `slack_channel_logs` | `interface-logs` | Missing subscriptions, discount errors, and configuration audit notices. |
| `slack_channel_tickets` | `SLACK_TICKETS_CHANNEL`; otherwise disabled | Central ticket/bounty publication. An explicitly saved blank disables it. |

After rollout, Members Relations and RM Channel defaults apply when settings are
absent **or blank**. The pending, treasurer, and logs defaults apply only when
absent; an explicitly saved empty string does not select those defaults.
Volunteer canvases require a resolvable `Shop.slack_channel`, with no fallback.

Slack connection, production/test routing, Braintree credentials, and Google
template access use the normal [environment inventory][rails-env-doc]. Template
configuration is covered below. Do not infer discount/channel environment
fallbacks from obsolete seed comments.

Sources: [credit settings][rails-credit], [task maximum][rails-task],
[portal settings controller][rails-config-controller], [Slack connector][rails-connector],
and [seed defaults][rails-seeds].

### Collections, jobs, and templates

| Component | Stored information / work |
| --- | --- |
| `volunteer_tasks` | Parent/child tasks, displayed numbers, shop, prerequisites, affected tools, claim and verification state, cooldown, optional linked ticket, private overdue-reminder receipt and notification history. Proposed rollout also stores per-submission/per-reviewer DM state in `approver_notifications` and claimant DM receipts in `claimant_reminders`. |
| `volunteer_events` | Displayed event number, date, attendees/removals, shop/prerequisites, open/closed state and closer, private overdue-reminder receipt and notification history. Proposed rollout also stores per-event/per-RM DM state in `approver_notifications`. |
| `volunteer_credits` | Recipient/issuer, value/status, task or restricted ticket/checkout provenance, discount-use markers, earned-membership exclusion, reversal history. |
| `VolunteerSlackCanvasSyncJob` | Refreshes an existing shop volunteer canvas; does not provision a missing canvas. |
| `reservations:rebuild_slack_canvases` | Operational rebuild also processes volunteer canvases and can provision qualifying missing canvases. |
| `VolunteerEventReminderJob` | Daily 08:00 schedule template; updates claimant DMs for unfinished work older than five hours; posts or updates channel reminders for task completions/events waiting more than five days and retries saved final updates. **After rollout**, retries failed task-review DMs and sends/retries dated-event closure DMs independently of the five-day escalation. Exposed as `volunteer_event_reminder` in admin system-config job listing/run action. |
| `Service::VolunteerApprovalReminder` | Saves Slack message receipts, updates waiting-day counts in place, and finalizes or retries approval/denial/event-closure messages. |
| `VolunteerApproverNotification` | **After rollout**, sends shop RMs and eligible all-tool approvers one task-submission DM per recipient, and assigned RMs one event-closure-review DM, tracks a five-minute sending lease and Slack receipt, and retries failures through the reminder job. |
| `SlackVolunteerJob` | Processes slash-command requests asynchronously. |

The `config/schedule.rb` entry is an intended schedule; the repository does not
install or activate Whenever. An external scheduler must invoke the job. 08:00
follows that scheduler's time configuration. The [job keys][rails-system-config]
and [run controller][rails-config-controller] expose its manual admin action.

The job selects `pending` tasks with `completed_at` strictly earlier than five
elapsed 24-hour days ago, and open events whose `event_date` is strictly earlier
than today's date minus five days. Claimed tasks, undated events, and standalone
pending credits do not trigger new reminders. Displayed durations are whole
days, and a final message freezes the duration at the recorded closure time.

The private `approval_notification` hash first saves `started_at` and the
subject intent, then records Slack's `ts`, returned channel, and
`destination_mode` (`production` or `test`) after a successful post
acknowledgment. Final `outcome`, `closed_at`, and `finalized` record the outcome
and delivery state. An outcome snapshot can exist without a `ts`; that alone
does not create a final Slack post. A late in-flight post can attach its receipt
to the saved outcome and be updated with the final text.

The returned conversation ID is reused even if the escalation channel configuration
changes. Posts still use normal `test_channel` redirection outside production;
saved messages are edited only in their original destination mode. A mode
mismatch is reported and retained for retry in the intended environment. On an
ordinary task's later claim or submission, a prior intent or receipt is retained
in `approval_notification_history`; failed final updates can still be retried
without replacing the later claim's message. Conditional writes guard receipt
updates during concurrent reviews; competing posts retain the first registered
message and attempt to delete duplicates. These fields are not exposed by
task/event APIs, and no new collection is introduced.

After rollout, `approver_notifications` separately tracks reviewer DMs by task
completion-submission timestamp or event and manager ID. Successful receipts
are not sent again; failed deliveries and sending leases older than five
minutes are retried by later job runs. Missing Slack links are skipped and can
receive a DM after linking. Newly assigned managers can receive their first DM
on a later scan while the activity remains ready for review. Tasks without a
shop and events without a shop/date do not send these DMs.
An accepted Slack post whose receipt cannot be saved keeps its sending lease
and is reported as uncertain. A later expired-lease retry or a worker crash
between Slack acceptance and receipt persistence can produce a duplicate DM;
the once-per-recipient behavior depends on a durable successful receipt.

Absolute reviewer links use `ShortUrl.base_url` and `APP_DOMAIN`; this background
workflow has no request host to fall back to. A missing, blank, or invalid
domain prevents DM delivery and leaves it retryable. These URLs use the
authenticated React `/volunteer` page and do not create shortcode records or
change endpoint access. Deploy the paired Rails notification and React
selection changes before treating reviewer DMs as available.

Reminder delivery failures are reported per record and do not stop later
reminders. Future job runs retry saved final updates even after rejection has
returned a task to available or the event has closed. A successful scan does
not prove every message was delivered. No reminder automatically approves a
task, closes an event, or changes when credits are recorded.

Volunteer text-template variables map as follows:

| Environment variable | Template / message |
| --- | --- |
| `DOC_VOLUNTEER_CREDIT_AWARDED_ID` | `volunteer_credit_awarded`: approved award DM. |
| `DOC_VOLUNTEER_CREDIT_DISCOUNT_PROGRESS_ID` | `volunteer_credit_discount_progress`: subscription progress nudge. |
| `DOC_VOLUNTEER_CREDIT_DISCOUNT_EARNED_ID` | `volunteer_credit_discount_earned`: earned-discount subscription nudge. |
| `DOC_VOLUNTEER_CREDIT_REVERSED_ID` | `volunteer_credit_reversed`: reversal DM. |
| `DOC_VOLUNTEER_BRAINTREE_REVIEW_ID` | `volunteer_braintree_review`: treasurer correction request. |
| `DOC_VOLUNTEER_DISCOUNT_APPLIED_MEMBER_ID` | `volunteer_discount_applied_member`: member billing-success DM. |
| `DOC_VOLUNTEER_DISCOUNT_APPLIED_ADMIN_ID` | `volunteer_discount_applied_admin`: treasurer billing-success notice. |
| `DOC_VOLUNTEER_DISCOUNT_NO_SUBSCRIPTION_ID` | `volunteer_discount_no_subscription`: logs notice. |
| `DOC_VOLUNTEER_DISCOUNT_ERROR_ID` | `volunteer_discount_error`: logs error notice. |

The template service uses valid cached Google-export text and refreshes it as
needed. Missing/invalid/inaccessible templates fall back to the matching checked-in
text ERB template and report relevant failures. These variables select message
content, not an email-delivery channel. See [template registry][rails-templates]
and [email inventory][rails-email-doc]. See [MongoDB collections][rails-collections-doc]
for indexes and the unique checkout-credit constraint.

### Operational troubleshooting

| Symptom | What staff should inspect |
| --- | --- |
| New event did not appear as a channel announcement | Ordinary creation sends no announcement. Check portal eligibility and an existing shop canvas; provision/rebuild canvas if needed. |
| No reviewer DM after a member claims or finishes work | Claiming alone sends no reviewer notice. Before notification rollout, submitted completion goes only to the pending channel. After rollout, check task's pending status, shop assignment, assigned RMs or approvers covering all prerequisite tools, linked Slack identities, and per-recipient receipt/error state. The task claimant is excluded. |
| No award/rejection DM | Check current linked Slack identity, message routing, and error reports. Standalone credit rejection intentionally sends no DM. Inspect history before repeating a mutation. |
| Event attendee has no credit | Confirm event closed, attendee was recorded, current status was eligible at closure, and no per-attendee failure occurred. Correct the ledger through authorized manual review. |
| Past event is missing from member profile but still open in staff/Slack | Portal date filtering differs. Staff must reconcile and close it explicitly. |
| No overdue reminder, or it still shows pending after review | Check the five-day threshold, task completion/event date, configured escalation channel, Slack permissions, and error reports. Saved `ts`/channel and final delivery state support retry on the next reminder run. Confirm the saved `destination_mode` matches the intended Slack environment; the job's success status alone does not prove delivery. |
| Credits reached threshold without a discount | Check configured discount ID, subscription ID, earned-membership flag/status, annual use count, award path, and gateway result. |
| Credit badge says Discount Applied but bill has no discount | Check Braintree directly and logs; markers precede gateway update and are not automatically rolled back on failure. |
| Reversed credit still affects subscription billing | Treasurer must review queued Braintree cycles manually. Ledger reversal does not automatically change the gateway. |
| Leaderboard differs from analytics | Compare net lifetime approved/reversal values against analytics' approved-only metrics and period filters. |

Legacy `volunteering:update_activity`, `volunteering:evaluate_requirements`, and
`volunteering:evaluate_eligibility` maintain membership snapshots and a Google
Sheet's eligibility/requirements. They do not award MongoDB task/event credits
or redeem them, and they are not scheduled in the reviewed `config/schedule.rb`.
See the [jobs inventory][rails-jobs-doc] and [legacy tasks][rails-legacy].

### Evidence and maintenance

This document reflects implementation, including the portal/Slack differences
above. Relevant existing tests cover [task transitions][rails-task-spec],
[event closure][rails-event-spec], [credit accounting][rails-credit-spec],
[member/manual APIs][rails-volunteer-spec], [task authorization][rails-task-auth-spec],
[event authorization][rails-event-auth-spec], [Slack authorization][rails-slack-auth-spec],
[canvas behavior][rails-canvas-spec], [event reminders][rails-reminder-spec],
[checkout credits][rails-checkout-credit-spec], and [repair-ticket behavior][rails-ticket-spec].
React has [task credit-edit tests][react-credit-edit-spec] and browser scenarios
for [task/event flow][react-volunteer-e2e] and [credit review/reversal][react-credit-e2e].

When behavior changes, update this guide and the applicable Rails operational/API
documentation under its repository instructions. The documentation addition
itself changes no application behavior, API contract, collections, jobs,
environment dependencies, or Swagger specification.

[react-admin]: ../src/ui/volunteer/AdminVolunteerPage.tsx
[react-member]: ../src/ui/volunteer/MemberVolunteerTab.tsx
[react-profile]: ../src/ui/member/MemberDetail.tsx
[react-routing]: ../src/app/PrivateRouting.tsx
[react-permissions]: ../src/app/permissions.ts
[react-workshops]: ../src/ui/workshops/WorkshopsPage.tsx
[react-bounty]: ../src/ui/fixTickets/FixBountyPage.tsx
[react-api]: ../src/api/volunteer.ts
[react-types]: ../src/app/entities/volunteer.ts
[react-settings]: ../src/ui/settings/MemberPortalSettings.tsx
[react-credit-edit-spec]: ../tests/unit/ui/volunteer/taskCreditEdit.spec.tsx
[react-volunteer-e2e]: ../tests/e2e/suites/12_volunteer.spec.ts
[react-credit-e2e]: ../tests/e2e/suites/13_volunteer_credits.spec.ts
[rails-auth]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/services/volunteer_administration_authorization.rb
[rails-admin-tasks]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/controllers/admin/volunteer_tasks_controller.rb
[rails-admin-events]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/controllers/admin/volunteer_events_controller.rb
[rails-admin-credits]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/controllers/admin/volunteer_credits_controller.rb
[rails-member]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/models/member.rb
[rails-task]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/models/volunteer_task.rb
[rails-event]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/models/volunteer_event.rb
[rails-credit]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/models/volunteer_credit.rb
[rails-member-api]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/controllers/volunteer_controller.rb
[rails-home]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/services/member_home.rb
[rails-bounty]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/models/concerns/fix_ticket_bounty.rb
[rails-detail]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/controllers/fix_bounties_controller.rb
[rails-detail-serializer]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/serializers/fix_bounty_serializer.rb
[rails-ticket-service]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/services/fix_ticket_service.rb
[rails-ticket-policy]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/services/fix_ticket_policy.rb
[rails-ticket-delivery]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/services/fix_ticket_delivery.rb
[rails-canvas]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/services/service/volunteer_slack_canvas.rb
[rails-canvas-job]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/jobs/volunteer_slack_canvas_sync_job.rb
[rails-reservation-canvas]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/services/service/reservation_slack_canvas.rb
[rails-slack]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/jobs/slack_volunteer_job.rb
[rails-connector]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/lib/service/slack_connector.rb
[rails-slack-user]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/models/slack_user.rb
[rails-templates]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/lib/service/email_template.rb
[rails-checkout-credit]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/services/checkout_approver_credit.rb
[rails-discount]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/models/braintree_service/volunteer_discount.rb
[rails-config-controller]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/controllers/admin/system_configs_controller.rb
[rails-analytics]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/controllers/admin/analytics_controller.rb
[rails-leaderboard]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/controllers/volunteer/leaderboard_controller.rb
[rails-routes]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/config/routes.rb
[rails-swagger]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/swagger/v1/swagger.json
[rails-seeds]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/db/seeds/volunteer_system_configs.rb
[rails-system-config]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/app/models/system_config.rb
[rails-legacy]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/lib/tasks/volunteering.rake
[rails-public-doc]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/docs/volunteer-public-resources.MD
[rails-jobs-doc]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/docs/jobs-tasks-services.MD
[rails-email-doc]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/docs/email.MD
[rails-env-doc]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/docs/environment-vars.MD
[rails-collections-doc]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/docs/mongodb-collections.MD
[rails-task-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/models/volunteer_task_spec.rb
[rails-event-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/models/volunteer_event_spec.rb
[rails-credit-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/models/volunteer_credit_spec.rb
[rails-volunteer-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/requests/volunteer_spec.rb
[rails-task-auth-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/api/volunteer_tasks_authorization_spec.rb
[rails-event-auth-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/api/volunteer_events_authorization_spec.rb
[rails-slack-auth-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/jobs/slack_volunteer_authorization_spec.rb
[rails-canvas-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/services/volunteer_slack_canvas_spec.rb
[rails-reminder-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/jobs/volunteer_event_reminder_job_spec.rb
[rails-checkout-credit-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/services/checkout_approver_credit_spec.rb
[rails-ticket-spec]: https://github.com/ManchesterMakerspace/makerspace-rails-2026/blob/5789f76b051490c20ad283771b115048ba727662/spec/services/fix_ticket_service_spec.rb
