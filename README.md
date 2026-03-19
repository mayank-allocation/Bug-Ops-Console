# Bug Ops Console

Next.js proof-of-concept for tracking tech bugs with:

- inbox view with search, status filters, severity filters, and sorting
- detailed case view with reproduction notes, attachments, SLA metadata, and activity
- case actions for close/reopen and status progression
- note capture and quick bug intake form

## Backend planning

Supabase backend planning artifacts are included here:

- `docs/backend-plan.md`
- `supabase/migrations/0001_bug_ops_console.sql`

## Run locally

Install dependencies if needed:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Then open `http://localhost:3000`.

## Supabase

The app now attempts to read and write bugs through Next.js API routes backed by Supabase.

Add local environment variables in `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

If the Supabase connection fails, the UI falls back to mock data for browsing, but writes like `Log Bug` will only succeed when the database call succeeds.
