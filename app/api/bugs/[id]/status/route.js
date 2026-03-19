import { NextResponse } from "next/server";
import { getDbStatus, getUiStatus } from "../../../../../lib/bugs";
import { insertBugEvent, loadBugCaseById } from "../../../../../lib/bug-store";
import { getSupabaseAdmin, hasSupabaseServerEnv } from "../../../../../lib/supabase/server";

export async function PATCH(request, { params }) {
  if (!hasSupabaseServerEnv()) {
    return NextResponse.json(
      { error: "Supabase environment variables are missing." },
      { status: 503 },
    );
  }

  try {
    const { id } = await params;
    const payload = await request.json();
    const nextStatus = String(payload.status || "");

    if (!nextStatus) {
      return NextResponse.json({ error: "Status is required." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const dbStatus = getDbStatus(nextStatus);
    const isClosed = dbStatus === "closed";

    const { error: updateError } = await supabase
      .from("bugs")
      .update({
        status: dbStatus,
        closed_at: isClosed ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (updateError) {
      throw updateError;
    }

    await insertBugEvent(supabase, {
      bug_id: id,
      event_type: isClosed ? "closed" : "status_changed",
      event_label: isClosed
        ? "Case closed from the console."
        : `Status changed to ${getUiStatus(dbStatus)}.`,
      to_value: dbStatus,
    });

    const updatedCase = await loadBugCaseById(supabase, id);

    if (!updatedCase) {
      return NextResponse.json({ error: "Bug not found." }, { status: 404 });
    }

    return NextResponse.json({ case: updatedCase });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to update the bug status in Supabase.",
        details: error.message,
      },
      { status: 500 },
    );
  }
}
