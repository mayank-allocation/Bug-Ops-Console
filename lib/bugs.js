import { seedCases } from "./seed-cases";

const dbToUiStatusMap = {
  open: "Open",
  in_progress: "In Progress",
  blocked: "Blocked",
  closed: "Closed",
};

const uiToDbStatusMap = {
  Open: "open",
  "In Progress": "in_progress",
  Blocked: "blocked",
  Closed: "closed",
};

const severityToSlaHours = {
  1: 1,
  2: 2,
  3: 6,
  4: 12,
};

export function getSeedCases() {
  return seedCases.map((bugCase) => ({
    ...structuredClone(bugCase),
    caseNumber: String(bugCase.caseNumber ?? bugCase.id),
  }));
}

export function getDbStatus(status) {
  return uiToDbStatusMap[status] ?? "open";
}

export function getUiStatus(status) {
  return dbToUiStatusMap[status] ?? "Open";
}

export function getResponseDueAt(severity, createdAt = new Date()) {
  const startTime = new Date(createdAt).getTime();
  const hours = severityToSlaHours[Number(severity)] ?? 6;
  return new Date(startTime + hours * 60 * 60 * 1000).toISOString();
}

export function getResponseDueHours(responseDueAt, severity, status) {
  if (getUiStatus(status) === "Closed" || status === "Closed") {
    return 0;
  }

  if (!responseDueAt) {
    return severityToSlaHours[Number(severity)] ?? 6;
  }

  const diffHours = (new Date(responseDueAt).getTime() - Date.now()) / (60 * 60 * 1000);
  return Math.max(0, Number(diffHours.toFixed(1)));
}

export function buildCasesFromDatabase({ attachments, bugs, comments, events, watchers }) {
  const commentsByBug = groupByBugId(comments);
  const attachmentsByBug = groupByBugId(attachments);
  const eventsByBug = groupByBugId(events);
  const watchersByBug = groupByBugId(watchers);

  return bugs.map((bug) =>
    mapDatabaseBugToCase(bug, {
      attachments: attachmentsByBug.get(bug.id) ?? [],
      comments: commentsByBug.get(bug.id) ?? [],
      events: eventsByBug.get(bug.id) ?? [],
      watchers: watchersByBug.get(bug.id) ?? [],
    }),
  );
}

export function mapDatabaseBugToCase(bug, collections) {
  const notes = collections.comments
    .slice()
    .sort((first, second) => new Date(second.created_at) - new Date(first.created_at))
    .map((comment) => ({
      id: comment.id,
      author: getCommentAuthor(comment),
      kind: comment.visibility === "public" ? "public" : "internal",
      createdAt: comment.created_at,
      body: comment.body,
    }));

  const timeline = collections.events
    .slice()
    .sort((first, second) => new Date(second.created_at) - new Date(first.created_at))
    .map((event) => ({
      id: event.id,
      type: event.event_type,
      text: event.event_label,
      createdAt: event.created_at,
    }));

  return {
    id: bug.id,
    caseNumber: String(bug.case_number ?? String(bug.id).slice(0, 8)),
    title: bug.title,
    summary: bug.summary,
    description: splitDescription(bug.description || bug.summary),
    status: getUiStatus(bug.status),
    severity: bug.severity,
    area: bug.area,
    environment: formatEnvironment(bug.environment),
    reporter: bug.reporter_name,
    owner: getOwnerLabel(bug),
    customerImpact: bug.customer_impact || "Pending triage",
    openedAt: bug.created_at,
    updatedAt: bug.updated_at,
    responseDueHours: getResponseDueHours(bug.response_due_at, bug.severity, bug.status),
    comments: notes.length,
    attachments: collections.attachments.map((attachment) => ({
      id: attachment.id,
      name: attachment.file_name,
      label: getAttachmentLabel(attachment.content_type),
    })),
    repro: getReproList(bug.metadata),
    notes,
    timeline: timeline.length
      ? timeline
      : [
          {
            id: `${bug.id}-created`,
            type: "created",
            text: `Case logged by ${bug.reporter_name}.`,
            createdAt: bug.created_at,
          },
        ],
    watchers: getWatcherLabels(collections.watchers, bug.metadata),
  };
}

export function createInsertPayload(formState) {
  const createdAt = new Date().toISOString();

  return {
    title: formState.title.trim(),
    summary: formState.summary.trim(),
    description: formState.summary.trim(),
    status: "open",
    severity: Number(formState.severity),
    area: formState.area,
    environment: formState.environment.toLowerCase(),
    customer_impact: "Pending triage",
    reporter_name: formState.reporter.trim(),
    source: "bug-ops-console",
    response_due_at: getResponseDueAt(formState.severity, createdAt),
    metadata: {
      repro: ["Reproduction steps still needed."],
      watchers: ["Support"],
    },
  };
}

function groupByBugId(items) {
  const groupedItems = new Map();

  items.forEach((item) => {
    const key = item.bug_id;
    const currentItems = groupedItems.get(key) ?? [];
    currentItems.push(item);
    groupedItems.set(key, currentItems);
  });

  return groupedItems;
}

function splitDescription(value) {
  return String(value)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function formatEnvironment(value) {
  const normalized = String(value || "production").toLowerCase();
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function getOwnerLabel(bug) {
  if (bug.owner_profile_id) {
    return "Assigned";
  }

  return "Unassigned";
}

function getCommentAuthor(comment) {
  if (comment.author_label) {
    return comment.author_label;
  }

  if (comment.author_profile_id) {
    return `user-${String(comment.author_profile_id).slice(0, 8)}`;
  }

  return "ops-console";
}

function getAttachmentLabel(contentType) {
  if (String(contentType || "").startsWith("image/")) {
    return "Open image";
  }

  if (String(contentType || "").startsWith("video/")) {
    return "Open recording";
  }

  return "Open attachment";
}

function getReproList(metadata) {
  if (metadata && Array.isArray(metadata.repro) && metadata.repro.length) {
    return metadata.repro;
  }

  return ["Reproduction steps still needed."];
}

function getWatcherLabels(watchers, metadata) {
  const metadataWatchers =
    metadata && Array.isArray(metadata.watchers) ? metadata.watchers.filter(Boolean) : [];

  if (metadataWatchers.length) {
    return metadataWatchers;
  }

  if (watchers.length) {
    return watchers.map((watcher) => watcher.profile_id || "Watcher");
  }

  return ["Support"];
}
