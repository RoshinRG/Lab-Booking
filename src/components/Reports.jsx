import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import api, { errorText } from "../api";
import { money, staffDate } from "../utils/staffFormat";
import { SkeletonRows } from "./LoadingSkeleton";
import { cardVariants, quickTransition, rowVariants } from "../utils/motion";

const PAGE_SIZE = 12;

function localISO(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function csvValue(value) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function exportCSV(rows, from, to) {
  const columns = ["Equipment", "Total requests", "Approved", "Pending", "Rejected"];
  const values = rows.map((row) => [row.equipment, row.total, row.approved, row.pending, row.rejected]);
  const csv = [columns, ...values].map((line) => line.map(csvValue).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `booking-report-${from}-to-${to}.csv`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function dateRange(from, to) {
  const current = new Date(`${from}T00:00:00`);
  const last = new Date(`${to}T00:00:00`);
  const days = [];
  while (current <= last) {
    days.push(localISO(current));
    current.setDate(current.getDate() + 1);
  }
  return days;
}

export default function Reports() {
  const today = new Date();
  const defaultTo = localISO(today);
  const fromDate = new Date(today);
  fromDate.setDate(fromDate.getDate() - 29);
  const defaultFrom = localISO(fromDate);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [appliedRange, setAppliedRange] = useState({ from: defaultFrom, to: defaultTo });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [showZero, setShowZero] = useState(false);
  const [sort, setSort] = useState({ key: "total", direction: -1 });
  const [page, setPage] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    api.get("/reports", { params: appliedRange })
      .then(({ data }) => { if (current) setReport(data.data); })
      .catch((err) => { if (current) setError(errorText(err)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [appliedRange]);

  const applyRange = (event) => {
    event.preventDefault();
    if (from && to && from <= to) {
      setPage(0);
      setAppliedRange({ from, to });
    }
  };

  const rows = report?.equipment || [];
  const filtered = rows
    .filter((row) => showZero || row.total > 0)
    .filter((row) => row.equipment.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      const first = a[sort.key] ?? "";
      const second = b[sort.key] ?? "";
      const comparison = typeof first === "number"
        ? first - second
        : String(first).localeCompare(String(second));
      return comparison * sort.direction;
    });
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const visibleRows = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const total = (key) => filtered.reduce((sum, row) => sum + Number(row[key] || 0), 0);
  const topEquipment = rows
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total || a.equipment.localeCompare(b.equipment))
    .slice(0, 10);
  const maxEquipmentCount = Math.max(1, ...topEquipment.map((row) => row.total));
  const dailyCounts = new Map((report?.daily || []).map((row) => [row.date, row.count]));
  const days = report ? dateRange(report.from, report.to) : [];
  const maxDailyCount = Math.max(1, ...days.map((day) => dailyCounts.get(day) || 0));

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
        <h1 className="h4 mb-0">Booking report</h1>
        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-outline-primary btn-sm"
            disabled={loading || !report}
            onClick={() => exportCSV(filtered, report.from, report.to)}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            disabled={loading}
            onClick={() => setAppliedRange({ from, to })}
          >
            Refresh
          </button>
        </div>
      </div>

      <form className="row g-2 align-items-end mb-4" onSubmit={applyRange}>
        <div className="col-sm-5 col-md-3">
          <label htmlFor="report-from" className="form-label">From</label>
          <input id="report-from" type="date" className="form-control" value={from} max={to} required onChange={(event) => setFrom(event.target.value)} />
        </div>
        <div className="col-sm-5 col-md-3">
          <label htmlFor="report-to" className="form-label">To</label>
          <input id="report-to" type="date" className="form-control" value={to} min={from} required onChange={(event) => setTo(event.target.value)} />
        </div>
        <div className="col-sm-2">
          <button className="btn btn-primary" type="submit" disabled={!from || !to || from > to}>Apply</button>
        </div>
      </form>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {loading ? <SkeletonRows count={6} columns={4} /> : report && (
        <>
          <div className="row row-cols-1 row-cols-sm-2 row-cols-xl-4 g-3 mb-4">
            <div className="col"><motion.div className="card card-body motion-card h-100" variants={cardVariants} initial="hidden" animate="visible"><span className="text-secondary">Requests</span><strong className="fs-4">{report.summary.requests}</strong></motion.div></div>
            <div className="col"><motion.div className="card card-body motion-card h-100" variants={cardVariants} initial="hidden" animate="visible"><span className="text-secondary">Approval rate</span><strong className="fs-4">{report.summary.approval_rate}%</strong><small className="text-secondary">Of approved and rejected requests</small></motion.div></div>
            <div className="col"><motion.div className="card card-body motion-card h-100" variants={cardVariants} initial="hidden" animate="visible"><span className="text-secondary">Most used equipment</span><strong className="fs-5">{report.summary.most_used?.equipment || "–"}</strong><small className="text-secondary">{report.summary.most_used ? `${report.summary.most_used.count} bookings` : "No bookings in this range"}</small></motion.div></div>
            <div className="col"><motion.div className="card card-body motion-card h-100" variants={cardVariants} initial="hidden" animate="visible"><span className="text-secondary">Fines collected</span><strong className="fs-4">{money(report.summary.fines_collected)}</strong></motion.div></div>
          </div>

          <div className="row g-3 mb-4">
            <div className="col-lg-6">
              <section className="card card-body h-100">
                <h2 className="h6">Top 10 equipment</h2>
                {topEquipment.length ? (
                  <div className="report-bars">
                    {topEquipment.map((row) => (
                      <div className="report-bar-row" key={row.id}>
                        <span className="report-bar-label" title={row.equipment}>{row.equipment}</span>
                        <progress
                          className="report-progress"
                          max={maxEquipmentCount}
                          value={row.total}
                          aria-label={`${row.equipment}: ${row.total} bookings`}
                        />
                        <span className="report-bar-value">{row.total}</span>
                      </div>
                    ))}
                  </div>
                ) : <p className="text-secondary mb-0">No bookings in this date range.</p>}
              </section>
            </div>
            <div className="col-lg-6">
              <section className="card card-body h-100">
                <h2 className="h6">Bookings over time</h2>
                {report.summary.requests ? (
                  <div className="report-timeline" role="img" aria-label="Daily booking counts">
                    {days.map((day) => {
                      const count = dailyCounts.get(day) || 0;
                      const barHeight = count ? Math.max(3, (count / maxDailyCount) * 100) : 2;
                      return (
                        <div className="report-day" key={day} title={`${staffDate(day)}: ${count} bookings`}>
                          <div className="report-day-column">
                            <svg className="report-day-bar" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                              <rect x="0" y={100 - barHeight} width="100" height={barHeight} />
                            </svg>
                          </div>
                          <span className="report-day-count">{count || ""}</span>
                          <span className="report-day-label">{new Date(`${day}T00:00:00`).getDate()}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : <p className="text-secondary mb-0">No booking activity in this date range.</p>}
              </section>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-3">
            <div>
              <label htmlFor="report-search" className="form-label">Search equipment</label>
              <input id="report-search" type="search" className="form-control" placeholder="Equipment name" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
            </div>
            <label className="form-check mb-2">
              <input className="form-check-input" type="checkbox" checked={showZero} onChange={(event) => { setShowZero(event.target.checked); setPage(0); }} />
              <span className="form-check-label">Show equipment with zero bookings</span>
            </label>
          </div>

          {!filtered.length ? (
            <p className="text-secondary">{rows.length ? "No equipment matches the search." : "No equipment is available for this report."}</p>
          ) : (
            <>
              <div className="table-responsive d-none d-lg-block">
                <table className="table table-striped align-middle">
                  <thead><tr>
                    {heading("Equipment", "equipment")}
                    {heading("Total requests", "total")}
                    {heading("Approved", "approved")}
                    {heading("Pending", "pending")}
                    {heading("Rejected", "rejected")}
                  </tr></thead>
                  <tbody>
                    <AnimatePresence initial={false}>
                    {visibleRows.map((row) => (
                      <motion.tr key={row.id} layout variants={rowVariants} initial="hidden" animate="visible" exit="exit" transition={quickTransition}>
                        <td>{row.equipment}</td><td className="text-end">{row.total}</td>
                        <td className="text-end">{row.approved}</td><td className="text-end">{row.pending}</td>
                        <td className="text-end">{row.rejected}</td>
                      </motion.tr>
                    ))}
                    </AnimatePresence>
                  </tbody>
                  <tfoot className="fw-bold"><tr>
                    <td>Filtered total</td><td className="text-end">{total("total")}</td>
                    <td className="text-end">{total("approved")}</td><td className="text-end">{total("pending")}</td>
                    <td className="text-end">{total("rejected")}</td>
                  </tr></tfoot>
                </table>
              </div>
              <div className="d-grid gap-3 d-lg-none">
                <AnimatePresence initial={false}>
                {visibleRows.map((row) => (
                  <motion.article className="card card-body motion-card" key={row.id} layout variants={rowVariants} initial="hidden" animate="visible" exit="exit" transition={quickTransition}>
                    <h2 className="h6">{row.equipment}</h2>
                    <dl className="row mb-0">
                      <dt className="col-6">Total requests</dt><dd className="col-6">{row.total}</dd>
                      <dt className="col-6">Approved</dt><dd className="col-6">{row.approved}</dd>
                      <dt className="col-6">Pending</dt><dd className="col-6">{row.pending}</dd>
                      <dt className="col-6">Rejected</dt><dd className="col-6">{row.rejected}</dd>
                    </dl>
                  </motion.article>
                ))}
                </AnimatePresence>
                <article className="card card-body fw-bold">
                  <h2 className="h6">Filtered total</h2>
                  <span>Total {total("total")} · Approved {total("approved")} · Pending {total("pending")} · Rejected {total("rejected")}</span>
                </article>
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
        </>
      )}
    </main>
  );
}
