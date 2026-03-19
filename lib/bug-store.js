import { buildCasesFromDatabase } from "./bugs";

export async function loadBugCases(supabase, bugId = null) {
  let bugsQuery = supabase
    .from("bugs")
    .select(
      "id, case_number, title, summary, description, status, severity, area, environment, customer_impact, reporter_name, owner_profile_id, response_due_at, metadata, created_at, updated_at",
    )
    .order("updated_at", { ascending: false });

  if (bugId) {
    bugsQuery = bugsQuery.eq("id", bugId);
  }

  const { data: bugs, error: bugsError } = await bugsQuery;

  if (bugsError) {
    throw bugsError;
  }

  if (!bugs.length) {
    return [];
  }

  const bugIds = bugs.map((bug) => bug.id);

  const [commentsResponse, attachmentsResponse, eventsResponse, watchersResponse] =
    await Promise.all([
      supabase
        .from("bug_comments")
        .select("id, bug_id, author_profile_id, visibility, body, created_at")
        .in("bug_id", bugIds)
        .order("created_at", { ascending: false }),
      supabase
        .from("bug_attachments")
        .select("id, bug_id, file_name, content_type, created_at")
        .in("bug_id", bugIds)
        .order("created_at", { ascending: false }),
      supabase
        .from("bug_events")
        .select("id, bug_id, event_type, event_label, created_at")
        .in("bug_id", bugIds)
        .order("created_at", { ascending: false }),
      supabase
        .from("bug_watchers")
        .select("bug_id, profile_id")
        .in("bug_id", bugIds),
    ]);

  if (commentsResponse.error) {
    throw commentsResponse.error;
  }

  if (attachmentsResponse.error) {
    throw attachmentsResponse.error;
  }

  if (eventsResponse.error) {
    throw eventsResponse.error;
  }

  if (watchersResponse.error) {
    throw watchersResponse.error;
  }

  return buildCasesFromDatabase({
    bugs,
    comments: commentsResponse.data ?? [],
    attachments: attachmentsResponse.data ?? [],
    events: eventsResponse.data ?? [],
    watchers: watchersResponse.data ?? [],
  });
}

export async function loadBugCaseById(supabase, bugId) {
  const cases = await loadBugCases(supabase, bugId);
  return cases[0] ?? null;
}

export async function insertBugEvent(supabase, eventPayload) {
  const { error } = await supabase.from("bug_events").insert(eventPayload);

  if (error) {
    throw error;
  }
}

export async function touchBugUpdatedAt(supabase, bugId) {
  const { error } = await supabase
    .from("bugs")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", bugId);

  if (error) {
    throw error;
  }
}
