import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import api, { errorText } from "../api";
import { CountUp, DashboardSkeleton } from "./LoadingSkeleton";
import { cardVariants, quickTransition, rowVariants } from "../utils/motion";
import RejectionReasonField from "./RejectionReasonField";
import { getRejectionMessage } from "../utils/rejectionReasons";

const clock = (value) => new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const dateTime = (value) => new Date(value).toLocaleString([], {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const dateLabel = (value) => new Date(value).toLocaleDateString([], {
  weekday: "long",
  day: "numeric",
  month: "short",
});
const sameDay = (first, second) => new Date(first).toDateString() === new Date(second).toDateString();
const money = (value) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
}).format(value || 0);

const badgeStyle = {
  Available: "success",
  Issued: "warning text-dark",
  "Under maintenance": "danger",
};

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [workingId, setWorkingId] = useState(null);
  const [maintenanceId, setMaintenanceId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [reasonType, setReasonType] = useState("");
  const [reason, setReason] = useState("");
  const [reviewFeedback, setReviewFeedback] = useState(null);
  const [highlightedRows, setHighlightedRows] = useState(new Set());
  const seenRows = useRef({ initialized: false, pending: new Set(), overdue: new Set() });
  const reduceMotion = useReducedMotion();

  const acceptDashboard = useCallback((next) => {
    const seen = seenRows.current;
    const pending = next.pending_requests.map((row) => `pending-${row.id}`);
    const overdue = next.needs_attention.overdue.map((row) => `overdue-${row.id}`);
    const incoming = seen.initialized
      ? [...pending.filter((key) => !seen.pending.has(key)), ...overdue.filter((key) => !seen.overdue.has(key))]
      : [];
    if (incoming.length) {
      setHighlightedRows((current) => new Set([...current, ...incoming]));
    }
    pending.forEach((key) => seen.pending.add(key));
    overdue.forEach((key) => seen.overdue.add(key));
    seen.initialized = true;
    setData(next);
  }, []);

  const clearHighlight = (key) => {
    setHighlightedRows((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
  };

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    else setRefreshing(true);
    setError("");
    try {
      const { data: response } = await api.get("/reports/dashboard");
      acceptDashboard(response.data);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [acceptDashboard]);

  useEffect(() => {
    let current = true;
    api.get("/reports/dashboard")
      .then(({ data: response }) => {
        if (current) acceptDashboard(response.data);
      })
      .catch((err) => {
        if (current) setError(errorText(err));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => { current = false; };
  }, [acceptDashboard]);

  const review = async (booking, status) => {
    setError("");
    setWorkingId(booking.id);
    setReviewFeedback({ id: booking.id, status });
    try {
      const body = status === "rejected"
        ? { status, reason: getRejectionMessage(reasonType, reason) }
        : { status };
      await api.put(`/bookings/${booking.id}`, body);
      setRejectingId(null);
      setReasonType("");
      setReason("");
      await load();
    } catch (err) {
      const message = errorText(err);
      await load();
      setError(message);
    } finally {
      setReviewFeedback(null);
      setWorkingId(null);
    }
  };

  const toggleMaintenance = async (item) => {
    setError("");
    setMaintenanceId(item.id);
    try {
      const underMaintenance = item.status === "Under maintenance";
      await api.put(`/equipment/${item.id}`, {
        maintenance: !underMaintenance,
        ...(underMaintenance ? { active: true } : {}),
      });
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setMaintenanceId(null);
    }
  };

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (!data) {
    return (
      <main className="container py-4">
        <h1 className="h4 mb-3">Staff dashboard</h1>
        <div className="alert alert-danger" role="alert">{error || "Dashboard data could not be loaded."}</div>
        <button type="button" className="btn btn-primary" onClick={() => load(true)}>Try again</button>
      </main>
    );
  }

  const { stats, needs_attention: attention } = data;
  const cards = [
    { label: "Pending", value: stats.pending, detail: "Requests to review", to: "/bookings" },
    { label: "Bookings today", value: stats.bookings_today, detail: "Approved slots", to: "/bookings" },
    {
      label: "Most used equipment",
      value: stats.most_used?.equipment || "None yet",
      detail: stats.most_used ? `${stats.most_used.count} bookings in the last 30 days` : "No approved bookings in the last 30 days",
      to: stats.most_used ? `/equipment/${stats.most_used.id}` : "/reports",
    },
    { label: "Overdue", value: stats.overdue, detail: "Returns past due", to: "/issues" },
    { label: "Currently issued", value: stats.issued, detail: "Awaiting return", to: "/issues" },
    { label: "Unpaid fines", value: money(stats.unpaid_fines_total), detail: `${stats.unpaid_fines_count} unpaid bills`, to: "/fines" },
  ];

  const today = new Date();
  const todayBookings = data.schedule.filter((booking) => sameDay(booking.start_time, today));
  const scheduleByDay = data.schedule.reduce((groups, booking) => {
    const key = new Date(booking.start_time).toDateString();
    if (!groups[key]) groups[key] = [];
    groups[key].push(booking);
    return groups;
  }, {});
  const chartMax = Math.max(1, ...data.usage.map((row) => row.count));
  const hasAttention = attention.overdue.length || attention.due_today.length || attention.unpaid_fines.length;

  return (
    <main className="container py-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h4 mb-0">Staff dashboard</h1>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => load()} disabled={refreshing} aria-busy={refreshing}>
          {refreshing && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <motion.div
        className="row row-cols-1 row-cols-sm-2 row-cols-xl-3 g-3 mb-4"
        initial={reduceMotion ? false : "hidden"}
        animate="visible"
        variants={{ visible: { transition: { staggerChildren: reduceMotion ? 0 : 0.04 } } }}
      >
        {cards.map((card) => (
          <motion.div className="col" key={card.label} variants={cardVariants} transition={quickTransition}>
            <Link to={card.to} className="card card-body dashboard-stat motion-card h-100">
              <span className="text-secondary small">{card.label}</span>
              <span className="dashboard-stat-value fs-3 fw-semibold">
                {card.label === "Unpaid fines"
                  ? <CountUp value={stats.unpaid_fines_total} format={money} />
                  : typeof card.value === "number" ? <CountUp value={card.value} /> : card.value}
              </span>
              <span className="text-secondary small">{card.detail}</span>
            </Link>
          </motion.div>
        ))}
      </motion.div>

      <div className="row g-4">
        <div className="col-lg-8 d-grid gap-4 align-content-start">
          <section className="card card-body motion-card">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h2 className="h5 mb-0">Pending requests</h2>
              <Link to="/bookings" className="btn btn-sm btn-outline-primary">All requests ({stats.pending})</Link>
            </div>
            {data.pending_requests.length ? (
              <div className="list-group list-group-flush">
                <AnimatePresence initial={false}>
                {data.pending_requests.map((booking) => (
                  <motion.div
                    className={`list-group-item px-0 ${highlightedRows.has(`pending-${booking.id}`) ? "dashboard-new-item" : ""} ${reviewFeedback?.id === booking.id ? `review-flash-${reviewFeedback.status}` : ""}`}
                    key={booking.id}
                    layout
                    variants={rowVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    transition={quickTransition}
                    onAnimationComplete={() => clearHighlight(`pending-${booking.id}`)}
                  >
                    <div className="d-flex flex-wrap gap-3 justify-content-between align-items-start">
                      <div>
                        <div className="fw-semibold">{booking.student} · {booking.equipment}</div>
                        <div className="text-secondary small">
                          {dateTime(booking.start_time)} – {clock(booking.end_time)}
                        </div>
                        {booking.overlap && (
                          <div className="small text-danger mt-1" role="alert">
                            Overlaps an approved slot. Approval is blocked.
                          </div>
                        )}
                      </div>
                      <div className="d-flex flex-wrap gap-2 align-items-center">
                        {rejectingId === booking.id ? (
                          <>
                            <RejectionReasonField
                              id={`rejection-reason-${booking.id}`}
                              value={reasonType}
                              onChange={setReasonType}
                              customMessage={reason}
                              onCustomMessageChange={setReason}
                              disabled={workingId === booking.id}
                            />
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              disabled={!getRejectionMessage(reasonType, reason) || workingId === booking.id}
                              aria-busy={workingId === booking.id}
                              onClick={() => review(booking, "rejected")}
                            >
                              {workingId === booking.id && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                              Confirm
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-link"
                              disabled={workingId === booking.id}
                              onClick={() => { setRejectingId(null); setReasonType(""); setReason(""); }}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              disabled={booking.overlap || workingId === booking.id}
                              aria-busy={workingId === booking.id}
                              title={booking.overlap ? "This request overlaps an approved slot" : undefined}
                              onClick={() => review(booking, "approved")}
                            >
                              {workingId === booking.id && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                              Approve
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              disabled={workingId === booking.id}
                              aria-busy={workingId === booking.id}
                              onClick={() => { setRejectingId(booking.id); setReasonType(""); setReason(""); }}
                            >
                              {workingId === booking.id && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
                </AnimatePresence>
              </div>
            ) : (
              <p className="text-secondary mb-0">No pending requests. New student requests will appear here.</p>
            )}
          </section>

          <section className="card card-body motion-card">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h2 className="h5 mb-0">Upcoming 7 days</h2>
              <Link to="/calendar" className="btn btn-sm btn-outline-secondary">Calendar</Link>
            </div>
            {todayBookings.length === 0 && data.schedule.length > 0 && (
              <p className="text-secondary">
                {stats.bookings_today ? "No more bookings today." : "No bookings today."} Next: {data.schedule[0].equipment}, {dateTime(data.schedule[0].start_time)}.
              </p>
            )}
            {Object.entries(scheduleByDay).length ? (
              <div className="d-grid gap-3">
                {Object.entries(scheduleByDay).map(([day, bookings]) => (
                  <div key={day}>
                    <h3 className="h6 text-secondary">{dateLabel(bookings[0].start_time)}</h3>
                    <div className="list-group list-group-flush">
                      {bookings.map((booking) => (
                        <div className="list-group-item px-0 py-2" key={booking.id}>
                          <div className="d-flex justify-content-between gap-3">
                            <span className="fw-semibold">{booking.equipment}</span>
                            <span className="text-nowrap">{clock(booking.start_time)} – {clock(booking.end_time)}</span>
                          </div>
                          <div className="text-secondary small">{booking.student}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-secondary mb-0">
                {stats.bookings_today
                  ? "No upcoming bookings. Today's approved slots have passed."
                  : "No bookings today. No approved bookings are scheduled for the next 7 days."}
              </p>
            )}
          </section>

          <section className="card card-body motion-card">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h2 className="h5 mb-0">Bookings per equipment</h2>
              <span className="text-secondary small">Approved · last 30 days</span>
            </div>
            {data.usage.length ? (
              <div className="dashboard-chart" role="list" aria-label="Bookings per equipment in the last 30 days">
                {data.usage.map((row) => (
                  <div className="dashboard-chart-row" key={row.id} role="listitem">
                    <span className="dashboard-chart-name" title={row.equipment}>{row.equipment}</span>
                    <div
                      className="progress flex-grow-1"
                      role="progressbar"
                      aria-label={`${row.equipment}: ${row.count} bookings`}
                      aria-valuenow={row.count}
                      aria-valuemin="0"
                      aria-valuemax={chartMax}
                    >
                      <motion.div
                        className="progress-bar"
                        initial={reduceMotion ? false : { width: 0 }}
                        animate={{ width: `${(row.count / chartMax) * 100}%` }}
                        transition={{ duration: reduceMotion ? 0 : 0.22 }}
                      />
                    </div>
                    <span className="dashboard-chart-count">{row.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-secondary mb-0">Add equipment to see booking activity here.</p>
            )}
          </section>
        </div>

        <div className="col-lg-4 d-grid gap-4 align-content-start">
          <section className="card card-body motion-card">
            <h2 className="h5 mb-3">Needs attention</h2>
            {!hasAttention && <p className="text-secondary mb-0">No overdue returns, items due today, or unpaid fines.</p>}
            {attention.overdue.length > 0 && (
              <div className="mb-3">
                <h3 className="h6 text-danger">Overdue returns ({stats.overdue})</h3>
                <div className="list-group list-group-flush">
                  {attention.overdue.map((row) => (
                    <Link to="/issues" className={`list-group-item list-group-item-action px-0 ${highlightedRows.has(`overdue-${row.id}`) ? "dashboard-new-item" : ""}`} key={row.id} onAnimationEnd={() => clearHighlight(`overdue-${row.id}`)}>
                      <span className="fw-semibold">{row.equipment}</span>
                      <span className="d-block small text-secondary">{row.student} · due {dateTime(row.due)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {attention.due_today.length > 0 && (
              <div className="mb-3">
                <h3 className="h6">Due today</h3>
                <div className="list-group list-group-flush">
                  {attention.due_today.map((row) => (
                    <Link to="/issues" className="list-group-item list-group-item-action px-0" key={row.id}>
                      <span className="fw-semibold">{row.equipment}</span>
                      <span className="d-block small text-secondary">{row.student} · due {clock(row.due)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {attention.unpaid_fines.length > 0 && (
              <div>
                <h3 className="h6">Unpaid fines ({stats.unpaid_fines_count})</h3>
                <div className="list-group list-group-flush">
                  {attention.unpaid_fines.map((fine) => (
                    <Link to={`/fines/${fine.id}`} className="list-group-item list-group-item-action px-0" key={fine.id}>
                      <span className="fw-semibold">{fine.equipment} · {money(fine.amount)}</span>
                      <span className="d-block small text-secondary">{fine.student}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            <Link to="/fines" className="btn btn-sm btn-outline-primary mt-3">Open fines</Link>
          </section>

          <section className="card card-body motion-card">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h2 className="h5 mb-0">Equipment status</h2>
              <Link to="/manage" className="btn btn-sm btn-outline-secondary">Manage</Link>
            </div>
            {data.equipment_status.length ? (
              <div className="dashboard-equipment-list">
                {data.equipment_status.map((item) => (
                  <div className="d-flex justify-content-between align-items-center gap-2 py-2 border-bottom" key={item.id}>
                    <div className="min-w-0">
                      <div className="fw-semibold text-truncate">{item.name}</div>
                      <span className={`badge text-bg-${badgeStyle[item.status]}`}>{item.status}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary flex-shrink-0"
                      disabled={maintenanceId === item.id}
                      aria-busy={maintenanceId === item.id}
                      onClick={() => toggleMaintenance(item)}
                    >
                      {maintenanceId === item.id && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
                      {maintenanceId === item.id
                        ? "Saving…"
                        : item.status === "Under maintenance" ? "Mark available" : "Maintenance"}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-secondary mb-0">No equipment has been added yet.</p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
