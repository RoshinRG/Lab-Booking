import { useState } from "react";
import api, { errorText } from "../api";

const pad = (n) => String(n).padStart(2, "0");

// Date -> value for <input type="datetime-local">
const toInput = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

const clock = (v) => new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const dayTime = (d) => d.toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Earliest start at or after `from` where a slot of `length` ms clears every approved booking
const nextFree = (from, length, slots) => {
  let start = from.getTime();
  const approved = slots
    .filter((s) => s.status === "approved")
    .map((s) => ({ start: new Date(s.start_time).getTime(), end: new Date(s.end_time).getTime() }))
    .sort((a, b) => a.start - b.start);
  for (const s of approved) {
    if (start < s.end && start + length > s.start) start = s.end;
  }
  return new Date(start);
};

export default function BookingForm({ item, initialStart, initialEnd, onDone, onCancel }) {
  const [start, setStart] = useState(initialStart ? toInput(initialStart) : "");
  const [end, setEnd] = useState(initialEnd ? toInput(initialEnd) : "");
  const [purpose, setPurpose] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(null);

  const now = toInput(new Date());
  const problems = {};
  if (!start) problems.start = "Choose a start time.";
  else if (start < now) problems.start = "The start time can't be in the past.";
  if (!end) problems.end = "Choose an end time.";
  else if (start && end <= start) problems.end = "The end time must be after the start time.";
  const show = (field) => touched && problems[field];

  const showConflict = async () => {
    try {
      const { data } = await api.get(`/equipment/${item.id}/bookings`);
      const s = new Date(start);
      const e = new Date(end);
      const clashing = data.data.filter(
        (b) => b.status === "approved" && new Date(b.start_time) < e && new Date(b.end_time) > s
      );
      setConflict({ clashing, length: e - s, suggestion: nextFree(s, e - s, data.data) });
    } catch {
      setError("That slot is already booked. Try a different time.");
    }
  };

  const useSuggestion = () => {
    setStart(toInput(conflict.suggestion));
    setEnd(toInput(new Date(conflict.suggestion.getTime() + conflict.length)));
    setConflict(null);
  };

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    setError("");
    setConflict(null);
    if (Object.keys(problems).length) return;
    if (!purpose.trim()) {
      setError("Purpose is required.");
      return;
    }

    setBusy(true);
    try {
      await api.post("/bookings", { equipment_id: item.id, start_time: start, end_time: end, purpose: purpose.trim() });
      onDone();
    } catch (err) {
      if (err.response?.status === 409) await showConflict();
      else setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card card-body shadow-sm" onSubmit={submit} noValidate>
      <h2 className="h5">Book {item.name}</h2>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      {conflict && (
        <div className="alert alert-warning" role="alert">
          <p className="mb-2 fw-semibold">That time is already booked.</p>
          <ul className="mb-2 ps-3">
            {conflict.clashing.map((b) => (
              <li key={b.id}>{clock(b.start_time)} – {clock(b.end_time)} on {new Date(b.start_time).toLocaleDateString()}</li>
            ))}
          </ul>
          <button type="button" className="btn btn-sm btn-primary" onClick={useSuggestion}>
            Use the next free slot: {dayTime(conflict.suggestion)}
          </button>
        </div>
      )}

      <div className="row g-3 mb-3">
        <div className="col-md-6">
          <label htmlFor="start" className="form-label">Start</label>
          <input
            id="start"
            type="datetime-local"
            className={`form-control ${show("start") ? "is-invalid" : ""}`}
            min={now}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          {show("start") && <div className="invalid-feedback">{problems.start}</div>}
        </div>
        <div className="col-md-6">
          <label htmlFor="end" className="form-label">End</label>
          <input
            id="end"
            type="datetime-local"
            className={`form-control ${show("end") ? "is-invalid" : ""}`}
            min={start || now}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
          {show("end") && <div className="invalid-feedback">{problems.end}</div>}
        </div>
      </div>

      <label htmlFor="booking-purpose" className="form-label">Purpose</label>
      <textarea id="booking-purpose" className="form-control mb-3" rows="3" maxLength="500" required value={purpose} onChange={(e) => setPurpose(e.target.value)} />

      <div className="d-flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}>
          {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
          {busy ? "Sending request…" : "Request booking"}
        </button>
        <button type="button" className="btn btn-outline-secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
