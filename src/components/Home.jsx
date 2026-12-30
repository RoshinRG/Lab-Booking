import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Link, Navigate } from "react-router-dom";
import api, { errorText } from "../api";
import DatePicker from "./DatePicker";
import { SkeletonCardGrid } from "./LoadingSkeleton";
import { LAB_KITS } from "../config/labKits";
import { cardVariants, fadeVariants, feedbackVariants, quickTransition, shakeVariants, successVariants } from "../utils/motion";
import SharedDrawer from "./SharedDrawer";
import { equipmentIconUrl } from "../utils/equipmentIcons";

const dateValue = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const addDate = (value, days) => {
    const [year, month, day] = value.split("-").map(Number);
    return dateValue(new Date(year, month - 1, day + days));
};
const dateLabel = (value) => {
    const date = value instanceof Date
        ? value
        : new Date(`${String(value || "").slice(0, 10)}T00:00:00`);
    if (Number.isNaN(date.getTime())) return "Date unavailable";
    return new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
    }).format(date);
};
const equipmentAvailable = (item) => item?.active !== false && !item?.maintenance;

const equipmentIcon = (item) => {
    const type = `${item?.name || ""} ${item?.category || ""}`;
    if (/chem|bio|physics|spectrom|microscope/i.test(type)) return "⚗";
    if (/electr|embed|iot|network|circuit|power|motor/i.test(type)) return "⌁";
    if (/mech|workshop|robot|drone|lathe|milling/i.test(type)) return "⚙";
    if (/ai|data|computer|programming|server|gpu/i.test(type)) return "⌘";
    return "◇";
};

function EquipmentImage({ item, className = "", layoutId }) {
    const [failed, setFailed] = useState(false);
    const iconUrl = equipmentIconUrl(item);
    return (
        <motion.div layoutId={layoutId} className={`equipment-photo ${className}`} transition={quickTransition}>
            {item.photo_url && !failed
                ? <img src={item.photo_url} alt={item.name} loading="lazy" onError={() => setFailed(true)} />
                : iconUrl
                    ? <img className="equipment-icon" src={iconUrl} alt="" loading="lazy" />
                    : <span aria-hidden="true">{equipmentIcon(item)}</span>}
        </motion.div>
    );
}

export default function Home() {
    const isStaff = localStorage.getItem("role") === "staff";
    const [items, setItems] = useState([]);
    const [availability, setAvailability] = useState([]);
    const [selectedIds, setSelectedIds] = useState([]);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [purpose, setPurpose] = useState("");
    const [unpaidFines, setUnpaidFines] = useState(0);
    const [alert, setAlert] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(false);
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState("");
    const [detailsItem, setDetailsItem] = useState(null);
    const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
    const reduceMotion = useReducedMotion();
    const earliestBookingDate = dateValue(new Date());

    const load = useCallback(async () => {
        setLoading(true);
        setLoadError("");
        try {
            const [equipmentResponse, availabilityResponse, fineResponse] = await Promise.all([
                api.get("/equipment", { params: { include_unavailable: "true" } }),
                api.get("/equipment/availability"),
                api.get("/fines"),
            ]);
            setItems(equipmentResponse.data.data);
            setAvailability(availabilityResponse.data.data);
            setUnpaidFines(fineResponse.data.data
                .filter((fine) => fine.status === "unpaid")
                .reduce((total, fine) => total + Number(fine.amount), 0));
        } catch (error) {
            setLoadError(errorText(error));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    if (isStaff) return <Navigate to="/dashboard" replace />;

    const availableItems = items.filter(equipmentAvailable);
    const categories = [...new Set(items.map((item) => item.category))].sort((a, b) => a.localeCompare(b));
    const filteredItems = items.filter((item) =>
        (!category || item.category === category)
        && `${item.name} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase()),
    );
    const selectedItems = selectedIds.map((id) => items.find((item) => item.id === id)).filter(Boolean);
    const bookingsByEquipment = new Map();
    availability.forEach((booking) => {
        const rows = bookingsByEquipment.get(booking.equipment_id) || [];
        rows.push(booking);
        bookingsByEquipment.set(booking.equipment_id, rows);
    });

    const overlapsRange = (ids, from, through) => {
        if (!from || !through || through < from) return [];
        const start = new Date(`${from}T00:00:00`);
        const end = new Date(`${addDate(through, 1)}T00:00:00`);
        return ids.flatMap((id) => (bookingsByEquipment.get(id) || [])
            .filter((booking) => new Date(booking.start_time) < end
                && (booking.checked_out || new Date(booking.effective_end_time || booking.end_time) > start)));
    };
    const isBookedDate = (ids, day) => overlapsRange(ids, day, day).length > 0;
    const validDateRange = Boolean(startDate && endDate && endDate >= startDate);
    const dateConflicts = validDateRange ? overlapsRange(selectedIds, startDate, endDate) : [];
    const ownConflicts = dateConflicts.filter((booking) => booking.mine);
    const unavailableSelection = selectedItems.some((item) => !equipmentAvailable(item))
        || selectedItems.length !== selectedIds.length;

    const statusFor = (item) => {
        if (!equipmentAvailable(item)) {
            return { text: item.maintenance ? "Under maintenance" : "Disabled", available: false };
        }
        if (validDateRange) {
            const conflicts = overlapsRange([item.id], startDate, endDate);
            if (conflicts.length) return { text: "Booked for selected dates", available: false };
            return { text: "Available for selected dates", available: true };
        }
        const today = dateValue(new Date());
        const todayBookings = overlapsRange([item.id], today, today);
        if (todayBookings.some((booking) => booking.checked_out)) {
            return { text: "Currently issued", available: false };
        }
        if (todayBookings.length) {
            let freeFrom = today;
            let attempts = 0;
            while (isBookedDate([item.id], freeFrom) && attempts < 365) {
                freeFrom = addDate(freeFrom, 1);
                attempts += 1;
            }
            if (attempts === 365 && isBookedDate([item.id], freeFrom)) {
                return { text: "Booked beyond the next year", available: false };
            }
            return {
                text: `Booked till ${dateLabel(addDate(freeFrom, -1))}, free from ${dateLabel(freeFrom)}`,
                available: false,
            };
        }
        const nextBooking = (bookingsByEquipment.get(item.id) || [])
            .filter((booking) => !booking.checked_out)
            .sort((a, b) => a.start_time.localeCompare(b.start_time))[0];
        return {
            text: nextBooking ? `Available · next booked ${dateLabel(nextBooking.start_time)}` : "Available",
            available: true,
        };
    };

    const nextFreeDate = (item) => {
        if (!equipmentAvailable(item)) return "Ask staff for availability";
        if ((bookingsByEquipment.get(item.id) || []).some((booking) => booking.checked_out)) {
            return "After the current issue is returned";
        }
        let date = earliestBookingDate;
        for (let index = 0; index < 365; index += 1) {
            if (!isBookedDate([item.id], date)) return dateLabel(date);
            date = addDate(date, 1);
        }
        return "No free date found in the next year";
    };

    const toggleItem = (item) => {
        if (!equipmentAvailable(item)) return;
        setSelectedIds((current) => current.includes(item.id)
            ? current.filter((id) => id !== item.id)
            : [...current, item.id]);
        setAlert(null);
    };

    const addKit = (kit) => {
        const kitItems = kit.equipmentNames.map((name) =>
            items.find((item) => item.name.toLowerCase() === name.toLowerCase()),
        );
        if (kitItems.some((item) => !item || !equipmentAvailable(item))) {
            setAlert({ type: "warning", text: `${kit.name} includes equipment that is unavailable or not in the catalog.` });
            return;
        }
        setSelectedIds((current) => [...new Set([...current, ...kitItems.map((item) => item.id)])]);
        setAlert({ type: "success", text: `${kit.name} added to your request.` });
        setMobilePanelOpen(true);
    };

    const submit = async (event) => {
        event.preventDefault();
        setAlert(null);
        if (!selectedIds.length) {
            setAlert({ type: "danger", text: "Select at least one available equipment item." });
            return;
        }
        if (!validDateRange) {
            setAlert({ type: "danger", text: "Choose a valid start and end date." });
            return;
        }
        if (!purpose.trim()) {
            setAlert({ type: "danger", text: "Tell staff what you need the equipment for." });
            return;
        }
        if (dateConflicts.length) {
            setAlert({ type: "danger", text: "One or more selected items are booked during those dates." });
            return;
        }
        if (unavailableSelection) {
            setAlert({ type: "danger", text: "Remove unavailable equipment before submitting." });
            return;
        }
        setBusy(true);
        try {
            await api.post("/bookings", {
                equipment_ids: selectedIds,
                start_time: `${startDate}T00:00:00`,
                end_time: `${addDate(endDate, 1)}T00:00:00`,
                purpose: purpose.trim(),
                all_day: true,
            });
            setSelectedIds([]);
            setStartDate("");
            setEndDate("");
            setPurpose("");
            setMobilePanelOpen(false);
            await load();
            setAlert({ type: "success", text: "Your request was submitted for every selected item." });
        } catch (error) {
            setAlert({ type: "danger", text: errorText(error) });
        } finally {
            setBusy(false);
        }
    };

    return (
        <main className="container py-4 equipment-page">
            <section className="equipment-hero">
                <div className="equipment-hero-copy">
                    <span className="equipment-eyebrow"><i /> STUDENT LAB PORTAL</span>
                    <h1>Make room for<br /><em>your next idea.</em></h1>
                    <p>Find the right tools, choose your booking dates, and send a request in just a few steps.</p>
                    <div className="equipment-hero-actions">
                        <a className="btn equipment-hero-button" href="#equipment-catalog">Explore equipment <span aria-hidden="true">↓</span></a>
                        <Link className="equipment-hero-link" to="/bookings">View my bookings <span aria-hidden="true">↗</span></Link>
                    </div>
                </div>
                <div className="equipment-hero-art" aria-hidden="true">
                    <div className="equipment-orbit equipment-orbit-one" />
                    <div className="equipment-orbit equipment-orbit-two" />
                    <div className="equipment-hero-core">
                        <span>LAB</span>
                        <strong>01</strong>
                        <i />
                    </div>
                    <span className="equipment-art-label equipment-art-label-one">IDEA → EXPERIMENT</span>
                    <span className="equipment-art-label equipment-art-label-two">TOOLS FOR WHAT'S NEXT</span>
                </div>
                <div className="equipment-hero-stats">
                    <div><strong>{items.length}</strong><span>equipment items</span></div>
                    <div><strong>{availableItems.length}</strong><span>ready to book</span></div>
                    <div><strong>{categories.length}</strong><span>lab categories</span></div>
                </div>
            </section>

            <AnimatePresence initial={false}>
                {alert && (
                    <motion.div
                        key={`${alert.type}-${alert.text}`}
                        variants={alert.type === "danger" ? shakeVariants : feedbackVariants}
                        initial={reduceMotion ? false : "initial"}
                        animate="animate"
                        exit="exit"
                        className={`alert alert-${alert.type} mt-4 mb-0`}
                        role={alert.type === "danger" ? "alert" : "status"}
                    >
                        {alert.type === "success" && <motion.span className="success-check" variants={successVariants} initial={reduceMotion ? false : "initial"} animate="animate">✓</motion.span>}
                        {alert.text}
                    </motion.div>
                )}
            </AnimatePresence>
            {loadError && (
                <div className="alert alert-danger mt-4 mb-0" role="alert">
                    {loadError} <button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={load}>Retry</button>
                </div>
            )}

            <div className="row g-4 align-items-start equipment-workspace">
                <section className="col-lg-8" id="equipment-catalog" aria-labelledby="catalog-heading">
                    <div className="equipment-section-heading">
                        <div>
                            <span className="equipment-section-kicker">THE CATALOG</span>
                            <h2 id="catalog-heading">Explore equipment</h2>
                            <p>Choose an item to add it to your booking request.</p>
                        </div>
                        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={load} disabled={loading} aria-busy={loading}>
                            {loading && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                            {loading ? "Refreshing" : "Refresh"}
                        </button>
                    </div>

                    <div className="equipment-filters">
                        <label className="equipment-search">
                            <span aria-hidden="true">⌕</span>
                            <input
                                type="search"
                                aria-label="Search equipment"
                                placeholder="Search equipment or lab"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                            />
                            {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>×</button>}
                        </label>
                        <label className="visually-hidden" htmlFor="equipment-category">Filter by lab</label>
                        <select id="equipment-category" className="form-select" value={category} onChange={(event) => setCategory(event.target.value)}>
                            <option value="">All labs</option>
                            {categories.map((value) => <option key={value} value={value}>{value}</option>)}
                        </select>
                    </div>

                    {loading ? (
                        <SkeletonCardGrid count={4} />
                    ) : loadError ? (
                        <div className="equipment-empty">
                            <h3>Equipment could not be loaded</h3>
                            <p>Refresh the catalog to check the latest equipment and booking availability.</p>
                            <button type="button" className="btn btn-outline-primary btn-sm" onClick={load}>Retry</button>
                        </div>
                    ) : !filteredItems.length ? (
                        <div className="equipment-empty">
                            <span aria-hidden="true">⌕</span>
                            <h3>{items.length ? "No matching equipment" : "The catalog is empty"}</h3>
                            <p>{items.length ? "Try another search or choose a different lab category." : "Equipment will appear here when it has been added to the catalog."}</p>
                            {(query || category) && <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => { setQuery(""); setCategory(""); }}>Clear filters</button>}
                        </div>
                    ) : (
                        <>
                            <div className="catalog-kits" aria-label="Lab equipment bundles">
                                <div className="catalog-kits-heading">
                                    <div><strong>Quick kits</strong><span>Bundle equipment in one click</span></div>
                                </div>
                                {LAB_KITS.map((kit) => (
                                    <button type="button" className="catalog-kit" key={kit.id} disabled={loading} onClick={() => addKit(kit)}>
                                        <strong>{kit.name}</strong><span>{kit.description}</span><i aria-hidden="true">＋</i>
                                    </button>
                                ))}
                            </div>
                            <motion.div
                                className="equipment-grid"
                                initial={reduceMotion ? false : "hidden"}
                                animate="visible"
                                variants={{ visible: { transition: { staggerChildren: reduceMotion ? 0 : 0.04 } } }}
                            >
                                <AnimatePresence initial={false}>
                                {filteredItems.map((item) => {
                                    const status = statusFor(item);
                                    const selected = selectedIds.includes(item.id);
                                    return (
                                        <motion.article
                                            className={`equipment-card motion-card ${selected ? "is-selected" : ""}`}
                                            key={item.id}
                                            layout
                                            variants={cardVariants}
                                            exit="exit"
                                            transition={quickTransition}
                                            whileHover={reduceMotion ? undefined : { y: -3 }}
                                        >
                                            <div className="equipment-card-top">
                                                <EquipmentImage item={item} layoutId={`equipment-photo-${item.id}`} />
                                                <span className={`equipment-status ${status.available ? "is-available" : "is-unavailable"}`}>
                                                    <i />{status.text}
                                                </span>
                                            </div>
                                            <div className="equipment-card-copy">
                                                <span className="equipment-card-category">{item.category}</span>
                                                <h3><Link to={`/equipment/${item.id}`}>{item.name}</Link></h3>
                                            </div>
                                            <div className="equipment-card-actions">
                                                <button type="button" className="equipment-details-button" onClick={() => setDetailsItem(item)}>Details</button>
                                                <button
                                                    type="button"
                                                    className={`equipment-select-button ${selected ? "is-selected" : ""}`}
                                                    disabled={!equipmentAvailable(item)}
                                                    aria-pressed={selected}
                                                    onClick={() => toggleItem(item)}
                                                >
                                                    <AnimatePresence mode="wait" initial={false}>
                                                        <motion.span
                                                            key={selected ? "selected" : "unselected"}
                                                            initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }}
                                                            animate={{ scale: 1, opacity: 1 }}
                                                            exit={{ scale: 0.8, opacity: 0 }}
                                                            transition={quickTransition}
                                                        >
                                                            {selected ? "Selected ✓" : equipmentAvailable(item) ? "Select for booking" : "Unavailable"}
                                                        </motion.span>
                                                    </AnimatePresence>
                                                    {!selected && equipmentAvailable(item) && <span aria-hidden="true">→</span>}
                                                </button>
                                            </div>
                                        </motion.article>
                                    );
                                })}
                                </AnimatePresence>
                            </motion.div>
                        </>
                    )}
                </section>

                <aside className="col-lg-4 booking-sidebar">
                    <button type="button" className="booking-mobile-toggle" aria-expanded={mobilePanelOpen} onClick={() => setMobilePanelOpen(true)}>
                        Review request · {selectedIds.length} item{selectedIds.length === 1 ? "" : "s"}
                    </button>
                    <AnimatePresence>
                        {mobilePanelOpen && (
                            <motion.button
                                type="button"
                                className="booking-sheet-backdrop"
                                aria-label="Close booking request"
                                onClick={() => setMobilePanelOpen(false)}
                                variants={fadeVariants}
                                initial="initial"
                                animate="animate"
                                exit="exit"
                            />
                        )}
                    </AnimatePresence>
                    <form className={`booking-panel ${mobilePanelOpen ? "is-open" : ""}`} onSubmit={submit}>
                        <div className="booking-panel-heading">
                            <span className="booking-panel-icon" aria-hidden="true">↗</span>
                            <span className="equipment-section-kicker">READY WHEN YOU ARE</span>
                            <h2>Request a booking</h2>
                            <p>Select equipment and full-day dates. The end date is included.</p>
                            <button type="button" className="booking-panel-close" aria-label="Close request" onClick={() => setMobilePanelOpen(false)}>×</button>
                        </div>
                        <div className="booking-request-list">
                            <strong>Selected equipment <span>{selectedIds.length}</span></strong>
                            {selectedItems.length ? selectedItems.map((item) => (
                                <motion.div className="booking-selected-item" key={item.id} layout transition={quickTransition}>
                                    <EquipmentImage item={item} layoutId={`equipment-photo-${item.id}`} />
                                    <span><strong>{item.name}</strong><small>{item.category}</small></span>
                                    <button type="button" aria-label={`Remove ${item.name}`} disabled={busy} onClick={() => toggleItem(item)}>×</button>
                                </motion.div>
                            )) : <p className="booking-no-selection">Select one or more catalog items or add a kit.</p>}
                        </div>
                        <div className="booking-date-fields">
                            <DatePicker
                                label="Start date"
                                value={startDate}
                                minDate={earliestBookingDate}
                                isDisabled={(day) => isBookedDate(selectedIds, day)}
                                onChange={(value) => {
                                    setStartDate(value);
                                    if (endDate && endDate < value) setEndDate(value);
                                }}
                            />
                            <DatePicker
                                label="End date"
                                value={endDate}
                                minDate={startDate || earliestBookingDate}
                                isDisabled={(day) => startDate
                                    ? overlapsRange(selectedIds, startDate, day).length > 0
                                    : isBookedDate(selectedIds, day)}
                                onChange={setEndDate}
                            />
                        </div>
                        <label htmlFor="booking-purpose" className="form-label">Purpose</label>
                        <textarea
                            id="booking-purpose"
                            className="form-control"
                            rows="3"
                            maxLength="500"
                            placeholder="What will you use this equipment for?"
                            value={purpose}
                            onChange={(event) => setPurpose(event.target.value)}
                            required
                        />
                        <small className="booking-purpose-count">{purpose.length}/500</small>

                        <div className="booking-warnings" aria-live="polite">
                            {unpaidFines > 0 && <p className="alert alert-warning">You have unpaid fines of ₹{unpaidFines.toFixed(2)}. Please clear them.</p>}
                            {ownConflicts.length > 0 && <p className="alert alert-warning">Your existing request overlaps these dates for selected equipment.</p>}
                            {dateConflicts.length > ownConflicts.length && <p className="alert alert-warning">Some selected equipment is already booked during these dates.</p>}
                        </div>

                        <button
                            type="submit"
                            className="btn btn-primary booking-submit"
                            disabled={busy || loading || !selectedIds.length || !validDateRange || !purpose.trim()
                                || dateConflicts.length > 0 || unavailableSelection}
                        >
                            {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                            {busy ? "Submitting…" : "Send booking request"} <span aria-hidden="true">→</span>
                        </button>
                        <p className="booking-panel-footnote"><span aria-hidden="true">ⓘ</span> Each selected day is reserved in full. Staff will review your request.</p>
                    </form>
                </aside>
            </div>

            <SharedDrawer
                open={Boolean(detailsItem)}
                onClose={() => setDetailsItem(null)}
                title="Equipment details"
                size="sm"
                className="equipment-details-drawer"
            >
                {detailsItem && (
                    <>
                        <EquipmentImage item={detailsItem} className="equipment-drawer-photo" />
                        <span className="equipment-card-category">{detailsItem.category}</span>
                        <h2>{detailsItem.name}</h2>
                        <p className="equipment-drawer-next">Next free date: <strong>{nextFreeDate(detailsItem)}</strong></p>
                        <section><h3>Specifications</h3><p>{detailsItem.specifications || "Specifications have not been added yet."}</p></section>
                        <section><h3>Safety rules</h3><p>{detailsItem.safety_rules || "Safety guidance is not available. Ask lab staff before use."}</p></section>
                        <section><h3>Location</h3><p>{detailsItem.location || "Location has not been provided."}</p></section>
                        <button type="button" className="btn btn-primary w-100 mt-3" disabled={!equipmentAvailable(detailsItem)} onClick={() => { toggleItem(detailsItem); setDetailsItem(null); }}>
                            {selectedIds.includes(detailsItem.id) ? "Remove from request" : "Select for booking"}
                        </button>
                    </>
                )}
            </SharedDrawer>
        </main>
    );
}
