import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link, useNavigate } from "react-router-dom";
import api, { errorText } from "../api";
import { SkeletonRows } from "./LoadingSkeleton";
import { fadeVariants, modalVariants, quickTransition, rowVariants, shakeVariants, successVariants, toastVariants } from "../utils/motion";
import { staffDateTime } from "../utils/staffFormat";

const TABS = [
  ["ready", "Ready to issue"],
  ["issued", "Issued"],
  ["overdue", "Overdue"],
  ["returned", "Returned"],
];
const PER_PAGE = 10;

async function fetchRows() {
  const [bookingResponse, issueResponse] = await Promise.all([
    api.get("/bookings"),
    api.get("/issues"),
  ]);
  const issues = issueResponse.data.data;
  const issueByBooking = new Map(issues.map((issue) => [issue.booking_id, issue]));
  const now = Date.now();
  const ready = bookingResponse.data.data
    .filter((booking) => booking.status === "approved" && !issueByBooking.has(booking.id))
    .map((booking) => ({
      ...booking,
      key: `booking-${booking.id}`,
      issue_id: null,
      due: booking.end_time,
      returned_at: null,
      status: "ready",
      days_late: 0,
    }));
  const issued = issues.map((issue) => ({
    ...issue,
    key: `issue-${issue.id}`,
    status: issue.returned_at ? "returned" : new Date(issue.due).getTime() < now ? "overdue" : "issued",
  }));
  return [...ready, ...issued];
}

export default function Issues() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("ready");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: "start_time", direction: 1 });
  const [page, setPage] = useState(0);
  const [busyKey, setBusyKey] = useState(null);
  const [returning, setReturning] = useState(null);
  const [toast, setToast] = useState("");

  const load = async () => {
    setError("");
    setRefreshing(true);
    try {
      setRows(await fetchRows());
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let current = true;
    fetchRows()
      .then((data) => { if (current) setRows(data); })
      .catch((err) => { if (current) setError(errorText(err)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const issue = async (row) => {
    setError("");
    setBusyKey(row.key);
    try {
      await api.post("/issues", { booking_id: row.id });
      await load();
      setToast("Equipment issued");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyKey(null);
    }
  };

  const confirmReturn = async (event) => {
    event.preventDefault();
    setError("");
    setBusyKey(`issue-${returning.id}`);
    try {
      await api.put(`/issues/${returning.id}/return`, {
        condition: returning.condition,
        note: returning.note.trim(),
      });
      const prefill = returning.condition === "ok" ? null : {
        issue_id: returning.id,
        damage_type: returning.condition === "missing_parts" ? "Missing parts" : "Broken",
        description: returning.note.trim() || (returning.condition === "missing_parts"
          ? "Returned with missing parts."
          : "Returned in damaged condition."),
      };
      setReturning(null);
      await load();
      setToast("Equipment returned");
      if (prefill) navigate("/fines", { state: { prefill } });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyKey(null);
    }
  };

  const counts = Object.fromEntries(TABS.map(([key]) => [key, rows.filter((row) => row.status === key).length]));
  const filtered = rows
    .filter((row) => row.status === tab)
    .filter((row) => `${row.equipment} ${row.student}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      const first = a[sort.key] ?? "";
      const second = b[sort.key] ?? "";
      return String(first).localeCompare(String(second)) * sort.direction;
    });
  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, pages - 1);
  const pageRows = filtered.slice(currentPage * PER_PAGE, (currentPage + 1) * PER_PAGE);

  const canIssue = (row) => {
    const now = Date.now();
    return new Date(row.start_time).getTime() <= now && now < new Date(row.end_time).getTime();
  };

  const actions = (row) => {
    if (row.status === "ready") {
      const available = canIssue(row);
      return (
        <button
          type="button"
          className="btn btn-sm btn-primary"
          disabled={!available || busyKey === row.key}
          title={!available && new Date(row.start_time).getTime() > Date.now() ? "The slot has not started" : undefined}
          onClick={() => issue(row)}
          aria-busy={busyKey === row.key}
        >
            {busyKey === row.key && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {busyKey === row.key ? "Issuing…" : available ? "Issue" : new Date(row.start_time).getTime() > Date.now() ? "Not started" : "Slot ended"}
        </button>
      );
    }
    if (row.status === "issued" || row.status === "overdue") {
      return (
        <button
          type="button"
          className="btn btn-sm btn-success"
          disabled={busyKey === `issue-${row.id}`}
          onClick={() => setReturning({ id: row.id, condition: "ok", note: "" })}
        >
          Mark returned
        </button>
      );
    }
    return row.condition !== "ok" ? (
      <Link
        to="/fines"
        state={{
          prefill: {
            issue_id: row.id,
            damage_type: row.condition === "missing_parts" ? "Missing parts" : "Broken",
            description: row.note || (row.condition === "missing_parts"
              ? "Returned with missing parts."
              : "Returned in damaged condition."),
          },
        }}
        className="btn btn-sm btn-outline-primary"
      >
        Record fine
      </Link>
    ) : "–";
  };

  const heading = (label, key) => (
    <th scope="col" key={key}>
      <button
        type="button"
        className="btn btn-link btn-sm p-0 text-secondary text-decoration-none fw-bold"
        onClick={() => setSort({ key, direction: sort.key === key ? -sort.direction : 1 })}
      >
        {label} {sort.key === key ? (sort.direction === 1 ? "↑" : "↓") : ""}
      </button>
    </th>
  );

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h4 mb-0">Issue &amp; return</h1>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={load} disabled={refreshing}>
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <nav className="nav nav-tabs tab-slider mb-3" aria-label="Issue status">
        {TABS.map(([key, label]) => (
          <button
            type="button"
            className={`nav-link position-relative ${tab === key ? "active" : ""}`}
            aria-current={tab === key ? "page" : undefined}
            key={key}
            onClick={() => { setTab(key); setPage(0); }}
          >
            {tab === key && <motion.span className="tab-highlight" layoutId="issue-tab-highlight" transition={quickTransition} />}
            {label} <span className="badge text-bg-secondary">{counts[key]}</span>
          </button>
        ))}
      </nav>

      <div className="mb-3">
        <label htmlFor="issue-search" className="form-label">Search equipment or student</label>
        <input
          id="issue-search"
          type="search"
          className="form-control"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setPage(0); }}
        />
      </div>

      {error && <motion.div key={error} className="alert alert-danger" role="alert" variants={shakeVariants} initial="initial" animate="animate">{error}</motion.div>}
      {loading ? (
        <SkeletonRows count={5} columns={4} />
      ) : !filtered.length ? (
        <p className="text-secondary">
          {tab === "ready" ? "No approved bookings are waiting to be issued." : `No ${tab} equipment records.`}
        </p>
      ) : (
        <>
          <div className="table-responsive d-none d-lg-block">
            <table className="table table-striped align-middle">
              <thead>
                <tr>
                  {heading("Equipment", "equipment")}
                  {heading("Student", "student")}
                  {heading("Slot", "start_time")}
                  {heading("Due", "due")}
                  {heading("Status", "status")}
                  {heading("Returned", "returned_at")}
                  {heading("Days late", "days_late")}
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                {pageRows.map((row) => (
                  <motion.tr key={row.key} layout variants={rowVariants} initial="hidden" animate="visible" exit="exit" transition={quickTransition}>
                    <td>{row.equipment}</td>
                    <td>{row.student}</td>
                    <td>{staffDateTime(row.start_time)} – {staffDateTime(row.end_time)}</td>
                    <td>{staffDateTime(row.due)}</td>
                    <td><span className={`badge text-bg-${row.status === "overdue" ? "danger" : row.status === "returned" ? "success" : row.status === "issued" ? "warning text-dark" : "secondary"}`}>{row.status === "ready" ? "Ready to issue" : row.status}</span></td>
                    <td>{staffDateTime(row.returned_at)}</td>
                    <td>{row.days_late ? `${row.days_late} day${row.days_late === 1 ? "" : "s"}` : "–"}</td>
                    <td>{actions(row)}</td>
                  </motion.tr>
                ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
          <div className="d-grid gap-3 d-lg-none">
            <AnimatePresence initial={false}>
            {pageRows.map((row) => (
              <motion.article className="card card-body motion-card" key={row.key} layout variants={rowVariants} initial="hidden" animate="visible" exit="exit" transition={quickTransition}>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <h2 className="h6">{row.equipment}</h2>
                  <span className={`badge text-bg-${row.status === "overdue" ? "danger" : row.status === "returned" ? "success" : row.status === "issued" ? "warning text-dark" : "secondary"}`}>
                    {row.status === "ready" ? "Ready to issue" : row.status}
                  </span>
                </div>
                <dl className="row small mb-3">
                  <dt className="col-4">Student</dt><dd className="col-8">{row.student}</dd>
                  <dt className="col-4">Slot</dt><dd className="col-8">{staffDateTime(row.start_time)} – {staffDateTime(row.end_time)}</dd>
                  <dt className="col-4">Due</dt><dd className="col-8">{staffDateTime(row.due)}</dd>
                  <dt className="col-4">Returned</dt><dd className="col-8">{staffDateTime(row.returned_at)}</dd>
                  <dt className="col-4">Days late</dt><dd className="col-8">{row.days_late || "–"}</dd>
                </dl>
                {actions(row)}
              </motion.article>
            ))}
            </AnimatePresence>
          </div>
        </>
      )}

      {pages > 1 && (
        <div className="d-flex justify-content-center align-items-center gap-3 mt-3">
          <button type="button" className="btn btn-sm btn-outline-secondary" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <span>Page {currentPage + 1} of {pages}</span>
          <button type="button" className="btn btn-sm btn-outline-secondary" disabled={currentPage === pages - 1} onClick={() => setPage(currentPage + 1)}>Next</button>
        </div>
      )}

      <AnimatePresence>
      {returning && (
        [
          <motion.div key="return-backdrop" className="modal-backdrop fade show" onClick={() => setReturning(null)} variants={fadeVariants} initial="initial" animate="animate" exit="exit" />,
          <motion.div key="return-dialog" className="modal d-block" role="dialog" aria-modal="true" aria-labelledby="return-title" tabIndex="-1" onClick={() => setReturning(null)} variants={fadeVariants} initial="initial" animate="animate" exit="exit">
            <motion.div className="modal-dialog modal-dialog-centered" onClick={(event) => event.stopPropagation()} variants={modalVariants} initial="initial" animate="animate" exit="exit">
              <form className="modal-content" onSubmit={confirmReturn}>
                <div className="modal-header">
                  <h2 className="modal-title h5" id="return-title">Record equipment return</h2>
                  <button type="button" className="btn-close" aria-label="Close" onClick={() => setReturning(null)} />
                </div>
                <div className="modal-body">
                  {error && <div className="alert alert-danger" role="alert">{error}</div>}
                  <label htmlFor="return-condition" className="form-label">Condition</label>
                  <select
                    id="return-condition"
                    className="form-select mb-3"
                    value={returning.condition}
                    onChange={(event) => setReturning({ ...returning, condition: event.target.value })}
                  >
                    <option value="ok">OK</option>
                    <option value="damaged">Damaged</option>
                    <option value="missing_parts">Missing parts</option>
                  </select>
                  <label htmlFor="return-note" className="form-label">Return note (optional)</label>
                  <textarea
                    id="return-note"
                    className="form-control"
                    maxLength={255}
                    value={returning.note}
                    onChange={(event) => setReturning({ ...returning, note: event.target.value })}
                  />
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-outline-secondary" disabled={busyKey === `issue-${returning.id}`} onClick={() => setReturning(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={busyKey === `issue-${returning.id}`} aria-busy={busyKey === `issue-${returning.id}`}>
                    {busyKey === `issue-${returning.id}` && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                    {busyKey === `issue-${returning.id}` ? "Saving…" : "Confirm return"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>,
        ]
      )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && <motion.div className="alert alert-success position-fixed bottom-0 end-0 m-3 shadow" role="status" variants={toastVariants} initial="initial" animate="animate" exit="exit"><motion.span className="success-check" variants={successVariants} initial="initial" animate="animate">✓</motion.span>{toast}</motion.div>}
      </AnimatePresence>
    </main>
  );
}
