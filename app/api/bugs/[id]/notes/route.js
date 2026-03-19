import { NextResponse } from "next/server";
import { insertBugEvent, loadBugCaseById, touchBugUpdatedAt } from "../../../../../lib/bug-store";
import { getSupabaseAdmin, hasSupabaseServerEnv } from "../../../../../lib/supabase/server";

export async function POST(request, { params }) {
  if (!hasSupabaseServerEnv()) {
    return NextResponse.json(
      { error: "Supabase environment variables are missing." },
      { status: 503 },
    );
  }

  try {
    const { id } = await params;
    const payload = await request.json();
    const body = String(payload.body || "").trim();
    const kind = payload.kind === "public" ? "public" : "internal";

    if (!body) {
      return NextResponse.json({ error: "Note body is required." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error: insertError } = await supabase.from("bug_comments").insert({
      bug_id: id,
      visibility: kind,
      body,
    });

    if (insertError) {
      throw insertError;
    }

    await insertBugEvent(supabase, {
      bug_id: id,
      event_type: "comment_added",
      event_label: kind === "public" ? "Customer-facing note saved." : "Internal note saved.",
      details: { visibility: kind },
    });

    await touchBugUpdatedAt(supabase, id);

    const updatedCase = await loadBugCaseById(supabase, id);

    if (!updatedCase) {
      return NextResponse.json({ error: "Bug not found." }, { status: 404 });
    }

    return NextResponse.json({ case: updatedCase }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to save the note to Supabase.",
        details: error.message,
      },
      { status: 500 },
    );
  }
}
