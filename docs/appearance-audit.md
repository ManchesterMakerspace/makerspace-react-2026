# Portal appearance and design review

The [design foundation](user-experience.MD#design-foundation) applies to the
public portal, the member and staff tools, installed web app and Capacitor
WebView. The inventory below groups the findings by the shared code that
controls them. A change to a shared component applies to all its callers.

## Corrections by surface

| Area and source | Issue found | Correction and regression check |
| --- | --- | --- |
| [Portal shell](../src/app/App.tsx), [header](../src/ui/common/Header.tsx), [footer](../src/ui/common/Footer.tsx) | One light theme, fixed logo colors, different main landmarks by route, and limited space for account names | One main landmark and 12 px gutters, a wrapping identity row, keyboard-accessible Appearance beside Help, named controls, and a monochrome screen mark in dark mode. Check long names and the TOTP gate with the member menu hidden. |
| [Theme](../src/app/theme.ts), [global styles](../src/app/BaseStyles.tsx), [status colors](../src/ui/common/statusColors.ts) | Body, links, overlays, role badges, alerts and SCSS depended on light surfaces or white text | Derive values from the effective mode. Pair filled tones with their contrast text. Test every hue, the neutral fallback, inactive controls, focus, selected options, and hover. |
| [Public landing](../src/pages/registration/LandingPage.tsx), [auth](../src/ui/auth), [maintenance](../src/ui/common/MaintenancePage.tsx), [loading](../src/components/AppLoading) | Excess minimum widths, duplicate logo background, slow loading animation, clickable visibility glyphs and fixed provider button colors | Use full-width mobile grids and one shared logo source. Keep provider marks intact. Verify password toggles and reduced motion. |
| [Catalog](../src/pages/registration/MembershipOptions), [signup](../src/pages/registration/SignUpWorkflow) | Different breakpoints and duplicated step controls could hide or duplicate actions. Promotion shadows and feedback relied on fixed colors. | One card or table view at a time, consistent plan links and one set of controls. Check at 899 and 900 px. The feedback surface supports keyboard dismissal and focus return. |
| [Payment methods](../src/pages/registration/PaymentMethods), [checkout](../src/ui/checkout), [Turnstile](../src/components/Turnstile) | Nested interactive headers, remote card sprite, mixed light and dark field colors, and live provider state at risk on mode changes | Shared radio choices, independent actions, local card swatches and text fallbacks. Preserve mounted provider frames and live challenges. Follow the [provider color rules](user-experience.MD#icons-and-imagery). |
| [Forms](../src/components/Form/inputs), [member search](../src/ui/common/AsyncSelect.tsx), [tables](../src/ui/common/table), [details](../src/ui/common/DetailView.tsx) | Unlinked labels, unthemed menus and borders, wide action rows, clipped tabs and unlabeled selection controls | Associate labels, use theme-aware options, wrap actions, and allow local keyboard scrolling. Verify selection with a keyboard, including in a dialog. |
| [Members](../src/ui/member), [settings](../src/ui/settings), [audit log](../src/ui/auditLog), [portal settings](../src/ui/admin/MemberPortalSettings.tsx) | Gray text, yellow badges, pale headers and small save icons assumed a white page. Some actions used browser prompts or clickable text. | Use semantic text and surface colors, medium edit actions, a real expansion button and [confirmation dialogs](../src/ui/common/ConfirmDialog.tsx). Check cancellation, route changes, long email IDs and setup secrets. |
| [Member documents](../src/ui/documents), [QR](../src/ui/common/QrCodeModal.tsx), [print preview](../src/ui/common/CheckoutRequiredSheetModal.tsx), [rental labels](../src/ui/admin/rentals) | Fixed signature bitmap width and fixed-coordinate enrollment SVGs could exceed the viewport. Global inversion would change printed output. | Fit and redraw strokes on resize. Preserve QR view boxes and white space. Themed controls surround light previews. Compare a downloaded sheet with its preview and scan the QR at phone width. |
| [Billing](../src/ui/billing), [invoices](../src/ui/invoice), [transactions](../src/ui/transactions), [subscriptions](../src/ui/subscriptions), [shop fees](../src/ui/shopFees), [earned memberships](../src/ui/earnedMemberships) | Filters and fieldsets lacked usable labels, radio names conflicted, and some actions used ambiguous styling or ordering | Associate filter controls and legends, use independent radio groups, and distinguish destructive actions. Verify error recovery and cancellation without a write. |
| [Analytics](../src/ui/admin/AnalyticsChart.tsx), [space usage](../src/ui/admin/SpaceUsageTab.tsx) | Fixed chart colors, default tooltip surfaces, narrow stat columns and values available only through charts | Theme axes, tooltip, series and legend. Use responsive cards and expandable data tables. Check loading, a failed read, Retry and a year change. |
| [Workshops](../src/ui/workshops), [checkouts](../src/ui/toolCheckouts), [tour](../src/ui/tour), [photos](../src/ui/common/ToolPhotos.tsx) | Leaflet chrome and map labels assumed light backgrounds. Calendar and marker colors have fixed meaning. | Theme controls around the light drawing canvas. Keep marker identity, outlines and textual labels. Preserve original photos and selected shop state. |
| [Reservations](../src/ui/reservations), [rentals](../src/ui/rentals), [rental spaces](../src/ui/rentalSpots), [volunteer](../src/ui/volunteer), [tickets](../src/ui/fixTickets) | Overlapping bookings, crowded filters, wide tables and inconsistent loading or confirmation states | Give overlapping events separate lanes, wrap controls, provide local table scrolling, and distinguish progress and errors from empty results. |
| [Cards](../src/ui/accessCards), [fob issuance](../src/ui/fobIssuance), [native startup](../src/native/main.ts) | Literal red warnings and a light launch page could contradict the selected appearance | Use semantic error text. Apply the device choice before remote config, including on Retry. Verify on a physical reader and both device platforms. |

## Rollout and acceptance

1. Deploy the companion Rails runtime configuration, HTML shell, PWA files and
   complete web build together. The optional public hue needs no account
   migration or generated client release. Existing installs may retain old
   launch artwork until the platform refreshes it. Allow the service worker
   to activate through its normal lifecycle.
2. Rebuild and sync the Capacitor apps against the intended HTTPS origin.
   Follow [mobile acceptance](nfc-mobile.md#appearance-at-startup). The
   [deployment tint](user-experience.MD#deployment-tint-and-launch) is optional.
3. Run [appearance checks](../tests/browser/README.md#appearance-and-responsive-layout)
   and [Rails-backed scenarios](local-e2e.md) with disposable fixtures. Verify
   live sandbox payment, identity verification, offline launch, camera, and
   hardware paths separately. A mocked provider cannot establish device or
   external service behavior.
4. Release the held WikiPages changes when the matching screens are deployed.
