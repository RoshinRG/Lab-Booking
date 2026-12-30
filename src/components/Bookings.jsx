import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router-dom";
import api, { errorText } from "../api";
import { SkeletonRows } from "./LoadingSkeleton";
import { fadeVariants, modalVariants, quickTransition, rowVariants, shakeVariants } from "../utils/motion";
import RejectionReasonField from "./RejectionReasonField";
import { getRejectionMessage } from "../utils/rejectionReasons";

const STAFF_TABS = ["all", "pending", "approved", "rejected", "completed", "overdue", "cancelled"];
const STUDENT_TABS = ["all", "pending", "approved", "rejected", "cancelled"];
const PER_PAGE = 10;
const STATUS_CLASS = {
  pending: "warning text-dark",
  approved: "success",
  rejected: "danger",
  completed: "primary",
  overdue: "danger",
  cancelled: "secondary",
};

const fmt = (value) => new Date(value).toLocaleString("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

function duration(start, end) {
  const hours = Math.round((new Date(end) - new Date(start)) / 36e5);
  const days = Math.floor(hours / 24);
  return [days && `${days}d`, hours % 24 && `${hours % 24}h`].filter(Boolean).join(" ") || "Under 1h";
}

const initials = (name) => String(name || "")
  .trim()
  .split(/\s+/)
  .map((word) => word[0])
  .slice(0, 2)
  .join("")
  .toUpperCase();

const icon = (name) =>
  /printer/i.test(name) ? "🖨️" : /microscope/i.test(name) ? "🔬" : /solder/i.test(name) ? "🔧" : "🧰";

const money = (value) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
}).format(value || 0);

async function fetchRows(isStaff) {
  const requests = [api.get("/bookings")];
  if (isStaff) requests.push(api.get("/issues"), api.get("/fines"));

  const [bookingResponse, issueResponse, fineResponse] = await Promise.all(requests);
  const issues = issueResponse?.data.data || [];
  const issueByBooking = new Map(issues.map((issue) => [issue.booking_id, issue]));
  const issueById = new Map(issues.map((issue) => [issue.id, issue]));
  const fineByBooking = new Map();

  for (const fine of fineResponse?.data.data || []) {
    if (fine.status !== "unpaid") continue;
    const issue = issueById.get(fine.issue_id);
    if (issue) fineByBooking.set(issue.booking_id, (fineByBooking.get(issue.booking_id) || 0) + Number(fine.amount));
  }

  const now = Date.now();
  return bookingResponse.data.data.map((booking) => {
    const issue = issueByBooking.get(booking.id);
    const ended = new Date(booking.end_time).getTime() < now;
    return {
      ...booking,
      issue_id: issue?.id,
      issued: Boolean(issue),
      ended,
      status: issue?.returned_at ? "completed" : issue && ended ? "overdue" : booking.status,
      fine: fineByBooking.get(booking.id) || 0,
    };
  });
}

export default function Bookings() {
  const isStaff = localStorage.getItem("role") === "staff";
  const tabs = isStaff ? STAFF_TABS : STUDENT_TABS;
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyRowId, setBusyRowId] = useState(null);
  const [reviewFeedback, setReviewFeedback] = useState(null);
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState({ key: "default", direction: 1 });
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState(null);
  const [reason, setReason] = useState(null);
  const [reasonType, setReasonType] = useState("");

  const load = async () => {
    setError("");
    try {
      setRows(await fetchRows(isStaff));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let current = true;
    fetchRows(isStaff)
      .then((data) => { if (current) setRows(data); })
      .catch((err) => { if (current) setError(errorText(err)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [isStaff]);

  const act = async (row, action, body = {}) => {
    setBusy(true);
    setBusyRowId(row.id);
    if (action === "approve" || action === "reject") {
      setReviewFeedback({ id: row.id, status: action === "approve" ? "approved" : "rejected" });
    }
    setError("");
    try {
      if (action === "approve" || action === "reject") {
        await api.put(`/bookings/${row.id}`, { status: action === "approve" ? "approved" : "rejected", ...body });
      } else if (action === "issue") {
        await api.post("/issues", { booking_id: row.id });
      } else if (action === "return") {
        await api.put(`/issues/${row.issue_id}/return`, {});
      } else if (action === "cancel") {
        await api.delete(`/bookings/${row.id}`);
      }
      setReason(null);
      setReasonType("");
      setOpenId(null);
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setReviewFeedback(null);
      setBusy(false);
      setBusyRowId(null);
    }
  };

  const open = (id, rejecting = false) => {
    setOpenId(id);
    setReason(rejecting ? "" : null);
    setReasonType("");
    setError("");
  };

  const filtered = rows
    .filter((row) => tab === "all" || row.status === tab)
    .filter((row) => `${row.student} ${row.equipment} ${row.purpose || ""}`.toLowerCase().includes(query.trim().toLowerCase()))
    .filter((row) => (!from || row.end_time.slice(0, 10) >= from) && (!to || row.start_time.slice(0, 10) <= to))
    .sort((a, b) => {
      if (sort.key === "default") {
        return Number(b.status === "pending") - Number(a.status === "pending")
          || b.start_time.localeCompare(a.start_time);
      }
      return String(a[sort.key] ?? "").localeCompare(String(b[sort.key] ?? "")) * sort.direction;
    });

  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, pages - 1);
  const selected = rows.find((row) => row.id === openId);
  const history = selected
    ? rows.filter((row) => row.id !== openId && (!isStaff || row.student_id === selected.student_id))
    : [];

  const actions = (row) => (
    <div className="d-flex flex-wrap gap-2">
      {isStaff && row.status === "pending" && (
        <>
          <button
            type="button"
            className="btn btn-sm btn-success"
            disabled={busy || row.clash}
            aria-busy={busy && busyRowId === row.id}
            title={row.clash ? "This request overlaps an approved slot" : undefined}
            onClick={() => act(row, "approve")}
          >
            {busy && busyRowId === row.id && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            Approve
          </button>
          <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => open(row.id, true)}>
            Reject
          </button>
        </>
      )}
      {!isStaff && row.can_cancel && (
        <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => act(row, "cancel")}>
          {busy && busyRowId === row.id && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
          Cancel
        </button>
      )}
      {isStaff && row.status === "approved" && !row.issued && !row.ended && (
        <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => act(row, "issue")}>
          {busy && busyRowId === row.id && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
          Issue
        </button>
      )}
      {isStaff && row.issued && row.status !== "completed" && (
        <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => act(row, "return")}>
          {busy && busyRowId === row.id && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
          Mark returned
        </button>
      )}
      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => open(row.id)}>
        View details
      </button>
    </div>
  );

  const heading = (label, key) => (
    <th scope="col" key={key}>
      <button
        type="button"
        className="btn btn-link btn-sm p-0 fw-bold text-secondary text-decoration-none"
        onClick={() => setSort({ key, direction: sort.key === key ? -sort.direction : 1 })}
      >
        {label} {sort.key === key ? (sort.direction === 1 ? "↑" : "↓") : ""}
      </button>
    </th>
  );

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h4 mb-0">{isStaff ? "Booking requests" : "My bookings"}</h1>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={load} disabled={loading || busy}>
          Refresh
        </button>
      </div>

      <nav className="nav nav-tabs tab-slider mb-3" aria-label="Filter bookings by status">
        {tabs.map((status) => (
          <button
            type="button"
            key={status}
            className={`nav-link position-relative ${tab === status ? "active" : ""}`}
            aria-current={tab === status ? "page" : undefined}
            onClick={() => { setTab(status); setPage(0); }}
          >
            {tab === status && <motion.span className="tab-highlight" layoutId="booking-tab-highlight" transition={quickTransition} />}
            {status[0].toUpperCase() + status.slice(1)}{" "}
            <span className="badge text-bg-secondary">{rows.filter((row) => status === "all" || row.status === status).length}</span>
          </button>
        ))}
      </nav>

      <div className="row g-2 align-items-end mb-3">
        <div className="col-md-6">
          <label htmlFor="booking-search" className="form-label">Search</label>
          <input
            id="booking-search"
            type="search"
            className="form-control"
            placeholder="Search student or equipment"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(0); }}
          />
        </div>
        <div className="col-sm-6 col-md-3">
          <label htmlFor="booking-from" className="form-label">End date from</label>
          <input id="booking-from" type="date" className="form-control" value={from} onChange={(event) => { setFrom(event.target.value); setPage(0); }} />
        </div>
        <div className="col-sm-6 col-md-3">
          <label htmlFor="booking-to" className="form-label">Start date through</label>
          <input id="booking-to" type="date" className="form-control" value={to} onChange={(event) => { setTo(event.target.value); setPage(0); }} />
        </div>
      </div>

      {error && <motion.div key={error} className="alert alert-danger" role="alert" variants={shakeVariants} initial="initial" animate="animate">{error}</motion.div>}

      {loading ? (
        <SkeletonRows count={5} columns={4} />
      ) : !filtered.length ? (
        <p className="text-secondary">No bookings match. Change the tab, search, or dates.</p>
      ) : (
        <div className="table-responsive">
          <table className="table table-striped align-middle">
            <thead>
              <tr>
                {heading("Equipment", "equipment")}
                {heading("Student", "student")}
                {heading("Slot", "start_time")}
                {heading("Status", "status")}
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
              {filtered.slice(currentPage * PER_PAGE, (currentPage + 1) * PER_PAGE).map((row) => (
                <motion.tr key={row.id} className={reviewFeedback?.id === row.id ? `review-flash-${reviewFeedback.status}` : ""} layout variants={rowVariants} initial="hidden" animate="visible" exit="exit" transition={quickTransition}>
                  <td data-label="Equipment">{icon(row.equipment)} {row.equipment}</td>
                  <td data-label="Student">
                    <span className="badge rounded-pill text-bg-secondary me-2">{initials(row.student)}</span>
                    {row.student}
                    {isStaff && <small className="d-block text-secondary mt-1">Purpose: {row.purpose || "Not provided"}</small>}
                  </td>
                  <td data-label="Slot">
                    {fmt(row.start_time)} → {fmt(row.end_time)}
                    <small className="d-block text-secondary">{duration(row.start_time, row.end_time)}</small>
                  </td>
                  <td data-label="Status">
                    <span className={`badge text-bg-${STATUS_CLASS[row.status] || "secondary"}`}>{row.status}</span>
                    {row.clash && <small className="d-block text-danger">Overlaps an approved slot</small>}
                  </td>
                  <td>{actions(row)}</td>
                </motion.tr>
              ))}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="d-flex justify-content-center align-items-center gap-3 my-3">
          <button type="button" className="btn btn-sm btn-outline-secondary" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>
            Previous
          </button>
          <span>Page {currentPage + 1} of {pages}</span>
          <button type="button" className="btn btn-sm btn-outline-secondary" disabled={currentPage === pages - 1} onClick={() => setPage(currentPage + 1)}>
            Next
          </button>
        </div>
      )}

      <AnimatePresence>
      {selected && (
        [
          <motion.div key="booking-detail-backdrop" className="modal-backdrop fade show" onClick={() => open(null)} variants={fadeVariants} initial="initial" animate="animate" exit="exit" />,
          <motion.div key="booking-detail-dialog" className="modal d-block" role="dialog" aria-modal="true" aria-labelledby="booking-detail-title" tabIndex="-1" onClick={() => open(null)} variants={fadeVariants} initial="initial" animate="animate" exit="exit">
            <motion.div className="modal-dialog modal-dialog-centered modal-lg" onClick={(event) => event.stopPropagation()} variants={modalVariants} initial="initial" animate="animate" exit="exit">
              <div className="modal-content">
                <div className="modal-header">
                  <h2 className="modal-title h5" id="booking-detail-title">{selected.equipment}</h2>
                  <button type="button" className="btn-close" aria-label="Close" onClick={() => open(null)} />
                </div>
                <div className="modal-body">
                  <p className="mb-1">{selected.student}</p>
                  <p>{fmt(selected.start_time)} → {fmt(selected.end_time)}</p>
                  <p>Purpose: {selected.purpose || "Not provided"}</p>
                  <p><span className={`badge text-bg-${STATUS_CLASS[selected.status] || "secondary"}`}>{selected.status}</span></p>
                  <p>Reason: {selected.reason || "None"}</p>
                  {selected.clash && <p className="text-danger">This request overlaps an approved slot.</p>}
                  {error && <div className="alert alert-danger" role="alert">{error}</div>}
                  {reason !== null && selected.status === "pending" ? (
                    <div className="d-grid gap-2">
                      <RejectionReasonField
                        id="rejection-reason"
                        value={reasonType}
                        onChange={setReasonType}
                        customMessage={reason}
                        onCustomMessageChange={setReason}
                        disabled={busy}
                      />
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={busy || !getRejectionMessage(reasonType, reason)}
                        aria-busy={busy}
                        onClick={() => act(selected, "reject", { reason: getRejectionMessage(reasonType, reason) })}
                      >
                        {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                        Reject booking
                      </button>
                    </div>
                  ) : actions(selected)}
                  <h3 className="h6 mt-4">Unpaid fines: {money([selected, ...history].reduce((total, row) => total + row.fine, 0))}</h3>
                  <h3 className="h6 mt-4">Other bookings</h3>
                  {history.length ? (
                    <ul className="mb-0">
                      {history.map((row) => (
                        <li key={row.id}>{row.equipment}, {fmt(row.start_time)} ({row.status})</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-secondary mb-0">No other bookings.</p>
                  )}
                </div>
                <div className="modal-footer">
                  <Link to="/fines" className="btn btn-outline-secondary">View fines</Link>
                  <button type="button" className="btn btn-secondary" onClick={() => open(null)}>Close</button>
                </div>
              </div>
            </motion.div>
          </motion.div>,
        ]
      )}
      </AnimatePresence>
    </main>
  );
}
