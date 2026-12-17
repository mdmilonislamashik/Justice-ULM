# Justice ULM: Production Readiness Checklist

This checklist is the release gate for PR #2. Do not merge or deploy the new frontend until every required external setup item and browser test is complete.

## 1. Copyright scanning
- In Supabase Edge Function Secrets, set `ACRCLOUD_ACCESS_KEY` and `ACRCLOUD_ACCESS_SECRET` for small Identify samples.
- For media at or above 5 MB, create an ACRCloud File Scanning container and set `ACRCLOUD_API_TOKEN`, `ACRCLOUD_FS_CONTAINER_ID`, and `ACRCLOUD_FS_REGION`.
- Keep the regional Host optional unless the ACRCloud account requires a custom endpoint.
- Open Admin > Copyright Scanner and confirm both Identify and File Scanning status are ready. Small files use Identify; larger files use the File Scanning queue.
- Identify API samples are limited to 5,000,000 bytes. The app now queues larger media through the File Scanning API using a short-lived secure media URL, with a maximum file size below 500 MB. The large-file route remains unavailable until its API token and container ID are configured.
- The current integration scans media uploaded to Justice ULM; it does not crawl every video or audio item on the internet and does not yet scan external platform URLs. Do not describe an audio fingerprint match as proof of copyright ownership. Admin review and rights evidence are still required.

## 2. Google Drive storage
- Confirm Google Cloud OAuth consent-screen publishing status. If it remains External / Testing, refresh tokens for Drive scopes can expire after seven days.
- Complete any required OAuth verification before opening the app to all users.
- Reconnect both Drive accounts after changing OAuth publishing status, then confirm Storage Manager shows connected accounts with no errors.
- New posts and Reels use resumable Google Drive upload. Legacy Supabase objects remain until individually migrated or safely retained.

## 3. Advertising revenue
- Choose the receiving method: bank, bKash Merchant, Nagad Merchant, or another supported provider.
- Enter verified official receiving instructions in Admin > Ad Approval Dashboard.
- Do not accept advertiser payments until the receiving account details have been independently verified.
- The current billing model is fixed-fee, prepaid News Feed sponsorship with manual payment-reference verification. No automatic gateway or CPM/CPC billing is connected.

## 4. Creator monetization and payouts
- Confirm creator eligibility, KYC review, minimum withdrawal (BDT 500), and Admin Finance access using a separate Creator account.
- Current payouts are manual bank/MFS transfers. Admin records the payout transaction reference after sending money.
- Automatic payouts require a merchant/provider account and API credentials stored in Supabase Secrets, not in chat or source code.
- Enter a verified revenue batch only after real advertising revenue has been received.

## 5. Security settings
- Enable Supabase Auth leaked-password protection in the project Auth security settings.
- Keep service-only tables without client RLS policies inaccessible to anon/authenticated roles.
- The RLS visibility tests cover owner access, public access, blocked-user denial, locked-profile denial, and accepted-friend access.
- Do not change the `post-media` bucket visibility before the new frontend is live.

## 6. One-time legacy media migration
- The Storage Manager action is disabled on Preview and the Edge Function rejects Preview origins.
- After the final frontend release is live on `https://justice-ulm.vercel.app`, open Admin > Storage Manager.
- Confirm the action copies legacy profile avatars to `profile-avatars`, verifies all legacy post media records, then changes `post-media` to a private bucket.
- If any avatar or post-media mapping check fails, the action aborts without changing bucket visibility.
- After the migration, test public posts, private/follower posts, shared posts, Creator Dashboard media, and Admin review media.

## 7. Browser QA and release
- Test with two separate accounts: one Admin and one Creator/ordinary user.
- Verify sign-in, profile privacy, blocks, posts, shared posts, Reels upload/playback, Drive upload, reports/moderation, Creator Wallet, withdrawal review, and sponsored ad flow.
- Use test records only. Preview uses the production Supabase project; avoid real payments and irreversible actions.
- Review the latest GitHub Actions build and Vercel Preview.
- Keep PR #2 Draft and unmerged until the owner approves the final release.
- Main and the development branch have automatic Vercel deployments disabled. Final Production deployment must be a deliberate manual action.
