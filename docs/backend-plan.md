# Supabase Backend Plan

## Goal

Move the current in-memory bug tracker into Supabase so the app can persist:

- bug records
- current state and severity
- notes and customer-visible updates
- attachments
- watchers
- timeline events

The backend should stay simple enough for a proof of concept, but clean enough to extend into a real internal operations tool.

## Recommended Stack

- `Next.js App Router` for UI and mutation entry points
- `Supabase Postgres` for relational storage
- `Supabase Auth` for internal users
- `Supabase Storage` for screenshots and logs
- `Supabase Realtime` later for live inbox/detail updates

## Core Backend Model

### 1. `profiles`

Internal users of the tool, keyed to `auth.users`.

Use for:

- assignees
- note authors
- watchers
- future role-based access

### 2. `bugs`

Primary bug/case record.

Holds:

- case number
- title, summary, description
- status
- severity
- area
- environment
- reporter metadata
- owner
- SLA / response timing
- metadata for future integrations

### 3. `bug_comments`

Stores notes and updates.

Supports:

- internal notes
- customer-visible updates
- threaded timeline rendering in detail view

### 4. `bug_attachments`

References files stored in the `bug-attachments` Supabase bucket.

Use for:

- screenshots
- logs
- videos
- exported traces

### 5. `bug_watchers`

Many-to-many link between bugs and internal users.

Use for:

- notification targets
- inbox subscriptions
- team visibility

### 6. `bug_events`

Append-only audit/timeline layer for non-comment events.

Use for:

- case created
- status changed
- severity changed
- owner changed
- attachment added
- reopened / closed

This keeps the current `bugs.status` as the source of truth, while still preserving history for the UI timeline.

## State Model

Recommended v1 lifecycle:

- `open`
- `in_progress`
- `blocked`
- `closed`

Rules:

- `bugs.status` stores the current state
- every state change should also write one `bug_events` record
- `closed_at` should be populated when a bug moves to `closed`
- reopening a bug should clear `closed_at`

## API / Mutation Plan

Use server-side Supabase clients in Next.js for mutations. Do not let the browser write directly to every table at first.

Recommended mutation surface:

- `createBug`
- `updateBugStatus`
- `updateBugSeverity`
- `assignBugOwner`
- `addBugComment`
- `addBugWatcher`
- `uploadBugAttachment`

Recommended query surface:

- `listBugs`
- `getBugDetail`
- `listBugComments`
- `listBugEvents`

## Suggested Next.js Integration

Add these files when implementation starts:

- `lib/supabase/client.js`
- `lib/supabase/server.js`
- `app/actions/bugs.js`
- `app/api/bugs/route.js`

Recommended flow:

1. Load bug inbox data on the server.
2. Send filters to Supabase query builders.
3. Use server actions or route handlers for state changes.
4. Write to `bugs` plus `bug_events` in the same mutation.
5. Revalidate the inbox/detail route after each mutation.

## Security / RLS

For the proof of concept:

- authenticated users can read all bug data
- authenticated users can insert and update bug data
- direct delete access is disabled

For production:

- restrict writes by role (`triage`, `engineer`, `admin`)
- restrict attachment reads if logs contain sensitive data
- add team-based scoping if multiple organizations share one instance

## Storage Plan

Use one private bucket:

- `bug-attachments`

Store file metadata in `bug_attachments`, not only in Storage.

That lets the app keep:

- original file name
- MIME type
- uploader
- linked bug
- upload time

## Query Patterns Needed by the Current UI

### Inbox

Needs:

- filter by `status`
- filter by `severity`
- filter by `area`
- sort by `updated_at`
- basic text search over title, summary, reporter, owner

### Detail View

Needs:

- bug record
- comment list
- event list
- attachments
- watchers
- owner profile

## Recommended Delivery Phases

### Phase 1

- create schema
- enable RLS
- seed database with current mock data
- replace local state reads with Supabase reads

### Phase 2

- wire create/update/comment mutations
- write `bug_events` for every user action
- upload attachments into Storage

### Phase 3

- auth-based ownership
- realtime subscriptions
- notifications
- reporting dashboards

## Environment Variables

Add these when implementation starts:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

Notes:

- keep `SUPABASE_SERVICE_ROLE_KEY` server-only
- prefer anon key + RLS for normal UI reads/writes
- only use the service role for admin jobs or migration tooling

## Repo Artifacts Added

- `docs/backend-plan.md`: architecture and rollout plan
- `supabase/migrations/0001_bug_ops_console.sql`: starter schema for Supabase

## Recommended Next Step

Implement Phase 1 first:

1. create the Supabase project
2. run the migration
3. add the Next.js Supabase clients
4. replace `lib/seed-cases.js` with database queries
