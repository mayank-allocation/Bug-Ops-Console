"use client";

import { useEffect, useState } from "react";
import { getSeedCases } from "../lib/bugs";

const statusTabs = ["All", "Open", "In Progress", "Blocked", "Closed"];

function createInitialCases() {
  return getSeedCases();
}

function createInitialForm() {
  return {
    title: "",
    severity: "3",
    area: "Teams",
    environment: "Production",
    reporter: "ops-intake",
    summary: "",
  };
}

export default function BugOpsConsole() {
  const [cases, setCases] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("All");
  const [severityFilter, setSeverityFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("updated-desc");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formState, setFormState] = useState(createInitialForm);
  const [noteDraft, setNoteDraft] = useState("");
  const [internalOnly, setInternalOnly] = useState(true);
  const [isHydrated, setIsHydrated] = useState(false);
  const [dataSource, setDataSource] = useState("loading");
  const [systemMessage, setSystemMessage] = useState("Loading bugs from Supabase...");
  const [isSubmittingCase, setIsSubmittingCase] = useState(false);
  const [isMutatingCase, setIsMutatingCase] = useState(false);

  const selectedCase = cases.find((bugCase) => bugCase.id === selectedId) ?? null;
  const filteredCases = getFilteredCases(cases, {
    statusFilter,
    severityFilter,
    search,
    sort,
  });
  const stats = getStats(cases);
  const timelineItems = selectedCase ? getTimelineItems(selectedCase) : [];

  useEffect(() => {
    setIsHydrated(true);

    const syncFromHash = () => {
      setSelectedId(getSelectedIdFromHash());
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsModalOpen(false);
      }
    };

    syncFromHash();
    void loadCases();
    window.addEventListener("hashchange", syncFromHash);
    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("hashchange", syncFromHash);
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    setNoteDraft("");
    setInternalOnly(true);
  }, [selectedId]);

  useEffect(() => {
    if (selectedId && !selectedCase) {
      setSelectedId(null);
      updateLocationHash(null);
    }
  }, [selectedCase, selectedId]);

  function openCase(caseId) {
    setSelectedId(caseId);
    updateLocationHash(caseId);
  }

  async function loadCases(preferredCaseId = null) {
    try {
      const payload = await fetchJson("/api/bugs");
      setCases(payload.cases ?? []);
      setDataSource("supabase");
      setSystemMessage("Live Supabase data");

      if (preferredCaseId) {
        openCase(preferredCaseId);
      }
    } catch (error) {
      setCases(createInitialCases());
      setDataSource("mock");
      setSystemMessage(error.message || "Supabase unavailable. Showing fallback data.");
    }
  }

  function openOverview() {
    setSelectedId(null);
    updateLocationHash(null);
  }

  function replaceCase(updatedCase) {
    setCases((currentCases) =>
      currentCases.map((bugCase) => (bugCase.id === updatedCase.id ? updatedCase : bugCase)),
    );
  }

  async function updateCaseStatus(nextStatus) {
    if (!selectedCase || isMutatingCase) {
      return;
    }

    try {
      setIsMutatingCase(true);
      const payload = await fetchJson(`/api/bugs/${selectedCase.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });

      replaceCase(payload.case);
      setDataSource("supabase");
      setSystemMessage("Supabase updated successfully");
    } catch (error) {
      setSystemMessage(error.message || "Failed to update the bug in Supabase.");
      setDataSource("error");
    } finally {
      setIsMutatingCase(false);
    }
  }

  function handleToggleClosed() {
    const nextStatus = selectedCase?.status === "Closed" ? "Open" : "Closed";
    void updateCaseStatus(nextStatus);
  }

  function handleCycleStatus() {
    if (!selectedCase) {
      return;
    }

    void updateCaseStatus(getNextStatus(selectedCase.status));
  }

  async function handleAddNote() {
    if (!selectedCase || !noteDraft.trim() || isMutatingCase) {
      return;
    }

    try {
      setIsMutatingCase(true);
      const payload = await fetchJson(`/api/bugs/${selectedCase.id}/notes`, {
        method: "POST",
        body: JSON.stringify({
          body: noteDraft.trim(),
          kind: internalOnly ? "internal" : "public",
        }),
      });

      replaceCase(payload.case);
      setNoteDraft("");
      setInternalOnly(true);
      setDataSource("supabase");
      setSystemMessage("Note saved to Supabase");
    } catch (error) {
      setSystemMessage(error.message || "Failed to save the note to Supabase.");
      setDataSource("error");
    } finally {
      setIsMutatingCase(false);
    }
  }

  function handleFormChange(event) {
    const { name, value } = event.target;
    setFormState((current) => ({ ...current, [name]: value }));
  }

  async function handleCreateCase(event) {
    event.preventDefault();

    if (
      !formState.title.trim() ||
      !formState.reporter.trim() ||
      !formState.summary.trim() ||
      isSubmittingCase
    ) {
      return;
    }

    try {
      setIsSubmittingCase(true);
      const payload = await fetchJson("/api/bugs", {
        method: "POST",
        body: JSON.stringify(formState),
      });

      setCases((currentCases) => [payload.case, ...currentCases]);
      setFormState(createInitialForm());
      setStatusFilter("All");
      setSeverityFilter("All");
      setSearch("");
      setSort("updated-desc");
      setIsModalOpen(false);
      setDataSource("supabase");
      setSystemMessage(`Saved bug #${getCaseDisplayId(payload.case)} to Supabase`);
      openCase(payload.case.id);
    } catch (error) {
      setSystemMessage(error.message || "Failed to save the bug to Supabase.");
      setDataSource("error");
    } finally {
      setIsSubmittingCase(false);
    }
  }

  return (
    <>
      <div className="shell">
        <header className="hero">
          <div className="brand-row">
            <div className="brand-mark">BO</div>
            <div>
              <p className="eyebrow">Engineering triage</p>
              <h1>Bug Ops Console</h1>
            </div>
          </div>

          <div className="hero-actions">
            <button className="button button-secondary" onClick={openOverview} type="button">
              Inbox
            </button>
            <button
              className="button button-primary"
              onClick={() => setIsModalOpen(true)}
              type="button"
            >
              Log Bug
            </button>
          </div>

          <p className="hero-copy">
            A proof-of-concept workspace for tracking customer-facing tech bugs,
            reproductions, severity, and resolution notes.
          </p>

          <div className="system-strip">
            <span className={`source-badge ${dataSource}`}>{getSourceLabel(dataSource)}</span>
            <span className="system-copy">{systemMessage}</span>
          </div>
        </header>

        <main className="app-shell">
          {selectedCase ? (
            <section className="detail-shell fade-in">
              <div className="detail-main">
                <button className="detail-back" onClick={openOverview} type="button">
                  <span aria-hidden="true">←</span>
                  <span>Back to inbox</span>
                </button>

                <div className="detail-heading">
                  <div className="pill-row">
                    <span className={`pill ${normalizeStatus(selectedCase.status)}`}>
                      {selectedCase.status}
                    </span>
                    <span className={`pill severity-${selectedCase.severity}`}>
                      Severity {selectedCase.severity}
                    </span>
                    <span className="pill area">{selectedCase.area}</span>
                    <span className="pill area">{selectedCase.environment}</span>
                  </div>

                  <h2>{selectedCase.title}</h2>

                  <div className="detail-meta">
                    <span>Last updated {formatDate(selectedCase.updatedAt)}</span>
                    <span>Opened {formatRelativeLabel(selectedCase.openedAt, isHydrated)}</span>
                    <span>
                      {selectedCase.comments} comment{selectedCase.comments === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>

                <article className="thread-card">
                  <div className="thread-head">
                    <div className="thread-author">
                      <div className="avatar" aria-hidden="true">
                        {getInitials(selectedCase.reporter)}
                      </div>
                      <div className="thread-author-meta">
                        <p className="thread-author-name">{selectedCase.reporter}</p>
                        <p className="thread-date">{formatDateTime(selectedCase.openedAt)}</p>
                      </div>
                    </div>
                    <div className="thread-chevron" aria-hidden="true">
                      ⌃
                    </div>
                  </div>

                  <div className="thread-body">
                    {selectedCase.description.map((line, index) => (
                      <p key={`${selectedCase.id}-description-${index}`}>{line}</p>
                    ))}
                  </div>

                  <div className="info-grid">
                    <section className="info-card">
                      <h3>Reproduction steps</h3>
                      <p>{selectedCase.repro.join("\n")}</p>
                    </section>
                    <section className="info-card">
                      <h3>Customer impact</h3>
                      <p>{selectedCase.customerImpact}</p>
                    </section>
                  </div>

                  {selectedCase.attachments.length ? (
                    <div className="attachment-row">
                      {selectedCase.attachments.map((attachment) => (
                        <div className="attachment-card" key={attachment.name}>
                          <div className="attachment-thumb" aria-hidden="true" />
                          <div>
                            <p className="attachment-name">{attachment.name}</p>
                            <div className="attachment-link">{attachment.label}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>

                <section className="composer-card">
                  <h3>Add note</h3>
                  <textarea
                    className="note-input"
                    onChange={(event) => setNoteDraft(event.target.value)}
                    placeholder="Capture mitigation steps, engineering context, or a customer-facing update."
                    rows={4}
                    value={noteDraft}
                  />
                  <div className="composer-actions">
                    <label className="note-toggle">
                      <input
                        checked={internalOnly}
                        onChange={(event) => setInternalOnly(event.target.checked)}
                        type="checkbox"
                      />
                      <span>Internal note only</span>
                    </label>
                    <button className="button button-primary" onClick={handleAddNote} type="button">
                      {isMutatingCase ? "Saving..." : "Save note"}
                    </button>
                  </div>
                </section>

                {selectedCase.notes.length ? (
                  <section className="timeline-card">
                    <h3>Notes</h3>
                    <div className="notes-list">
                      {selectedCase.notes.map((note) => (
                        <article className="note-card" key={note.id}>
                          <div className="pill-row">
                            <span className={`pill ${note.kind === "internal" ? "severity-4" : "open"}`}>
                              {note.kind === "internal" ? "Internal" : "Customer update"}
                            </span>
                            <span className="meta-label">{note.author}</span>
                          </div>
                          <p className="note-body">{note.body}</p>
                          <div className="timeline-time">{formatDateTime(note.createdAt)}</div>
                        </article>
                      ))}
                    </div>
                  </section>
                ) : null}

                <section className="timeline-card">
                  <h3>Activity</h3>
                  <div className="timeline-list">
                    {timelineItems.map((item) => (
                      <TimelineItem
                        createdAt={item.createdAt}
                        key={item.id}
                        text={item.text}
                      />
                    ))}
                  </div>
                </section>
              </div>

              <aside className="detail-side">
                <section className="side-card">
                  <div className="side-actions">
                    <button
                      className={`button ${selectedCase.status === "Closed" ? "button-success" : "button-danger"}`}
                      onClick={handleToggleClosed}
                      type="button"
                      disabled={isMutatingCase}
                    >
                      {selectedCase.status === "Closed" ? "Reopen Case" : "Close Case"}
                    </button>
                    <button
                      className="button button-secondary"
                      onClick={handleCycleStatus}
                      type="button"
                      disabled={isMutatingCase}
                    >
                      Move to {getNextStatus(selectedCase.status)}
                    </button>
                  </div>
                </section>

                <section className="side-card">
                  <h3>Case details</h3>
                  <div className="meta-stack">
                    <MetaItem label="Case number">#{getCaseDisplayId(selectedCase)}</MetaItem>
                    <MetaItem label="Status">
                      <span className={`pill ${normalizeStatus(selectedCase.status)}`}>
                        {selectedCase.status}
                      </span>
                    </MetaItem>
                    <MetaItem label="Severity">
                      <span className={`pill severity-${selectedCase.severity}`}>
                        Severity {selectedCase.severity}
                      </span>
                    </MetaItem>
                    <MetaItem label="Opened by">
                      <div className="meta-value">
                        <div className="avatar small" aria-hidden="true">
                          {getInitials(selectedCase.reporter)}
                        </div>
                        <span>{selectedCase.reporter}</span>
                      </div>
                    </MetaItem>
                    <MetaItem label="Owner">{selectedCase.owner}</MetaItem>
                    <div className="meta-item">
                      <span className="meta-label">Watchers</span>
                      <div className="watcher-list">
                        {selectedCase.watchers.map((watcher) => (
                          <div className="watcher" key={watcher}>
                            {watcher}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                <section className="side-card sla-card">
                  <h3>SLA clock</h3>
                  <p className="sla-time">{formatHours(selectedCase.responseDueHours)}</p>
                  <p className="sla-copy">
                    Time remaining before the next promised response needs to be sent.
                  </p>
                </section>
              </aside>
            </section>
          ) : (
            <section className="overview-grid fade-in">
              <div className="stats-grid">
                <StatCard
                  detail={`${stats.highSeverity} are severity 1-2`}
                  label="Open cases"
                  value={String(stats.open)}
                />
                <StatCard
                  detail={`${stats.blocked} currently blocked`}
                  label="In progress"
                  value={String(stats.inProgress)}
                />
                <StatCard
                  detail="Time remaining on active SLA"
                  label="Avg response"
                  value={stats.avgResponse}
                />
                <StatCard
                  detail="Distinct product surfaces in queue"
                  label="Areas impacted"
                  value={String(stats.areas)}
                />
              </div>

              <div className="toolbar">
                <label className="search-field">
                  <span className="search-icon" aria-hidden="true" />
                  <span className="sr-only">Search bugs</span>
                  <input
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search bugs, customers, teams, environments..."
                    type="search"
                    value={search}
                  />
                </label>

                <div className="filter-tabs">
                  {statusTabs.map((tab) => (
                    <button
                      className={`filter-tab ${tab === statusFilter ? "active" : ""}`}
                      key={tab}
                      onClick={() => setStatusFilter(tab)}
                      type="button"
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <label className="sort-select">
                  <span>Sort by</span>
                  <select onChange={(event) => setSort(event.target.value)} value={sort}>
                    <option value="updated-desc">Last updated</option>
                    <option value="severity-asc">Highest severity</option>
                    <option value="opened-desc">Newest case</option>
                    <option value="title-asc">Title</option>
                  </select>
                </label>
              </div>

              <div className="secondary-toolbar">
                <p className="results-copy">{filteredCases.length} cases visible</p>
                <label className="severity-select">
                  <span>Severity</span>
                  <select
                    onChange={(event) => setSeverityFilter(event.target.value)}
                    value={severityFilter}
                  >
                    <option value="All">All</option>
                    <option value="1">Severity 1</option>
                    <option value="2">Severity 2</option>
                    <option value="3">Severity 3</option>
                    <option value="4">Severity 4</option>
                  </select>
                </label>
              </div>

              <div className="cases-list">
                {dataSource === "loading" && !cases.length ? (
                  <div className="empty-state">
                    <h3>Loading bugs</h3>
                    <p>Trying to reach Supabase and hydrate the inbox.</p>
                  </div>
                ) : filteredCases.length ? (
                  filteredCases.map((bugCase) => (
                    <CaseCard
                      bugCase={bugCase}
                      isHydrated={isHydrated}
                      key={bugCase.id}
                      onOpen={openCase}
                    />
                  ))
                ) : (
                  <div className="empty-state">
                    <h3>No bugs match the current filters</h3>
                    <p>Try clearing severity or searching with a broader keyword.</p>
                  </div>
                )}
              </div>
            </section>
          )}
        </main>
      </div>

      {isModalOpen ? (
        <div
          className="modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setIsModalOpen(false);
            }
          }}
        >
          <section
            aria-labelledby="modalTitle"
            aria-modal="true"
            className="modal-card"
            role="dialog"
          >
            <div className="modal-header">
              <div>
                <p className="eyebrow">New case</p>
                <h2 id="modalTitle">Log a tech bug</h2>
              </div>
              <button
                aria-label="Close form"
                className="icon-button"
                onClick={() => setIsModalOpen(false)}
                type="button"
              >
                <span />
                <span />
              </button>
            </div>

            <form className="bug-form" onSubmit={handleCreateCase}>
              <label>
                Title
                <input
                  autoFocus
                  name="title"
                  onChange={handleFormChange}
                  placeholder="Bug on create team flow"
                  required
                  type="text"
                  value={formState.title}
                />
              </label>

              <div className="form-grid">
                <label>
                  Severity
                  <select name="severity" onChange={handleFormChange} value={formState.severity}>
                    <option value="1">Severity 1</option>
                    <option value="2">Severity 2</option>
                    <option value="3">Severity 3</option>
                    <option value="4">Severity 4</option>
                  </select>
                </label>

                <label>
                  Area
                  <select name="area" onChange={handleFormChange} value={formState.area}>
                    <option value="Billing">Billing</option>
                    <option value="Teams">Teams</option>
                    <option value="Auth">Auth</option>
                    <option value="Dashboard">Dashboard</option>
                    <option value="API">API</option>
                  </select>
                </label>
              </div>

              <div className="form-grid">
                <label>
                  Environment
                  <select
                    name="environment"
                    onChange={handleFormChange}
                    value={formState.environment}
                  >
                    <option value="Production">Production</option>
                    <option value="Staging">Staging</option>
                    <option value="QA">QA</option>
                  </select>
                </label>

                <label>
                  Reporter
                  <input
                    name="reporter"
                    onChange={handleFormChange}
                    required
                    type="text"
                    value={formState.reporter}
                  />
                </label>
              </div>

              <label>
                Summary
                <textarea
                  name="summary"
                  onChange={handleFormChange}
                  placeholder="Describe the symptom, customer impact, and a useful repro clue."
                  required
                  rows={5}
                  value={formState.summary}
                />
              </label>

              <div className="modal-actions">
                <button
                  className="button button-secondary"
                  onClick={() => setIsModalOpen(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button className="button button-primary" type="submit" disabled={isSubmittingCase}>
                  {isSubmittingCase ? "Saving..." : "Create Case"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}

function StatCard({ detail, label, value }) {
  return (
    <section className="stat-card">
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      <p className="stat-detail">{detail}</p>
    </section>
  );
}

function CaseCard({ bugCase, isHydrated, onOpen }) {
  return (
    <article
      aria-label={`Open case ${bugCase.title}`}
      className="case-card"
      onClick={() => onOpen(bugCase.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(bugCase.id);
        }
      }}
      role="button"
      tabIndex={0}
    >
      <div className="case-card-main">
        <div className="pill-row">
          <span className={`pill ${normalizeStatus(bugCase.status)}`}>{bugCase.status}</span>
          <span className={`pill severity-${bugCase.severity}`}>Severity {bugCase.severity}</span>
          <span className="pill area">{bugCase.area}</span>
          <span className="pill area">{bugCase.environment}</span>
        </div>

        <div className="case-title-row">
          <h2 className="case-title">{bugCase.title}</h2>
          <span className="comment-chip">
            <CommentIcon />
            {bugCase.comments}
          </span>
        </div>

        <p className="case-summary">{bugCase.summary}</p>
      </div>

      <div className="case-card-side">
        <div className="case-ref">#{getCaseDisplayId(bugCase)}</div>
        <div className="case-meta">
          <span>{bugCase.reporter}</span>
          <span>{formatRelativeLabel(bugCase.updatedAt, isHydrated)}</span>
          <div className="avatar small" aria-hidden="true">
            {getInitials(bugCase.reporter)}
          </div>
        </div>
      </div>
    </article>
  );
}

function CommentIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="18" viewBox="0 0 24 24" width="18">
      <path
        d="M21 11.5C21 6.806 16.97 3 12 3S3 6.806 3 11.5 7.03 20 12 20c.98 0 1.923-.166 2.79-.473l4.21 1.473-1.136-3.285A8.03 8.03 0 0 0 21 11.5Z"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function MetaItem({ children, label }) {
  return (
    <div className="meta-item">
      <span className="meta-label">{label}</span>
      <div className="meta-value">{children}</div>
    </div>
  );
}

function TimelineItem({ createdAt, text }) {
  return (
    <div className="timeline-item">
      <div className="timeline-dot" aria-hidden="true" />
      <div className="timeline-content">
        <p>{text}</p>
        <div className="timeline-time">{formatDateTime(createdAt)}</div>
      </div>
    </div>
  );
}

function getSelectedIdFromHash() {
  if (typeof window === "undefined") {
    return null;
  }

  return window.location.hash.startsWith("#case-")
    ? window.location.hash.replace("#case-", "")
    : null;
}

function updateLocationHash(caseId) {
  if (typeof window === "undefined") {
    return;
  }

  if (caseId) {
    window.location.hash = `case-${caseId}`;
    return;
  }

  const nextUrl = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, "", nextUrl);
}

function getFilteredCases(cases, filters) {
  const searchTerm = filters.search.trim().toLowerCase();

  const filteredCases = cases.filter((bugCase) => {
    const statusMatch = filters.statusFilter === "All" || bugCase.status === filters.statusFilter;
    const severityMatch =
      filters.severityFilter === "All" || String(bugCase.severity) === filters.severityFilter;
    const searchMatch =
      !searchTerm ||
      [
        bugCase.id,
        bugCase.caseNumber,
        bugCase.title,
        bugCase.summary,
        bugCase.reporter,
        bugCase.owner,
        bugCase.area,
        bugCase.environment,
      ]
        .join(" ")
        .toLowerCase()
        .includes(searchTerm);

    return statusMatch && severityMatch && searchMatch;
  });

  return filteredCases.sort((first, second) => {
    switch (filters.sort) {
      case "severity-asc":
        return first.severity - second.severity || byUpdated(first, second);
      case "opened-desc":
        return new Date(second.openedAt) - new Date(first.openedAt);
      case "title-asc":
        return first.title.localeCompare(second.title);
      case "updated-desc":
      default:
        return byUpdated(first, second);
    }
  });
}

function byUpdated(first, second) {
  return new Date(second.updatedAt) - new Date(first.updatedAt);
}

function getStats(cases) {
  const openCases = cases.filter((bugCase) => bugCase.status !== "Closed");
  const averageResponseHours =
    openCases.reduce((sum, bugCase) => sum + bugCase.responseDueHours, 0) /
    Math.max(openCases.length, 1);

  return {
    open: openCases.length,
    highSeverity: openCases.filter((bugCase) => bugCase.severity <= 2).length,
    inProgress: openCases.filter((bugCase) => bugCase.status === "In Progress").length,
    blocked: openCases.filter((bugCase) => bugCase.status === "Blocked").length,
    avgResponse: formatHours(averageResponseHours),
    areas: new Set(openCases.map((bugCase) => bugCase.area)).size,
  };
}

function getTimelineItems(bugCase) {
  return [...bugCase.timeline]
    .concat(
      bugCase.notes.map((note) => ({
        id: note.id,
        text: `${note.author} added ${note.kind === "internal" ? "an internal note" : "a customer-visible note"}.`,
        createdAt: note.createdAt,
      })),
    )
    .sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt));
}

function normalizeStatus(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

function getNextStatus(status) {
  const statusOrder = ["Open", "In Progress", "Blocked", "Closed"];
  const currentIndex = statusOrder.indexOf(status);
  const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % statusOrder.length : 0;
  return statusOrder[nextIndex];
}

function formatDate(dateString) {
  return new Intl.DateTimeFormat("en-US", {
    month: "numeric",
    day: "numeric",
    year: "numeric",
  }).format(new Date(dateString));
}

function formatDateTime(dateString) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(dateString));
}

function formatRelativeTime(dateString) {
  const difference = new Date(dateString).getTime() - Date.now();
  const minutes = Math.round(difference / 60000);
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  if (Math.abs(minutes) < 60) {
    return formatter.format(minutes, "minute");
  }

  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) {
    return formatter.format(hours, "hour");
  }

  const days = Math.round(hours / 24);
  return formatter.format(days, "day");
}

function formatRelativeLabel(dateString, isHydrated) {
  return isHydrated ? formatRelativeTime(dateString) : formatDate(dateString);
}

function formatHours(value) {
  const hours = Number(value);

  if (hours <= 0) {
    return "Resolved";
  }

  if (hours >= 1) {
    return `${hours.toFixed(1)}h`;
  }

  return `${Math.round(hours * 60)}m`;
}

function getInitials(value) {
  return value
    .split(/[\s-_]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function getCaseDisplayId(bugCase) {
  return String(bugCase.caseNumber ?? bugCase.id);
}

function getSourceLabel(dataSource) {
  switch (dataSource) {
    case "supabase":
      return "Supabase live";
    case "mock":
      return "Mock fallback";
    case "error":
      return "Sync error";
    case "loading":
    default:
      return "Connecting";
  }
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
    cache: "no-store",
    ...options,
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || "Request failed.");
  }

  return payload;
}
