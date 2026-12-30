import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import api, { errorText } from "../api";
import { SkeletonRows } from "./LoadingSkeleton";
import { calendarVariants, fadeVariants, modalVariants, quickTransition, shakeVariants, successVariants, toastVariants } from "../utils/motion";

const HALF_HOUR = 30;
const HOUR_HEIGHT = 56;
const SLOT_MS = HALF_HOUR * 60 * 1000;
const pad = (value) => String(value).padStart(2, "0");
const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const atMinutes = (day, minutes) => {
  const date = new Date(`${dayKey(day)}T00:00:00`);
  date.setMinutes(minutes);
  return date;
};
const addDays = (date, amount) => {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
};
const mondayOf = (date) => addDays(date, -((date.getDay() + 6) % 7));
const timeLabel = (value) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(value);
const dateLabel = (value, options = { weekday: "short", day: "numeric", month: "short" }) =>
  new Intl.DateTimeFormat("en-IN", options).format(value);
const equipmentAvailable = (item) => item?.active !== false && !item?.maintenance;

function getEnd(booking) {
  return new Date(booking.effective_end_time || booking.end_time);
}

function conflicts(bookings, start, end) {
  return bookings.some((booking) =>
    new Date(booking.start_time) < end && getEnd(booking) > start,
  );
}

function mergeMinutes(intervals) {
  const sorted = intervals.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let end = -1;
  for (const [start, finish] of sorted) {
    if (finish <= end) continue;
    total += finish - Math.max(start, end);
    end = finish;
  }
  return total;
}

function displayStatus(booking) {
  return booking.mine ? "Mine" : booking.status === "approved" ? "Approved" : "Pending";
}

export default function Calendar() {
  const [equipment, setEquipment] = useState([]);
  const [selected, setSelected] = useState("");
  const [slots, setSlots] = useState([]);
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [view, setView] = useState("week");
  const [startHour, setStartHour] = useState(8);
  const [endHour, setEndHour] = useState(18);
  const [equipmentSearch, setEquipmentSearch] = useState("");
  const [loadingEquipment, setLoadingEquipment] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [now, setNow] = useState(() => new Date());
  const [dragSelection, setDragSelection] = useState(null);
  const dragRef = useRef(null);
  const skipClickRef = useRef(false);

  useEffect(() => {
    let current = true;
    api.get("/equipment", { params: { include_unavailable: "true" } })
      .then(({ data }) => {
        if (!current) return;
        setEquipment(data.data);
        if (data.data.length) setSelected(String(data.data[0].id));
        else setLoadingSlots(false);
      })
      .catch((err) => {
        if (current) {
          setError(errorText(err));
          setLoadingSlots(false);
        }
      })
      .finally(() => { if (current) setLoadingEquipment(false); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!selected) return undefined;
    let current = true;
    api.get(`/equipment/${selected}/bookings`)
      .then(({ data }) => { if (current) setSlots(data.data); })
      .catch((err) => { if (current) setError(errorText(err)); })
      .finally(() => { if (current) setLoadingSlots(false); });
    return () => { current = false; };
  }, [selected]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const selectedItem = equipment.find((item) => String(item.id) === selected);
  const categories = [...new Set(equipment.map((item) => item.category))].sort((a, b) => a.localeCompare(b));
  const matchingEquipment = equipment.filter((item) =>
    `${item.name} ${item.category}`.toLowerCase().includes(equipmentSearch.trim().toLowerCase()),
  );
  const equipmentGroups = categories
    .map((category) => ({
      category,
      items: matchingEquipment.filter((item) => item.category === category),
    }))
    .filter((group) => group.items.length);
  const days = Array.from({ length: 7 }, (_, index) => addDays(mondayOf(anchorDate), index));
  const hourCount = endHour - startHour;
  const slotCount = hourCount * 2;
  const rangeStart = startHour * 60;
  const rangeEnd = endHour * 60;
  const isAvailable = equipmentAvailable(selectedItem);
  const unavailableReason = selectedItem?.maintenance ? "Under maintenance" : "Disabled";

  const reloadSlots = async () => {
    if (!selected) return;
    setError("");
    setLoadingSlots(true);
    try {
      const { data } = await api.get(`/equipment/${selected}/bookings`);
      setSlots(data.data);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoadingSlots(false);
    }
  };

  const openDraft = (start, end) => {
    if (!selectedItem || !equipmentAvailable(selectedItem)) return;
    if (start < now) {
      setError("Choose a future time to request a booking.");
      return;
    }
    if (conflicts(slots, start, end)) {
      setError("That time overlaps an existing booking. Choose a free slot.");
      return;
    }
    setError("");
    setDraft({
      start_time: `${dayKey(start)}T${pad(start.getHours())}:${pad(start.getMinutes())}`,
      end_time: `${dayKey(end)}T${pad(end.getHours())}:${pad(end.getMinutes())}`,
      purpose: "",
    });
  };

  const chooseSlot = (day, index) => {
    const start = atMinutes(day, rangeStart + index * HALF_HOUR);
    openDraft(start, new Date(start.getTime() + SLOT_MS));
  };

  const submitBooking = async (event) => {
    event.preventDefault();
    const start = new Date(draft.start_time);
    const end = new Date(draft.end_time);
    if (start < now) {
      setError("Bookings cannot start in the past.");
      return;
    }
    if (end <= start) {
      setError("End time must be after start time.");
      return;
    }
    if (conflicts(slots, start, end)) {
      setError("That time overlaps an existing booking. Choose a free slot.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api.post("/bookings", {
        equipment_id: Number(selected),
        start_time: draft.start_time,
        end_time: draft.end_time,
        purpose: draft.purpose.trim(),
      });
      setDraft(null);
      setToast("Booking request sent for staff approval.");
      await reloadSlots();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const prev = () => {
    if (view === "month") {
      setAnchorDate(new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 1, 1));
    } else setAnchorDate(addDays(anchorDate, -7));
  };
  const next = () => {
    if (view === "month") {
      setAnchorDate(new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 1));
    } else setAnchorDate(addDays(anchorDate, 7));
  };
  const changeEquipment = (event) => {
    const value = event.target.value;
    setSelected(value);
    setSlots([]);
    setLoadingSlots(Boolean(value));
    setError("");
  };

  const dayBookings = (day) => {
    const begin = new Date(day);
    begin.setHours(0, 0, 0, 0);
    const finish = addDays(begin, 1);
    return slots
      .filter((booking) => new Date(booking.start_time) < finish && getEnd(booking) > begin)
      .sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
  };

  const monthDays = useMemo(() => {
    const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const firstCell = mondayOf(first);
    return Array.from({ length: 42 }, (_, index) => addDays(firstCell, index));
  }, [anchorDate]);

  const monthState = (day) => {
    if (!isAvailable) return "full";
    const start = atMinutes(day, rangeStart);
    const end = atMinutes(day, rangeEnd);
    const blocks = dayBookings(day)
      .map((booking) => [
        Math.max(start.getTime(), new Date(booking.start_time).getTime()),
        Math.min(end.getTime(), getEnd(booking).getTime()),
      ])
      .filter(([from, to]) => to > from);
    if (!blocks.length) return "free";
    const booked = mergeMinutes(blocks.map(([from, to]) => [(from - start.getTime()) / 60000, (to - start.getTime()) / 60000]));
    return booked >= rangeEnd - rangeStart ? "full" : "partly";
  };

  const nextFree = useMemo(() => {
    if (!selectedItem || !equipmentAvailable(selectedItem)) return null;
    for (let dayOffset = 0; dayOffset < 31; dayOffset += 1) {
      const day = addDays(now, dayOffset);
      const dayStart = new Date(day);
      dayStart.setHours(startHour, 0, 0, 0);
      const dayEnd = new Date(day);
      dayEnd.setHours(endHour, 0, 0, 0);
      let candidate = dayStart;
      if (dayOffset === 0 && now > candidate) {
        const rounded = Math.ceil((now.getHours() * 60 + now.getMinutes()) / HALF_HOUR) * HALF_HOUR;
        candidate = atMinutes(day, rounded);
      }
      while (candidate.getTime() + SLOT_MS <= dayEnd.getTime()) {
        const finish = new Date(candidate.getTime() + SLOT_MS);
        if (candidate >= now && !conflicts(slots, candidate, finish)) return { start: candidate, end: finish };
        candidate = new Date(candidate.getTime() + SLOT_MS);
      }
    }
    return null;
  }, [endHour, now, selectedItem, slots, startHour]);

  const freeSlotsFor = (day) => {
    const dayEvents = dayBookings(day);
    return Array.from({ length: slotCount }, (_, index) => {
      const start = atMinutes(day, rangeStart + index * HALF_HOUR);
      const end = new Date(start.getTime() + SLOT_MS);
      return start >= now && !conflicts(dayEvents, start, end) ? { start, end, index } : null;
    }).filter(Boolean);
  };

  const startDrag = (day, index, event) => {
    if (event.button !== 0 || !isAvailable) return;
    const start = atMinutes(day, rangeStart + index * HALF_HOUR);
    const end = new Date(start.getTime() + SLOT_MS);
    if (start < now || conflicts(slots, start, end)) return;
    dragRef.current = { date: dayKey(day), first: index, last: index };
    setDragSelection({ date: dayKey(day), first: index, last: index });
  };

  const extendDrag = (day, index) => {
    if (!dragRef.current || dragRef.current.date !== dayKey(day)) return;
    dragRef.current.last = index;
    setDragSelection({ ...dragRef.current });
  };

  const finishDrag = () => {
    const selection = dragRef.current;
    if (!selection) return;
    dragRef.current = null;
    setDragSelection(null);
    if (selection.first === selection.last) return;
    const first = Math.min(selection.first, selection.last);
    const last = Math.max(selection.first, selection.last) + 1;
    const day = new Date(`${selection.date}T00:00:00`);
    const start = atMinutes(day, rangeStart + first * HALF_HOUR);
    const end = atMinutes(day, rangeStart + last * HALF_HOUR);
    skipClickRef.current = true;
    setTimeout(() => { skipClickRef.current = false; }, 0);
    openDraft(start, end);
  };

  const heading = view === "month"
    ? dateLabel(anchorDate, { month: "long", year: "numeric" })
    : `${dateLabel(days[0])} – ${dateLabel(days[6])}`;
  const todayKey = dayKey(now);

  return (
    <main className="container py-4 slot-calendar">
      <header className="calendar-page-heading">
        <div>
          <span className="calendar-eyebrow">STUDENT LAB PORTAL</span>
          <h1>Slot calendar</h1>
          <p>Find a free time and request equipment without leaving the calendar.</p>
        </div>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={reloadSlots} disabled={loadingSlots || !selected}>
          {loadingSlots ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      <section className="calendar-toolbar card card-body">
        <div className="calendar-equipment-picker">
          <label htmlFor="calendar-equipment-search" className="form-label">Equipment</label>
          <input
            id="calendar-equipment-search"
            className="form-control calendar-equipment-search"
            type="search"
            placeholder="Search equipment or category"
            value={equipmentSearch}
            onChange={(event) => setEquipmentSearch(event.target.value)}
          />
          <select className="form-select mt-2" aria-label="Choose equipment" value={selected} onChange={changeEquipment} disabled={loadingEquipment}>
            <option value="">Select equipment</option>
            {selectedItem && !matchingEquipment.some((item) => item.id === selectedItem.id) && (
              <option value={selectedItem.id}>{selectedItem.name} · selected</option>
            )}
            {equipmentGroups.map((group) => (
              <optgroup label={group.category} key={group.category}>
                {group.items.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.name}{equipmentAvailable(item) ? "" : " · Unavailable"}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <label className="calendar-jump">
          <span className="form-label">Jump to date</span>
          <input
            className="form-control"
            type="date"
            value={dayKey(anchorDate)}
            onChange={(event) => event.target.value && setAnchorDate(new Date(`${event.target.value}T00:00:00`))}
          />
        </label>
        <div className="calendar-hours">
          <label><span className="form-label">Show from</span>
            <select className="form-select" value={startHour} onChange={(event) => setStartHour(Number(event.target.value))}>
              {Array.from({ length: 24 }, (_, hour) => hour).filter((hour) => hour < endHour).map((hour) => (
                <option key={hour} value={hour}>{dateLabel(atMinutes(anchorDate, hour * 60), { hour: "numeric" })}</option>
              ))}
            </select>
          </label>
          <label><span className="form-label">Until</span>
            <select className="form-select" value={endHour} onChange={(event) => setEndHour(Number(event.target.value))}>
              {Array.from({ length: 24 }, (_, index) => index + 1).filter((hour) => hour > startHour).map((hour) => (
                <option key={hour} value={hour}>{hour === 24 ? "12 AM" : dateLabel(atMinutes(anchorDate, hour * 60), { hour: "numeric" })}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {error && <div className="alert alert-danger mt-3" role="alert">{error}</div>}

      {selectedItem && (
        <section className={`next-free-banner ${isAvailable ? "" : "is-unavailable"}`}>
          <span className="next-free-icon" aria-hidden="true">{isAvailable ? "✦" : "!"}</span>
          <div>
            <span className="calendar-eyebrow">{isAvailable ? "NEXT FREE SLOT · 30 MINUTES" : "EQUIPMENT STATUS"}</span>
            <strong>
              {isAvailable
                ? nextFree ? `${dateLabel(nextFree.start, { weekday: "long", day: "numeric", month: "short" })}, ${timeLabel(nextFree.start)} – ${timeLabel(nextFree.end)}`
                  : "No free slot found in the next 30 days"
                : `${selectedItem.name} is ${unavailableReason.toLowerCase()}.`}
            </strong>
          </div>
          {isAvailable && nextFree && (
            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openDraft(nextFree.start, nextFree.end)}>
              Book this slot
            </button>
          )}
        </section>
      )}

      <section className="calendar-schedule card">
        <div className="calendar-schedule-heading">
          <div>
            <span className="calendar-eyebrow">{view === "week" ? "WEEK VIEW" : "MONTH VIEW"}</span>
            <h2>{heading}</h2>
          </div>
          <div className="calendar-heading-actions">
            <div className="calendar-view-switch" role="group" aria-label="Calendar view">
              <button type="button" className={view === "week" ? "active" : ""} aria-pressed={view === "week"} onClick={() => setView("week")}>
                {view === "week" && <motion.span className="calendar-view-highlight" layoutId="calendar-view-highlight" transition={quickTransition} />}Week
              </button>
              <button type="button" className={view === "month" ? "active" : ""} aria-pressed={view === "month"} onClick={() => setView("month")}>
                {view === "month" && <motion.span className="calendar-view-highlight" layoutId="calendar-view-highlight" transition={quickTransition} />}Month
              </button>
            </div>
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setAnchorDate(new Date())}>Today</button>
            <button type="button" className="btn btn-outline-secondary btn-sm" aria-label="Previous period" onClick={prev}>‹</button>
            <button type="button" className="btn btn-outline-secondary btn-sm" aria-label="Next period" onClick={next}>›</button>
          </div>
        </div>

        <div className="calendar-legend" aria-label="Booking statuses">
          <span><i className="is-approved" /> Approved</span>
          <span><i className="is-pending" /> Pending</span>
          <span><i className="is-mine" /> Mine</span>
          <span><i className="is-unavailable" /> Unavailable</span>
          <span><i className="is-free" /> Free · click or drag to book</span>
        </div>

        <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={loadingEquipment || loadingSlots ? "loading" : !selectedItem ? "empty" : `${view}-${heading}`}
          variants={calendarVariants}
          initial="initial"
          animate="animate"
          exit="exit"
        >
        {loadingEquipment || loadingSlots ? (
          <div className="calendar-loading"><SkeletonRows count={4} columns={3} /></div>
        ) : !selectedItem ? (
          <div className="calendar-empty">
            {equipment.length ? "No equipment matches your search. Try a different name or category." : "No equipment is available yet. Contact lab staff if you think this is a mistake."}
          </div>
        ) : view === "week" ? (
          <>
            <div className="calendar-week-scroll">
              <div
                className="calendar-week-grid"
                onPointerUp={finishDrag}
              >
                <div className="calendar-time-axis">
                  <div className="calendar-day-head calendar-time-spacer" />
                  {Array.from({ length: hourCount }, (_, index) => (
                    <div className="calendar-time-label" key={index}>
                      {dateLabel(atMinutes(anchorDate, (startHour + index) * 60), { hour: "numeric" })}
                    </div>
                  ))}
                </div>
                {days.map((day) => {
                  const key = dayKey(day);
                  const events = dayBookings(day);
                  const gridStart = atMinutes(day, rangeStart);
                  const gridEnd = atMinutes(day, rangeEnd);
                  const blocks = events.map((booking) => {
                    const start = new Date(booking.start_time);
                    const end = getEnd(booking);
                    const shownStart = new Date(Math.max(start.getTime(), gridStart.getTime()));
                    const shownEnd = new Date(Math.min(end.getTime(), gridEnd.getTime()));
                    if (shownEnd <= shownStart) return null;
                    const top = (shownStart.getTime() - gridStart.getTime()) / 3_600_000 * HOUR_HEIGHT;
                    const height = Math.max(18, (shownEnd.getTime() - shownStart.getTime()) / 3_600_000 * HOUR_HEIGHT);
                    const status = displayStatus(booking);
                    return (
                      <article
                        className={`calendar-booking-block is-${status.toLowerCase()}`}
                        style={{ top, height }}
                        key={booking.id}
                        title={`${status} · ${timeLabel(start)}–${timeLabel(end)}`}
                      >
                        <strong>{status}</strong>
                        <span>{timeLabel(start)} – {timeLabel(end)}</span>
                      </article>
                    );
                  }).filter(Boolean);
                  const outside = events.filter((booking) =>
                    new Date(booking.start_time) < gridStart || getEnd(booking) > gridEnd,
                  );
                  return (
                    <section className="calendar-day-column" key={key}>
                      <header className={`calendar-day-head ${key === todayKey ? "is-today" : ""}`}>
                        <span>{dateLabel(day, { weekday: "short" })}</span>
                        <strong>{day.getDate()}</strong>
                      </header>
                      <div className={`calendar-day-grid ${!isAvailable ? "is-disabled" : ""}`} style={{ height: hourCount * HOUR_HEIGHT }}>
                        {Array.from({ length: slotCount }, (_, index) => {
                          const start = atMinutes(day, rangeStart + index * HALF_HOUR);
                          const end = new Date(start.getTime() + SLOT_MS);
                          const occupied = conflicts(events, start, end);
                          const past = start < now;
                          const selectedDrag = dragSelection?.date === key
                            && index >= Math.min(dragSelection.first, dragSelection.last)
                            && index <= Math.max(dragSelection.first, dragSelection.last);
                          return (
                            <button
                              type="button"
                              className={`calendar-free-cell ${occupied ? "is-occupied" : ""} ${past ? "is-past" : ""} ${selectedDrag ? "is-dragging" : ""}`}
                              style={{ top: index * HOUR_HEIGHT / 2, height: HOUR_HEIGHT / 2 }}
                              aria-label={`${occupied ? "Booked" : "Free"} ${dateLabel(day)}, ${timeLabel(start)}`}
                              disabled={!isAvailable || occupied || past}
                              key={index}
                              onPointerDown={(event) => startDrag(day, index, event)}
                              onPointerEnter={() => extendDrag(day, index)}
                              onClick={() => {
                                if (skipClickRef.current) {
                                  skipClickRef.current = false;
                                  return;
                                }
                                chooseSlot(day, index);
                              }}
                            />
                          );
                        })}
                        {blocks}
                        {!isAvailable && <div className="calendar-unavailable-overlay">{unavailableReason}</div>}
                      </div>
                      {outside.length > 0 && (
                        <div className="calendar-outside-hours">
                          <span>Outside shown hours</span>
                          {outside.map((booking) => (
                            <small key={booking.id}>{displayStatus(booking)} · {timeLabel(new Date(booking.start_time))}–{timeLabel(getEnd(booking))}</small>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
            <div className="calendar-agenda">
              {days.map((day) => {
                const events = dayBookings(day);
                const freeTimes = isAvailable ? freeSlotsFor(day) : [];
                return (
                  <section className="calendar-agenda-day" key={dayKey(day)}>
                    <div className="calendar-agenda-heading">
                      <h3>{dateLabel(day, { weekday: "long", day: "numeric", month: "long" })}</h3>
                      <span>{events.length} booking(s)</span>
                    </div>
                    {!isAvailable && <p className="calendar-agenda-unavailable">{unavailableReason}</p>}
                    {events.map((booking) => (
                      <div className="calendar-agenda-event" key={booking.id}>
                        <span className={`calendar-status-dot is-${displayStatus(booking).toLowerCase()}`} />
                        <strong>{displayStatus(booking)}</strong>
                        <span>{timeLabel(new Date(booking.start_time))} – {timeLabel(getEnd(booking))}</span>
                      </div>
                    ))}
                    {isAvailable && freeTimes.length > 0 && (
                      <details className="calendar-agenda-free-times">
                        <summary>{events.length ? "Show free times" : "Free · show times"} ({freeTimes.length})</summary>
                        <div>
                          {freeTimes.map(({ start, end, index }) => (
                            <button type="button" className="calendar-agenda-free" key={index} onClick={() => chooseSlot(day, index)}>
                              {timeLabel(start)} – {timeLabel(end)} <span>Book →</span>
                            </button>
                          ))}
                        </div>
                      </details>
                    )}
                    {isAvailable && !events.length && !freeTimes.length && (
                      <p className="calendar-agenda-empty">No upcoming free times in the displayed hours.</p>
                    )}
                  </section>
                );
              })}
            </div>
          </>
        ) : (
          <div className="calendar-month-scroll">
            <div className="calendar-month-grid">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <div className="calendar-month-weekday" key={day}>{day}</div>)}
              {monthDays.map((day) => {
                const key = dayKey(day);
                const state = monthState(day);
                const isCurrentMonth = day.getMonth() === anchorDate.getMonth();
                return (
                  <button
                    type="button"
                    className={`calendar-month-day is-${state} ${!isCurrentMonth ? "is-other-month" : ""} ${key === todayKey ? "is-today" : ""} ${key === dayKey(anchorDate) ? "is-selected" : ""}`}
                    key={key}
                    aria-label={`${dateLabel(day, { weekday: "long", day: "numeric", month: "long" })}: ${state}`}
                    onClick={() => setAnchorDate(day)}
                  >
                    <span>{day.getDate()}</span>
                    <small>{state === "partly" ? "Partly booked" : state === "full" ? "Full" : "Free"}</small>
                    <i />
                  </button>
                );
              })}
            </div>
            <div className="calendar-month-key"><span className="is-free">Free</span><span className="is-partly">Partly booked</span><span className="is-full">Full / unavailable</span></div>
            <div className="calendar-month-agenda">
              <h3>{dateLabel(anchorDate, { weekday: "long", day: "numeric", month: "long" })}</h3>
              {dayBookings(anchorDate).length ? dayBookings(anchorDate).map((booking) => (
                <div className="calendar-agenda-event" key={booking.id}>
                  <span className={`calendar-status-dot is-${displayStatus(booking).toLowerCase()}`} />
                  <strong>{displayStatus(booking)}</strong>
                  <span>{timeLabel(new Date(booking.start_time))} – {timeLabel(getEnd(booking))}</span>
                </div>
              )) : <p className="calendar-agenda-empty">Free during the shown hours.</p>}
              {isAvailable && freeSlotsFor(anchorDate).length > 0 && (
                <details className="calendar-agenda-free-times">
                  <summary>Show free times ({freeSlotsFor(anchorDate).length})</summary>
                  <div>
                    {freeSlotsFor(anchorDate).map(({ start, end, index }) => (
                      <button type="button" className="calendar-agenda-free" key={index} onClick={() => chooseSlot(anchorDate, index)}>
                        {timeLabel(start)} – {timeLabel(end)} <span>Book →</span>
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </div>
          </div>
        )}
        </motion.div>
        </AnimatePresence>
      </section>

      <AnimatePresence>
      {draft && (
        <motion.div className="calendar-modal-backdrop" onClick={() => !saving && setDraft(null)} variants={fadeVariants} initial="initial" animate="animate" exit="exit">
          <motion.section className="calendar-booking-modal" role="dialog" aria-modal="true" aria-labelledby="calendar-modal-title" onClick={(event) => event.stopPropagation()} variants={modalVariants} initial="initial" animate="animate" exit="exit">
            <div className="calendar-modal-heading">
              <div><span className="calendar-eyebrow">NEW REQUEST</span><h2 id="calendar-modal-title">Book a slot</h2></div>
              <button type="button" className="btn-close" aria-label="Close" disabled={saving} onClick={() => setDraft(null)} />
            </div>
            <p className="calendar-modal-equipment">{selectedItem?.name} <span>· {selectedItem?.category}</span></p>
            <form onSubmit={submitBooking}>
              <label className="form-label" htmlFor="calendar-start">Start</label>
              <input id="calendar-start" className="form-control" type="datetime-local" required value={draft.start_time} onChange={(event) => setDraft({ ...draft, start_time: event.target.value })} />
              <label className="form-label mt-3" htmlFor="calendar-end">End</label>
              <input id="calendar-end" className="form-control" type="datetime-local" required value={draft.end_time} onChange={(event) => setDraft({ ...draft, end_time: event.target.value })} />
              <label className="form-label mt-3" htmlFor="calendar-purpose">Purpose</label>
              <textarea id="calendar-purpose" className="form-control" rows="3" maxLength="500" required value={draft.purpose} onChange={(event) => setDraft({ ...draft, purpose: event.target.value })} />
              {error && <motion.div className="alert alert-danger mt-3" role="alert" variants={shakeVariants} initial="initial" animate="animate">{error}</motion.div>}
              <div className="calendar-modal-actions">
                <button type="button" className="btn btn-outline-secondary" disabled={saving} onClick={() => setDraft(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving} aria-busy={saving}>
                  {saving && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                  {saving ? "Sending…" : "Request booking"}
                </button>
              </div>
            </form>
          </motion.section>
        </motion.div>
      )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && <motion.div className="calendar-toast" role="status" variants={toastVariants} initial="initial" animate="animate" exit="exit"><motion.span className="success-check" variants={successVariants} initial="initial" animate="animate">✓</motion.span>{toast}</motion.div>}
      </AnimatePresence>
    </main>
  );
}
