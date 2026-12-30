import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { NavLink, useNavigate } from "react-router-dom";
import { quickTransition } from "../utils/motion";

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const drawerRef = useRef(null);
  const navigate = useNavigate();
  const role = localStorage.getItem("role");
  const isLoggedIn = Boolean(localStorage.getItem("token"));
  const isStaff = role === "staff";

  useEffect(() => {
    document.documentElement.dataset.role = role || "";
  }, [role]);

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    navigate("/login");
  };

  const navLinkClass = ({ isActive }) => `nav-link${isActive ? " active" : ""}`;
  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusFrame = requestAnimationFrame(() => {
      drawerRef.current?.querySelector("button, a[href]")?.focus();
    });
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        return;
      }

      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusable = [...drawerRef.current.querySelectorAll('a[href], button:not([disabled])')];
      if (!focusable.length) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !drawerRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !drawerRef.current.contains(document.activeElement))) {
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
  }, [menuOpen]);
  const links = isStaff
    ? [
        ["/dashboard", "Dashboard"],
        ["/bookings", "Requests"],
        ["/manage", "Manage equipment"],
        ["/issues", "Issue & return"],
        ["/fines", "Fines"],
        ["/reports", "Reports"],
      ]
    : [
        ["/", "Equipment"],
        ["/bookings", "My bookings"],
        ["/calendar", "Calendar"],
        ["/fines", "My fines"],
        ["/profile", "Profile"],
      ];

  return (
    <nav className="navbar navbar-dark bg-dark navbar-drawer">
      <div className="container">
        <NavLink className="navbar-brand" to="/">
          Lab Booking
          {isLoggedIn && (
            <span className={`badge ms-2 ${isStaff ? "role-staff" : "role-student"}`}>
              {isStaff ? "STAFF CONSOLE" : "STUDENT PORTAL"}
            </span>
          )}
        </NavLink>
        <button
          className="navbar-toggler"
          type="button"
          aria-controls="navbar-drawer-panel"
          aria-expanded={menuOpen}
          aria-label="Toggle navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="navbar-toggler-icon" />
        </button>
        <button
          type="button"
          className={`navbar-drawer-backdrop${menuOpen ? " is-open" : ""}`}
          aria-label="Close navigation"
          tabIndex={menuOpen ? 0 : -1}
          onClick={closeMenu}
        />
        <div
          id="navbar-drawer-panel"
          ref={drawerRef}
          className={`navbar-drawer-panel${menuOpen ? " is-open" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label="Main navigation"
          aria-hidden={!menuOpen}
          inert={!menuOpen}
        >
          <div className="navbar-drawer-heading">
            <span>Navigation</span>
            <button type="button" className="btn-close" aria-label="Close navigation" onClick={closeMenu} />
          </div>
          <ul className="navbar-nav me-auto mb-2 mb-lg-0">
            {isLoggedIn ? (
              links.map(([to, label]) => (
                <li className="nav-item" key={to}>
                  <NavLink className={navLinkClass} to={to} onClick={closeMenu}>
                    {({ isActive }) => <>{label}{isActive && <motion.span className="navbar-active-highlight" layoutId="navbar-active-highlight" transition={quickTransition} />}</>}
                  </NavLink>
                </li>
              ))
            ) : (
              <li className="nav-item">
                <NavLink className={navLinkClass} to="/login" onClick={closeMenu}>
                  {({ isActive }) => <>Log in{isActive && <motion.span className="navbar-active-highlight" layoutId="navbar-active-highlight" transition={quickTransition} />}</>}
                </NavLink>
              </li>
            )}
          </ul>
          {isLoggedIn && (
            <button type="button" className="btn btn-outline-light btn-sm navbar-drawer-logout" onClick={() => { closeMenu(); logout(); }}>
              Log out
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
