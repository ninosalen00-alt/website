# Verification results

The browser and API tests used local HTTP servers, temporary accounts, local SQLite and disposable PostgreSQL databases and randomly generated test PINs. A separate test verified that a booking and session persisted across a server restart using an isolated SQLite file. No test records were added to the Cloud preview.

| Requested check | Result | What was verified |
| --- | --- | --- |
| 1. Build | Passed | The Vite build and a local Vercel CLI production build succeeded using Node.js 24. The Express server returned the site and API. |
| 2. Accounts | Passed | Signup, duplicate username, wrong password, sign-in, sign-out and revoked client sessions. |
| 3. Submit booking | Passed | All 12 package prices, regular and magnetic options, default zero fee, server validation, Pending status, reference format, newest-first results and printing requests. |
| 4. Admin | Passed with an isolated PIN | Wrong PIN, correct PIN, missing PIN, throttling, 8-hour expiry, lock, counts, filters, search, unread alerts and upcoming event navigation. |
| 5. Live updates | Passed | New-booking alert, mark all read, admin review, copied summary and a client update without reloading. A ₱16,998 package and ₱1,250 fee produced ₱18,248. |
| 6. Receipt | Passed in Chromium | Both roles opened the receipt. Browser print output was one page on A4 and US Letter. Direct PDF download was one page. Text extraction verified the reference, client, option, amount, fee, total, status, travel note and signature name. |
| 7. Video | Passed in phone emulation | Muted inline playback, loop rollover, poster setting, pause and resume, showcase playback, reduced motion and a forced failed video request. |
| 8. Responsive layouts | Passed in Chromium | Welcome, public and private pages, phone menu, sign-in and signup, PIN keypad, dashboard, receipt and video player were checked at 360 × 800. Additional width checks covered 360 through 1920 pixels. |
| 9. Access | Passed | Signed-out requests for private routes were redirected. Unauthorized API calls, forged fields and admin changes were rejected. A second account saw no bookings from the first. |

Two Express instances connected to the same test PostgreSQL database. A booking created through one instance was visible through the other. The test verified that the second account could not see the first account’s booking. A status change, admin note, updated fee, read state and lock propagated across instances. A separate missing-database test confirmed that the serverless handler refuses to use temporary storage.

The local Vercel CLI production build produced a Node.js 24 function and a Vite static site. Chromium exercised the standalone function bundle, static assets and generated routing rules with a local HTTP test harness. The package was also extracted in a clean folder and tested after dependency installation.

Chromium verified the direct PIN screen at `/admin` and the absence of admin and Printing / Piso WiFi links in the footer, mobile menu and desktop account menu. Unreviewed bookings show “Owner to confirm” for the location fee. The amount appears after the owner adds the fee. Package cards, the booking summary, copied text and receipts include the pricing note.

> Prices may go up depending on your event location, to cover fuel and travel. We'll confirm the final total after reviewing your booking. The owner will tell you directly if a location fee applies and how much it adds to your package.

The tests did not use a physical phone or printer. Safari, Firefox, the owner's live PIN and a public production deployment were not tested.
