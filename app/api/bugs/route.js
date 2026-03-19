import { NextResponse } from "next/server";
import { createInsertPayload, mapDatabaseBugToCase } from "../../../lib/bugs";
import { insertBugEvent, loadBugCases } from "../../../lib/bug-store";
import { getSupabaseAdmin, hasSupabaseServerEnv } from "../../../lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!hasSupabaseServerEnv()) {
    return NextResponse.json(
      { error: "Supabase environment variables are missing." },
      { status: 503 },
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const cases = await loadBugCases(supabase);
    return NextResponse.json({ cases, source: "supabase" });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to load bugs from Supabase.",
        details: error.message,
      },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  if (!hasSupabaseServerEnv()) {
    return NextResponse.json(
      { error: "Supabase environment variables are missing." },
      { status: 503 },
    );
  }

  try {
    const payload = await request.json();
    const title = String(payload.title || "").trim();
    const reporter = String(payload.reporter || "").trim();
    const summary = String(payload.summary || "").trim();

    if (!title || !reporter || !summary) {
      return NextResponse.json(
        { error: "Title, reporter, and summary are required." },
        { status: 400 },
      );
    }

    const supabase = getSupabaseAdmin();
    const insertPayload = createInsertPayload(payload);

    const { data: bug, error: insertError } = await supabase
      .from("bugs")
      .insert(insertPayload)
      .select(
        "id, case_number, title, summary, description, status, severity, area, environment, customer_impact, reporter_name, owner_profile_id, response_due_at, metadata, created_at, updated_at",
      )
      .single();

    if (insertError) {
      throw insertError;
    }

    const eventPayload = {
      bug_id: bug.id,
      event_type: "created",
      event_label: `Case logged by ${reporter}.`,
      details: { source: "bug-ops-console" },
    };

    await insertBugEvent(supabase, eventPayload);

    const createdCase = mapDatabaseBugToCase(bug, {
      attachments: [],
      comments: [],
      events: [
        {
          id: `${bug.id}-created`,
          bug_id: bug.id,
          event_type: "created",
          event_label: eventPayload.event_label,
          created_at: bug.created_at,
        },
      ],
      watchers: [],
    });

    return NextResponse.json({ case: createdCase }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to save the bug to Supabase.",
        details: error.message,
      },
      { status: 500 },
    );
  }
}
