import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import api, { errorText } from "../api";
import FormUI from "../utils/FormUI";
import { money, staffDateTime } from "../utils/staffFormat";
import { SkeletonRows } from "./LoadingSkeleton";
import { fadeVariants, modalVariants, quickTransition, rowVariants, shakeVariants, successVariants, toastVariants } from "../utils/motion";
import SharedDrawer from "./SharedDrawer";

const DAMAGE_TYPES = ["Broken", "Missing parts", "Not working", "Lost", "Cosmetic"];
const PER_PAGE = 10;

async function fetchFines(isStaff) {
  const requests = [api.get("/fines")];
  if (isStaff) requests.push(api.get("/issues"));
  const [fineResponse, issueResponse] = await Promise.all(requests);
  return { fines: fineResponse.data.data, issues: issueResponse?.data.data || [] };
}

export default function Fines() {
  const isStaff = localStorage.getItem("role") === "staff";
  const location = useLocation();
  const navigate = useNavigate();
  const [fines, setFines] = useState([]);
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState({ key: "created_at", direction: -1 });
  const [page, setPage] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(Boolean(location.state?.prefill));
  const [prefill, setPrefill] = useState(location.state?.prefill || null);
  const [drawerKey, setDrawerKey] = useState(0);
  const [paying, setPaying] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  const load = async () => {
    setError("");
    setRefreshing(true);
    try {
      const data = await fetchFines(isStaff);
      setFines(data.fines);
      setIssues(data.issues);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let current = true;
    fetchFines(isStaff)
      .then((data) => {
        if (current) {
          setFines(data.fines);
          setIssues(data.issues);
        }
      })
      .catch((err) => { if (current) setError(errorText(err)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [isStaff]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const clearPrefill = () => {
    setDrawerOpen(false);
    setPrefill(null);
    if (location.state?.prefill) navigate(location.pathname, { replace: true, state: null });
  };

  const openRecord = (initial = null) => {
    setError("");
    setPrefill(initial);
    setDrawerKey((value) => value + 1);
    setDrawerOpen(true);
  };

  const record = async (values) => {
    await api.post("/fines", {
      ...values,
      issue_id: Number(values.issue_id),
      amount: Number(values.amount),
    });
    clearPrefill();
    setToast("Fine recorded");
    await load();
  };

  const confirmPayment = async () => {
    setBusy(true);
    setError("");
    try {
      await api.put(`/fines/${paying.id}/pay`, { payment_method: paying.method });
      setPaying(null);
      setToast("Payment recorded");
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const fields = [
    {
      name: "issue_id",
      label: "Equipment and student",
      options: issues.map((issue) => ({
        value: String(issue.id),
        label: `${issue.equipment} – ${issue.student} (${staffDateTime(issue.issued_at)})`,
      })),
    },
    { name: "damage_type", label: "Type of damage", options: DAMAGE_TYPES.map((value) => ({ value, label: value })) },
    { name: "description", label: "What happened", required: false },
    { name: "amount", label: "Fine amount (₹)", type: "number", step: "0.01", min: "0.01" },
  ];

  const searchText = (fine) => `${fine.id} ${fine.student || ""} ${fine.equipment} ${fine.damage_type}`.toLowerCase();
  const filtered = fines
    .filter((fine) => status === "all" || fine.status === status)
    .filter((fine) => searchText(fine).includes(query.trim().toLowerCase()))
    .filter((fine) => (!from || fine.created_at.slice(0, 10) >= from) && (!to || fine.created_at.slice(0, 10) <= to))
    .sort((a, b) => {
      const first = a[sort.key] ?? "";
      const second = b[sort.key] ?? "";
      const comparison = sort.key === "amount" ? Number(first) - Number(second) : String(first).localeCompare(String(second));
      return comparison * sort.direction;
    });
  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, pages - 1);
  const pageRows = filtered.slice(currentPage * PER_PAGE, (currentPage + 1) * PER_PAGE);
  const unpaid = fines.filter((fine) => fine.status === "unpaid");
  const paid = fines.filter((fine) => fine.status === "paid");
  const unpaidTotal = unpaid.reduce((sum, fine) => sum + Number(fine.amount), 0);
  const paidTotal = paid.reduce((sum, fine) => sum + Number(fine.amount), 0);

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

  const actions = (fine) => (
    <div className="d-flex flex-wrap gap-2">
      <Link to={`/fines/${fine.id}`} className="btn btn-sm btn-outline-primary">View bill</Link>
      {isStaff && fine.status === "unpaid" && (
        <button type="button" className="btn btn-sm btn-success" onClick={() => setPaying({ id: fine.id, method: "cash" })}>
          Record payment
        </button>
      )}
    </div>
  );

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h4 mb-0">{isStaff ? "Damage fines" : "My fines"}</h1>
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={load} disabled={refreshing}>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
          {isStaff && <button type="button" className="btn btn-primary btn-sm" onClick={() => openRecord()}>Record damage</button>}
        </div>
      </div>

      <div className="row row-cols-1 row-cols-md-3 g-3 mb-4">
        <div className="col"><div className="card card-body motion-card h-100"><span className="text-secondary">Unpaid</span><strong className="fs-4">{money(unpaidTotal)}</strong></div></div>
        <div className="col"><div className="card card-body motion-card h-100"><span className="text-secondary">Collected</span><strong className="fs-4">{money(paidTotal)}</strong></div></div>
        <div className="col"><div className="card card-body motion-card h-100"><span className="text-secondary">Open fines</span><strong className="fs-4">{unpaid.length}</strong></div></div>
      </div>

      <div className="row g-2 align-items-end mb-3">
        <div className="col-lg-5">
          <label htmlFor="fine-search" className="form-label">Search</label>
          <input id="fine-search" type="search" className="form-control" placeholder="Bill, student, equipment, or damage" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
        </div>
        <div className="col-sm-4 col-lg-2">
          <label htmlFor="fine-status" className="form-label">Status</label>
          <select id="fine-status" className="form-select" value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }}>
            <option value="all">All statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
          </select>
        </div>
        <div className="col-sm-4 col-lg-2">
          <label htmlFor="fine-from" className="form-label">From</label>
          <input id="fine-from" type="date" className="form-control" value={from} onChange={(event) => { setFrom(event.target.value); setPage(0); }} />
        </div>
        <div className="col-sm-4 col-lg-2">
          <label htmlFor="fine-to" className="form-label">To</label>
          <input id="fine-to" type="date" className="form-control" value={to} onChange={(event) => { setTo(event.target.value); setPage(0); }} />
        </div>
      </div>

      {error && <motion.div key={error} className="alert alert-danger" role="alert" variants={shakeVariants} initial="initial" animate="animate">{error}</motion.div>}
      {loading ? (
        <SkeletonRows count={5} columns={4} />
      ) : !filtered.length ? (
        <p className="text-secondary">{fines.length ? "No fines match these filters." : "No fines have been recorded yet."}</p>
      ) : (
        <>
          <div className="table-responsive d-none d-lg-block">
            <table className="table table-striped align-middle">
              <thead>
                <tr>
                  {heading("Bill", "id")}
                  {heading("Equipment", "equipment")}
                  {isStaff && heading("Student", "student")}
                  {heading("Damage", "damage_type")}
                  {heading("Amount", "amount")}
                  {heading("Status", "status")}
                  {heading("Date", "created_at")}
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                {pageRows.map((fine) => (
                  <motion.tr key={fine.id} layout variants={rowVariants} initial="hidden" animate="visible" exit="exit" transition={quickTransition}>
                    <td>#{fine.id}</td>
                    <td>{fine.equipment}</td>
                    {isStaff && <td>{fine.student}</td>}
                    <td>{fine.damage_type}</td>
                    <td>{money(fine.amount)}</td>
                    <td><span className={`badge text-bg-${fine.status === "paid" ? "success" : "danger"}`}>{fine.status}</span></td>
                    <td>{staffDateTime(fine.created_at)}</td>
                    <td>{actions(fine)}</td>
                  </motion.tr>
                ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
          <div className="d-grid gap-3 d-lg-none">
            <AnimatePresence initial={false}>
            {pageRows.map((fine) => (
              <motion.article className="card card-body motion-card" key={fine.id} layout variants={rowVariants} initial="hidden" animate="visible" exit="exit" transition={quickTransition}>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <h2 className="h6">Bill #{fine.id} · {fine.equipment}</h2>
                  <span className={`badge text-bg-${fine.status === "paid" ? "success" : "danger"}`}>{fine.status}</span>
                </div>
                <p className="mb-1">{fine.damage_type} · {money(fine.amount)}</p>
                {isStaff && <p className="small text-secondary mb-2">{fine.student}</p>}
                <p className="small text-secondary">{staffDateTime(fine.created_at)}</p>
                {actions(fine)}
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

      <SharedDrawer open={drawerOpen} onClose={clearPrefill} title="Record damage fine" size="md">
            {issues.length ? (
              <FormUI
                key={drawerKey}
                className="staff-fine-form"
                fields={fields}
                initial={prefill ? {
                  issue_id: String(prefill.issue_id),
                  damage_type: prefill.damage_type,
                  description: prefill.description || "",
                  amount: "",
                } : undefined}
                submitLabel="Create fine"
                onSubmit={record}
              />
            ) : (
              <p className="text-secondary">Issue an item before recording a damage fine.</p>
            )}
      </SharedDrawer>

      <AnimatePresence>
      {paying && (
        [
          <motion.div key="payment-backdrop" className="modal-backdrop fade show" onClick={() => setPaying(null)} variants={fadeVariants} initial="initial" animate="animate" exit="exit" />,
          <motion.div key="payment-dialog" className="modal d-block" role="dialog" aria-modal="true" aria-labelledby="payment-title" tabIndex="-1" onClick={() => setPaying(null)} variants={fadeVariants} initial="initial" animate="animate" exit="exit">
            <motion.div className="modal-dialog modal-dialog-centered" onClick={(event) => event.stopPropagation()} variants={modalVariants} initial="initial" animate="animate" exit="exit">
              <div className="modal-content">
                <div className="modal-header">
                  <h2 className="modal-title h5" id="payment-title">Confirm payment</h2>
                  <button type="button" className="btn-close" aria-label="Close" onClick={() => setPaying(null)} />
                </div>
                <div className="modal-body">
                  {error && <div className="alert alert-danger" role="alert">{error}</div>}
                  <p>Record {money(fines.find((fine) => fine.id === paying.id)?.amount)} as paid now?</p>
                  <label htmlFor="payment-method" className="form-label">Payment method</label>
                  <select id="payment-method" className="form-select" value={paying.method} onChange={(event) => setPaying({ ...paying, method: event.target.value })}>
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                  </select>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={() => setPaying(null)}>Cancel</button>
                  <button type="button" className="btn btn-success" disabled={busy} onClick={confirmPayment} aria-busy={busy}>
                    {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                    {busy ? "Saving…" : "Confirm payment"}
                  </button>
                </div>
              </div>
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
