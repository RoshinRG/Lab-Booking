import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router-dom";
import api, { errorText } from "../api";
import { SkeletonRows } from "./LoadingSkeleton";
import { cardVariants, fadeVariants, modalVariants, quickTransition, rowVariants, successVariants, toastVariants } from "../utils/motion";

const PER_PAGE = 12;
const LABELS = {
  available: "Available",
  issued: "Issued",
  maintenance: "Under maintenance",
  disabled: "Disabled",
};

const stateOf = (item) => {
  if (item.maintenance) return "maintenance";
  if (!item.active) return "disabled";
  return item.issued ? "issued" : "available";
};

const stateFields = (state) => ({
  active: state !== "disabled",
  maintenance: state === "maintenance",
});

const icon = (category) =>
  /chem|bio/i.test(category) ? "🧪" : /electr|embed|iot/i.test(category) ? "🔌" : /mech|workshop/i.test(category) ? "⚙️" : "🧰";
const fmt = (value) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

async function fetchEquipment() {
  const [equipmentResponse, bookingsResponse, issuesResponse] = await Promise.all([
    api.get("/equipment"),
    api.get("/bookings"),
    api.get("/issues"),
  ]);
  const issues = issuesResponse.data.data;
  const issueByBooking = new Map(issues.map((issue) => [issue.booking_id, issue]));
  const bookingsByEquipment = new Map();
  const now = Date.now();

  for (const booking of bookingsResponse.data.data) {
    const issue = issueByBooking.get(booking.id);
    const ended = new Date(booking.end_time).getTime() < now;
    const row = {
      ...booking,
      issue_id: issue?.id,
      issued: Boolean(issue),
      returned_at: issue?.returned_at,
      status: issue?.returned_at ? "completed" : issue && ended ? "overdue" : booking.status,
      upcoming: new Date(booking.end_time).getTime() >= now && ["pending", "approved"].includes(booking.status),
    };
    if (!bookingsByEquipment.has(booking.equipment_id)) bookingsByEquipment.set(booking.equipment_id, []);
    bookingsByEquipment.get(booking.equipment_id).push(row);
  }

  return equipmentResponse.data.data.map((item) => {
    const history = bookingsByEquipment.get(item.id) || [];
    return {
      ...item,
      history,
      uses: history.length,
      issued: history.some((booking) => booking.issued && !booking.returned_at),
    };
  });
}

export default function ManageEquipment() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [grid, setGrid] = useState(false);
  const [sort, setSort] = useState({ key: "name", direction: 1 });
  const [page, setPage] = useState(0);
  const [form, setForm] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setError("");
    setRefreshing(true);
    try {
      setItems(await fetchEquipment());
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let current = true;
    fetchEquipment()
      .then((data) => { if (current) setItems(data); })
      .catch((err) => { if (current) setError(errorText(err)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const close = () => {
    setForm(null);
    setDetail(null);
    setError("");
  };

  const save = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    const selectedCategory = form.addingCategory ? form.newCategory.trim() : form.category.trim();
    if (!name || !selectedCategory) {
      setError("Enter an equipment name and category.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const body = {
        name,
        category: selectedCategory,
        ...stateFields(form.state),
        photo_url: form.photo_url,
        specifications: form.specifications,
        safety_rules: form.safety_rules,
        location: form.location,
      };
      if (form.id) await api.put(`/equipment/${form.id}`, body);
      else await api.post("/equipment", body);
      close();
      setToast(form.id ? "Changes saved" : "Equipment added");
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const saveState = async () => {
    setBusy(true);
    setError("");
    try {
      await api.put(`/equipment/${detail.item.id}`, stateFields(detail.confirmState));
      close();
      setToast("Equipment status updated");
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const categories = [...new Set(items.map((item) => item.category))].sort();
  const filtered = items
    .filter((item) => (!status || stateOf(item) === status) && (!category || item.category === category))
    .filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      const first = sort.key === "status" ? LABELS[stateOf(a)] : a[sort.key];
      const second = sort.key === "status" ? LABELS[stateOf(b)] : b[sort.key];
      return String(first ?? "").localeCompare(String(second ?? "")) * sort.direction;
    });

  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, pages - 1);
  const pageItems = filtered.slice(currentPage * PER_PAGE, (currentPage + 1) * PER_PAGE);
  const detailHistory = detail?.item.history || [];
  const upcoming = detailHistory.filter((booking) => booking.upcoming);
  const nextBooking = upcoming
    .filter((booking) => booking.status === "approved")
    .sort((a, b) => a.start_time.localeCompare(b.start_time))[0];

  const openForm = (item) => {
    setError("");
    setDetail(null);
    setForm(item ? {
      id: item.id,
      name: item.name,
      category: item.category,
      state: item.maintenance ? "maintenance" : item.active ? "active" : "disabled",
      photo_url: item.photo_url || "",
      specifications: item.specifications || "",
      safety_rules: item.safety_rules || "",
      location: item.location || "",
      addingCategory: false,
      newCategory: "",
    } : {
      name: "",
      category: "",
      state: "active",
      photo_url: "",
      specifications: "",
      safety_rules: "",
      location: "",
      addingCategory: false,
      newCategory: "",
    });
  };

  const openDetail = (item, confirmState = null) => {
    setError("");
    setForm(null);
    setDetail({ item, confirmState });
  };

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

  const actions = (item) => (
    <div className="d-flex flex-wrap gap-2">
      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openForm(item)}>Edit</button>
      {item.active && !item.maintenance ? (
        <>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openDetail(item, "maintenance")}>
            Maintenance
          </button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openDetail(item, "disabled")}>
            Disable
          </button>
        </>
      ) : (
        <button type="button" className="btn btn-sm btn-outline-success" disabled={busy} onClick={() => openDetail(item, "active")}>
          Enable
        </button>
      )}
      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openDetail(item)}>Details</button>
    </div>
  );

  const statusCards = [
    ["", "Total"],
    ...Object.entries(LABELS),
  ];

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <Link to="/" className="btn btn-sm btn-outline-secondary mb-2">Back to equipment</Link>
          <h1 className="h4 mb-0">Manage equipment</h1>
        </div>
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-outline-secondary" onClick={load} disabled={refreshing || busy}>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => openForm(null)}>Add equipment</button>
        </div>
      </div>

      <div className="row row-cols-2 row-cols-md-3 row-cols-xl-5 g-2 mb-3">
        {statusCards.map(([key, label]) => (
          <div className="col" key={label}>
            <button
              type="button"
              className={`card card-body w-100 text-start ${status === key ? "border-primary" : ""}`}
              onClick={() => { setStatus(key); setPage(0); }}
            >
              <span className="text-secondary small">{label}</span>
              <span className="fs-4 fw-semibold">
                {items.filter((item) => !key || stateOf(item) === key).length}
              </span>
            </button>
          </div>
        ))}
      </div>

      <div className="row g-2 align-items-end mb-3">
        <div className="col-md-5">
          <label htmlFor="equipment-search" className="form-label">Search</label>
          <input
            id="equipment-search"
            type="search"
            className="form-control"
            placeholder="Search by name"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(0); }}
          />
        </div>
        <div className="col-sm-6 col-md-3">
          <label htmlFor="equipment-category" className="form-label">Category</label>
          <select
            id="equipment-category"
            className="form-select"
            value={category}
            onChange={(event) => { setCategory(event.target.value); setPage(0); }}
          >
            <option value="">All categories</option>
            {categories.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
        <div className="col-sm-6 col-md-2">
          <label htmlFor="equipment-status" className="form-label">Status</label>
          <select
            id="equipment-status"
            className="form-select"
            value={status}
            onChange={(event) => { setStatus(event.target.value); setPage(0); }}
          >
            <option value="">All statuses</option>
            {Object.entries(LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className="col-md-2">
          <button type="button" className="btn btn-outline-secondary w-100" onClick={() => setGrid(!grid)}>
            {grid ? "Table view" : "Grid view"}
          </button>
        </div>
      </div>

      {error && !form && !detail && <div className="alert alert-danger" role="alert">{error}</div>}

      {loading ? (
        <SkeletonRows count={5} columns={4} />
      ) : !filtered.length ? (
        <p className="text-secondary">No equipment found. Clear the filters or add an item.</p>
      ) : grid ? (
        <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3">
          <AnimatePresence initial={false}>
          {pageItems.map((item) => (
            <motion.div className="col" key={item.id} layout variants={cardVariants} initial="hidden" animate="visible" exit="exit" transition={quickTransition}>
              <article className="card card-body motion-card h-100">
                <div className="d-flex justify-content-between gap-2">
                  <h2 className="h5">{icon(item.category)} {item.name}</h2>
                  <span className={`badge text-bg-${stateOf(item) === "available" ? "success" : stateOf(item) === "issued" ? "warning text-dark" : stateOf(item) === "maintenance" ? "danger" : "secondary"}`}>
                    {LABELS[stateOf(item)]}
                  </span>
                </div>
                <p className="text-secondary">{item.category} · Used {item.uses} times</p>
                {actions(item)}
              </article>
            </motion.div>
          ))}
          </AnimatePresence>
        </div>
      ) : (
        <div className="table-responsive">
          <table className="table table-striped align-middle">
            <thead>
              <tr>
                {heading("Name", "name")}
                {heading("Category", "category")}
                {heading("Status", "status")}
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
              {pageItems.map((item) => {
                const currentStatus = stateOf(item);
                const badge = currentStatus === "available" ? "success" : currentStatus === "issued" ? "warning text-dark" : currentStatus === "maintenance" ? "danger" : "secondary";
                return (
                  <motion.tr key={item.id} layout variants={rowVariants} initial="hidden" animate="visible" exit="exit" transition={quickTransition}>
                    <td>{icon(item.category)} {item.name}</td>
                    <td>{item.category}</td>
                    <td><span className={`badge text-bg-${badge}`}>{LABELS[currentStatus]}</span></td>
                    <td>{actions(item)}</td>
                  </motion.tr>
                );
              })}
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
      {(form || detail) && (
        [
          <motion.div key="equipment-modal-backdrop" className="modal-backdrop fade show" onClick={close} variants={fadeVariants} initial="initial" animate="animate" exit="exit" />,
          <motion.div key="equipment-modal-dialog" className="modal d-block" role="dialog" aria-modal="true" tabIndex="-1" onClick={close} variants={fadeVariants} initial="initial" animate="animate" exit="exit">
            <motion.div className="modal-dialog modal-dialog-centered modal-lg" onClick={(event) => event.stopPropagation()} variants={modalVariants} initial="initial" animate="animate" exit="exit">
              <div className="modal-content">
                <div className="modal-header">
                  <h2 className="modal-title h5">{form ? form.id ? "Edit equipment" : "Add equipment" : detail.item.name}</h2>
                  <button type="button" className="btn-close" aria-label="Close" onClick={close} />
                </div>
                <div className="modal-body">
                  {error && <div className="alert alert-danger" role="alert">{error}</div>}
                  {form ? (
                    <form className="d-grid gap-3" onSubmit={save}>
                      <div>
                        <label htmlFor="equipment-name" className="form-label">Name</label>
                        <input
                          id="equipment-name"
                          className="form-control"
                          required
                          value={form.name}
                          onChange={(event) => setForm({ ...form, name: event.target.value })}
                        />
                      </div>
                      <div>
                        <label htmlFor="equipment-form-category" className="form-label">Category</label>
                        <select
                          id="equipment-form-category"
                          className="form-select"
                          required={!form.addingCategory}
                          value={form.addingCategory ? "__new" : form.category}
                          onChange={(event) => setForm({
                            ...form,
                            addingCategory: event.target.value === "__new",
                            category: event.target.value === "__new" ? "" : event.target.value,
                          })}
                        >
                          <option value="">Choose a category</option>
                          {categories.map((value) => <option key={value} value={value}>{value}</option>)}
                          <option value="__new">Add new category</option>
                        </select>
                      </div>
                      {form.addingCategory && (
                        <div>
                          <label htmlFor="new-equipment-category" className="form-label">New category</label>
                          <input
                            id="new-equipment-category"
                            className="form-control"
                            required
                            value={form.newCategory}
                            onChange={(event) => setForm({ ...form, newCategory: event.target.value })}
                          />
                        </div>
                      )}
                      <div>
                        <label htmlFor="equipment-form-state" className="form-label">Status</label>
                        <select
                          id="equipment-form-state"
                          className="form-select"
                          value={form.state}
                          onChange={(event) => setForm({ ...form, state: event.target.value })}
                        >
                          <option value="active">Active</option>
                          <option value="maintenance">Under maintenance</option>
                          <option value="disabled">Disabled</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="equipment-photo-url" className="form-label">Photo URL</label>
                        <input
                          id="equipment-photo-url"
                          type="url"
                          maxLength="500"
                          className="form-control"
                          value={form.photo_url}
                          onChange={(event) => setForm({ ...form, photo_url: event.target.value })}
                        />
                      </div>
                      <div>
                        <label htmlFor="equipment-specifications" className="form-label">Specifications</label>
                        <textarea
                          id="equipment-specifications"
                          className="form-control"
                          rows="3"
                          maxLength="5000"
                          value={form.specifications}
                          onChange={(event) => setForm({ ...form, specifications: event.target.value })}
                        />
                      </div>
                      <div>
                        <label htmlFor="equipment-safety-rules" className="form-label">Safety rules</label>
                        <textarea
                          id="equipment-safety-rules"
                          className="form-control"
                          rows="3"
                          maxLength="5000"
                          value={form.safety_rules}
                          onChange={(event) => setForm({ ...form, safety_rules: event.target.value })}
                        />
                      </div>
                      <div>
                        <label htmlFor="equipment-location" className="form-label">Location</label>
                        <input
                          id="equipment-location"
                          maxLength="120"
                          className="form-control"
                          value={form.location}
                          onChange={(event) => setForm({ ...form, location: event.target.value })}
                        />
                      </div>
                      <button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}>
                        {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                        {busy ? "Saving…" : form.id ? "Save changes" : "Add equipment"}
                      </button>
                    </form>
                  ) : (
                    <>
                      {detail.confirmState ? (
                        <>
                          <p>
                            {upcoming.length
                              ? `${upcoming.length} upcoming booking(s) are affected. They will not be cancelled automatically.`
                              : "No upcoming bookings are affected."}
                          </p>
                          <button type="button" className="btn btn-primary" disabled={busy} onClick={saveState} aria-busy={busy}>
                            {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                            {busy ? "Saving…" : detail.confirmState === "disabled" ? "Disable equipment" : detail.confirmState === "maintenance" ? "Mark under maintenance" : "Enable equipment"}
                          </button>
                        </>
                      ) : (
                        <p>
                          Used {detail.item.uses} times. Next booking: {nextBooking ? fmt(nextBooking.start_time) : "none"}.
                        </p>
                      )}
                      <h3 className="h6 mt-4">{detail.confirmState ? "Upcoming bookings" : "Booking history"}</h3>
                      {(detail.confirmState ? upcoming : detailHistory).length ? (
                        <ul className="mb-0">
                          {(detail.confirmState ? upcoming : detailHistory).map((booking) => (
                            <li key={booking.id}>{booking.student}, {fmt(booking.start_time)} ({booking.status})</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-secondary mb-0">No booking history yet.</p>
                      )}
                    </>
                  )}
                </div>
                {!form && (
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={close}>Close</button>
                  </div>
                )}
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
