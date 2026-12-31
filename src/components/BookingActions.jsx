import { useEffect, useState } from "react";
import api from "../api";

const message = (e) => e.response?.data?.error || "Request failed. Try again.";
const pad = (n) => String(n).padStart(2, "0");
const day = (d, add = 0) => {
  const x = new Date(d);
  x.setDate(x.getDate() + add);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};

function calendarUrl(b, name) {
  const compact = (d) => d.replaceAll("-", "");
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `Lab booking: ${name}`,
    dates: `${compact(day(b.start_time))}/${compact(day(b.end_time, 1))}`,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

// booking needs: id, equipment_id, status, start_time, end_time, issued, returned
export default function BookingActions({ booking: b, name, onChange }) {
  const [mode, setMode] = useState("");
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const upcoming = !b.issued && ["pending", "approved"].includes(b.status) && new Date(b.start_time) > new Date();
  const active = b.issued && !b.returned && new Date(b.end_time) > new Date();

  async function run(request, done) {
    setBusy(true);
    setMsg("");
    try {
      await request();
      setMode("");
      setForm({});
      setMsg(done);
      onChange?.();
    } catch (e) {
      setMsg(message(e));
    }
    setBusy(false);
  }

  const change = (action, done) => run(() => api.post(`/extras/bookings/${b.id}/${action}`, form), done);

  function submit(e) {
    e.preventDefault();
    if (mode === "reschedule") return change("reschedule", "Rescheduled. Waiting for approval.");
    if (mode === "extend") return change("extend", "Extension requested");
    const data = new FormData();
    data.append("equipment_id", b.equipment_id);
    data.append("note", form.note);
    if (form.photo) data.append("photo", form.photo);
    run(() => api.post("/extras/faults", data), "Fault reported");
  }

  const dateInput = (key, label, min) => (
    <label>{label}
      <input className="form-control" type="date" required min={min} value={form[key] || ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <div>
      <div className="d-flex flex-wrap gap-2">
        {upcoming && <>
          <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => window.confirm("Cancel this booking?") && change("cancel", "Cancelled")}>Cancel</button>
          <button className="btn btn-sm btn-outline-secondary" onClick={() => setMode("reschedule")}>Reschedule</button>
        </>}
        {active && <button className="btn btn-sm btn-outline-secondary" onClick={() => setMode("extend")}>Extend</button>}
        {b.issued && <button className="btn btn-sm btn-outline-warning" onClick={() => setMode("fault")}>Report fault</button>}
        {b.status === "approved" && !b.returned && <a className="btn btn-sm btn-outline-primary" href={calendarUrl(b, name)} target="_blank" rel="noreferrer">Add to Calendar</a>}
      </div>

      {mode && (
        <form className="d-grid gap-2 mt-2" onSubmit={submit}>
          {mode === "reschedule" && <>{dateInput("start", "New start", day(new Date(), 1))}{dateInput("end", "New end", form.start || day(new Date(), 1))}</>}
          {mode === "extend" && dateInput("end", "Keep until", day(b.end_time, 1))}
          {mode === "fault" && <>
            <textarea className="form-control" required maxLength={500} placeholder="What's wrong?" value={form.note || ""} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            <input className="form-control" type="file" accept="image/jpeg,image/png" onChange={(e) => setForm({ ...form, photo: e.target.files[0] })} />
          </>}
          <div className="d-flex gap-2">
            <button className="btn btn-sm btn-success" disabled={busy}>Submit</button>
            <button type="button" className="btn btn-sm btn-light" onClick={() => setMode("")}>Close</button>
          </div>
        </form>
      )}
      {msg && <small role="status" className="d-block mt-1">{msg}</small>}
    </div>
  );
}

export function StudentRequests() {
  const [data, setData] = useState({ extensions: [], faults: [] });
  const [error, setError] = useState("");

  const load = () => api.get("/extras/staff").then((r) => setData(r.data)).catch((e) => setError(message(e)));
  useEffect(() => { load(); }, []);

  const decide = (id, decision) =>
    api.post(`/extras/extensions/${id}/${decision}`).then(load).catch((e) => setError(message(e)));

  async function photo(id) {
    try {
      const { data: blob } = await api.get(`/extras/faults/${id}/photo`, { responseType: "blob" });
      window.location.assign(URL.createObjectURL(blob));
    } catch (e) {
      setError(message(e));
    }
  }

  const date = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  return (
    <main className="container py-4">
      {error && <p className="alert alert-danger">{error}</p>}
      <h2>Extension requests</h2>
      {!data.extensions.length && <p>No pending requests.</p>}
      {data.extensions.map((x) => (
        <div key={x.id} className="card card-body mb-2">
          {x.student}: {x.equipment}, {date(x.from)} → {date(x.to)}
          <div className="d-flex gap-2 mt-2">
            <button className="btn btn-sm btn-success" onClick={() => decide(x.id, "approve")}>Approve</button>
            <button className="btn btn-sm btn-outline-danger" onClick={() => decide(x.id, "reject")}>Reject</button>
          </div>
        </div>
      ))}
      <h2 className="mt-4">Fault reports</h2>
      {!data.faults.length && <p>No faults reported.</p>}
      {data.faults.map((f) => (
        <div key={f.id} className="card card-body mb-2">
          <b>{f.equipment}</b> {f.note}
          {f.photo && <button className="btn btn-sm btn-link align-self-start" onClick={() => photo(f.id)}>View photo</button>}
        </div>
      ))}
    </main>
  );
}