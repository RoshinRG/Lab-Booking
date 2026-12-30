import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router-dom";

export default function ExpandableGrid({ items = [] }) {
  const [active, setActive] = useState(null);
  const id = useId();
  const modalRef = useRef(null);
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!active) return undefined;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusFrame = requestAnimationFrame(() => closeButtonRef.current?.focus());
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setActive(null);
        return;
      }

      if (event.key !== "Tab" || !modalRef.current) return;
      const focusable = [...modalRef.current.querySelectorAll('a[href], button:not([disabled])')];
      if (!focusable.length) {
        event.preventDefault();
        modalRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !modalRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !modalRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && document.body.contains(previousFocus)) previousFocus.focus();
    };
  }, [active]);

  const modal = (
    <AnimatePresence>
      {active && (
        <motion.div
          className="xg-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActive(null);
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.section
            ref={modalRef}
            className="xg-modal"
            layoutId={`${id}-${active.id}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${id}-title`}
            tabIndex="-1"
          >
            <button
              ref={closeButtonRef}
              type="button"
              className="xg-close"
              aria-label="Close equipment details"
              onClick={() => setActive(null)}
            >
              Close
            </button>
            {(active.photo_url || active.image) && (
              <img src={active.photo_url || active.image} alt={active.name} />
            )}
            <h2 id={`${id}-title`}>{active.name}</h2>
            <p>{active.description || active.specifications || "Equipment details are not available."}</p>
            <Link className="xg-btn" to={`/equipment/${active.id}`}>View and book</Link>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <div className="xg-grid">
        {items.map((item) => (
          <motion.button
            key={item.id}
            type="button"
            className="xg-card"
            layoutId={`${id}-${item.id}`}
            aria-label={`View details for ${item.name}`}
            onClick={() => setActive(item)}
          >
            {(item.photo_url || item.image) ? (
              <img src={item.photo_url || item.image} alt="" />
            ) : (
              <span className="xg-placeholder" aria-hidden="true">Equipment</span>
            )}
            <span className="xg-card-copy">
              {item.category && <span>{item.category}</span>}
              <strong>{item.name}</strong>
            </span>
          </motion.button>
        ))}
      </div>
      {typeof document !== "undefined" && createPortal(modal, document.body)}
    </>
  );
}
