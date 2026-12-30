import { useEffect, useRef, useId } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function DrawerLayer({ onClose, title, size, className, children, reduceMotion, headingId }) {
  const panelRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusFrame = requestAnimationFrame(() => {
      const initialFocus = panelRef.current?.querySelector("[data-drawer-autofocus]")
        || panelRef.current?.querySelector(FOCUSABLE)
        || panelRef.current;
      initialFocus?.focus();
    });

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = [...panelRef.current.querySelectorAll(FOCUSABLE)];
      if (!focusable.length) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panelRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panelRef.current.contains(document.activeElement))) {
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
  }, []);

  const duration = reduceMotion ? 0 : 0.22;

  return (
    <motion.div
      className="shared-drawer-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.aside
        ref={panelRef}
        className={`shared-drawer-panel shared-drawer-panel--${size}${className ? ` ${className}` : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex="-1"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ duration, ease: "easeInOut" }}
      >
        <header className="shared-drawer-header">
          <h2 id={headingId}>{title}</h2>
          <button type="button" className="btn-close" aria-label="Close" data-drawer-autofocus onClick={onClose} />
        </header>
        <div className="shared-drawer-content">{children}</div>
      </motion.aside>
    </motion.div>
  );
}

export default function SharedDrawer({
  open,
  onClose,
  title,
  size = "md",
  className = "",
  children,
}) {
  const generatedId = useId();
  const reduceMotion = useReducedMotion();
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <DrawerLayer
          key="shared-drawer"
          onClose={onClose}
          title={title}
          size={size}
          className={className}
          reduceMotion={reduceMotion}
          headingId={`shared-drawer-title-${generatedId}`}
        >
          {children}
        </DrawerLayer>
      )}
    </AnimatePresence>,
    document.body,
  );
}
