import { useState } from "react";

const keyOf = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const fromKey = (value) => value ? new Date(`${value}T00:00:00`) : null;
const firstOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1);
const labelOf = (date) => new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
}).format(date);

export default function DatePicker({ label, value, minDate, isDisabled, onChange }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => firstOfMonth(fromKey(value) || fromKey(minDate) || new Date()));
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  firstDay.setDate(firstDay.getDate() - ((firstDay.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(firstDay);
    day.setDate(firstDay.getDate() + index);
    return day;
  });
  const minimum = fromKey(minDate);
  const previousMonth = new Date(month.getFullYear(), month.getMonth() - 1, 1);
  const previousDisabled = minimum
    && previousMonth < firstOfMonth(minimum);

  const toggle = () => {
    if (!open && value) setMonth(firstOfMonth(fromKey(value)));
    setOpen(!open);
  };

  return (
    <div className="catalog-date-picker">
      <span className="form-label">{label}</span>
      <button
        type="button"
        className="catalog-date-trigger"
        aria-label={`${label}: ${value ? labelOf(fromKey(value)) : "choose a date"}`}
        aria-expanded={open}
        onClick={toggle}
      >
        <span>{value ? labelOf(fromKey(value)) : "Choose a date"}</span>
        <span aria-hidden="true">▦</span>
      </button>
      {open && (
        <div className="catalog-date-popover" role="dialog" aria-label={`Choose ${label.toLowerCase()}`}>
          <div className="catalog-date-header">
            <button type="button" aria-label="Previous month" disabled={previousDisabled} onClick={() => setMonth(previousMonth)}>‹</button>
            <strong>{new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(month)}</strong>
            <button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button>
          </div>
          <div className="catalog-date-grid">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <span className="catalog-date-weekday" key={day}>{day}</span>
            ))}
            {days.map((day) => {
              const dayKey = keyOf(day);
              const outsideMonth = day.getMonth() !== month.getMonth();
              const disabled = outsideMonth || dayKey < minDate || isDisabled(dayKey);
              return (
                <button
                  type="button"
                  key={dayKey}
                  className={`catalog-date-day ${outsideMonth ? "is-outside" : ""} ${dayKey === value ? "is-selected" : ""}`}
                  aria-label={labelOf(day)}
                  aria-pressed={dayKey === value}
                  disabled={disabled}
                  onClick={() => { onChange(dayKey); setOpen(false); }}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>
          <p className="catalog-date-hint">Past dates and booked days are disabled.</p>
        </div>
      )}
    </div>
  );
}
