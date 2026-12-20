> **Paused for this release:** the cloud feature is disabled in code and removed from navigation. Do not apply these setup instructions until the feature is approved and re-enabled. Use local backup files in the meantime.

# Cloud backup setup

KAROBAR IQ works offline with IndexedDB. Supabase provides an optional private, versioned copy of a real business (including financial records and attached documents). It does not replace the local database or provide live multi-device collaboration.

## 1. Prepare Supabase

1. Open the Supabase project linked to Vercel.
2. Open **SQL Editor**, create a new query, paste the entire contents of [workspace.sql](../supabase/workspace.sql), and click **Run**. This creates the backup table, owner-only policies and revision guard. The script can be run again without dropping backup rows.
3. In **Authentication**, enable email/password sign-in. Set the Site URL to your production URL, and allow the production app's `/cloud` URL as a redirect. Add exact preview or localhost redirect URLs when testing them. Confirm accounts by email if enabled.

## 2. Connect Vercel

The existing integration variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are supported directly. An alternative is `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Use only a public anon or publishable key: never expose a database password, secret key or service-role key. No Groq key needs changing.

Apply variables to the required deployment environments and redeploy. Prefer separate Supabase projects for preview/development and production. If they share a project, use separate test accounts; do not restore or overwrite production records for testing.

## 3. Use the app

- Choose **Create new business**, or open **Cloud backup** from the welcome screen to restore an existing business. Demo businesses are not uploaded.
- Sign in or create an account, confirm your email if required, and choose **Save to cloud**.
- Optionally turn on automatic backup after a successful save or restore. While the app is open, changes are backed up shortly after saving locally. It pauses on errors or conflicts; records stay on the device.
- To use a second device, sign in to the same account and choose **Restore cloud copy**. A local file backup is downloaded before replacing existing records. Do not work on the same business in two devices at once: a stale revision cannot overwrite a newer backup.
- Sign out to turn automatic backup off. Signing out does not delete this device's local data. On shared devices, do not leave sensitive local records behind.

## 4. Check deployment

Use a dedicated test account: create a real business, save, add a product, enable automatic backup, verify the cloud save changes, then restore in a fresh browser. Check that another account cannot read the first account's records. Check offline operation. The backup limit is 15 MB; download a local backup if it is too large. Retain periodic local exports. There is one backup per account, not version history or shared staff access.

If the page says the cloud table is missing, run step 1. If it says cloud is not set up, check that public variables were present at build time and redeploy. If a conflict occurs, download a local backup before restoring the newer copy.
