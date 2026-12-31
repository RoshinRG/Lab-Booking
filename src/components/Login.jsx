import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import api, { errorText } from "../api";

function Icon({ name }) {
  const paths = {
    flask: <><path d="M9 3h6m-5 0v7l-5.5 9.2A2 2 0 0 0 6.2 22h11.6a2 2 0 0 0 1.7-2.8L14 10V3" /><path d="M8 16h8" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    check: <path d="m5 12 4 4L19 6" />,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function Blueprint() {
  return <svg className="blueprint" viewBox="0 0 540 300" fill="none" aria-hidden="true">
    <defs>
      <pattern id="chart-grid" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M18 0H0v18" stroke="#317b70" strokeWidth=".6" /></pattern>
      <linearGradient id="chart-glow"><stop stopColor="#225f54" /><stop offset="1" stopColor="#17453f" /></linearGradient>
    </defs>
    <rect x="1" y="1" width="538" height="298" rx="18" fill="#123e38" stroke="#528b7e" strokeOpacity=".45" />
    <rect x="19" y="20" width="502" height="260" rx="9" fill="url(#chart-grid)" />
    <g stroke="#5e9c8e" strokeDasharray="4 5" opacity=".7"><path d="M270 30v240M30 151h480M78 78h381v145H78z" /></g>
    <g stroke="#83bfb0" strokeWidth="1.3"><path d="M35 51V35h16m438 0h16v16m0 198v16h-16m-438 0H35v-16" /></g>
    <rect x="101" y="91" width="303" height="139" rx="13" fill="#0a2827" />
    <rect x="92" y="74" width="303" height="141" rx="13" fill="url(#chart-glow)" stroke="#91c8b7" strokeWidth="1.6" />
    <path d="M175 74V64a6 6 0 0 1 6-6h117a6 6 0 0 1 6 6v10M112 215v9h32v-9m200 0v9h32v-9" stroke="#91c8b7" strokeWidth="1.6" />
    <rect x="109" y="90" width="183" height="104" rx="7" fill="#102f2b" stroke="#77af9f" />
    <rect x="114" y="96" width="173" height="92" fill="url(#chart-grid)" />
    <path d="M115 142h172m-87-46v92" stroke="#6d9f92" strokeOpacity=".6" strokeDasharray="3 4" />
    <path d="M118 148h21l13-22 12 34 12-17h14l11-29 12 52 13-29 11 8h14l11-16 11 19h8" stroke="#a5f6cb" strokeWidth="2.5" strokeLinejoin="round" />
    <g fill="#173a35" stroke="#a3cdbd" strokeWidth="1.3"><circle cx="319" cy="111" r="10" /><circle cx="360" cy="111" r="10" /><circle cx="319" cy="145" r="10" /><circle cx="360" cy="145" r="10" /><rect x="308" y="172" width="65" height="19" rx="3" /></g>
    <path d="M319 104v5m46-1-3 3m-43 28v4m40 2h5m-47 34h8m6 0h7m7 0h7m6 0h7" stroke="#a3cdbd" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M411 120h31l16-16m-59 83h29l24 21h28M79 110H58l-12 13" stroke="#94bdaf" />
    <g fill="#b5f2cf"><circle cx="459" cy="103" r="3" /><circle cx="481" cy="208" r="3" /><circle cx="46" cy="123" r="3" /></g>
    <rect x="398" y="45" width="79" height="25" rx="5" fill="#244f46" stroke="#579185" />
    <text x="437.5" y="61.5" textAnchor="middle" fill="#c9f2de" fontFamily="monospace" fontSize="10" letterSpacing="1">LAB / 01</text>
    <text x="51" y="260" fill="#a9d6c9" fontFamily="monospace" fontSize="10" letterSpacing="1.5">INSTRUMENT SCHEMATIC</text>
    <path d="M397 249h72m-72-4v8m18-7v5m18-5v5m18-5v5m18-6v8" stroke="#83bfb0" />
  </svg>;
}

function StaffPreview() {
  return (
    <div className="staff-preview" aria-label="Staff workspace preview">
      <div className="staff-preview-header">
        <div><span className="staff-preview-kicker">STAFF WORKSPACE</span><strong>Operations overview</strong></div>
        <span className="staff-preview-live"><i /> Live</span>
      </div>
      <div className="staff-preview-cards">
        <div><span>Requests</span><strong>Review queue</strong><small>Approvals and conflicts</small></div>
        <div><span>Equipment</span><strong>Lab inventory</strong><small>Availability and care</small></div>
        <div><span>Returns</span><strong>Issue desk</strong><small>Due dates and fines</small></div>
      </div>
      <div className="staff-preview-activity">
        <div className="staff-preview-activity-heading"><strong>Daily workflow</strong><span>Manage in one place</span></div>
        <div className="staff-preview-bars" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => (
            <i key={index} />
          ))}
        </div>
        <div className="staff-preview-days" aria-hidden="true"><span>MON</span><span>WED</span><span>FRI</span><span>SUN</span></div>
      </div>
    </div>
  );
}

const email = { name: "email", label: "Email address", type: "email", placeholder: "you@university.edu", autoComplete: "email", required: true };
const password = { name: "password", label: "Password", type: "password", placeholder: "Enter your password", required: true };
const departments = [
  "Artificial Intelligence and Data Science",
  "Artificial Intelligence and Machine Learning",
  "Computer Science and Engineering",
  "Information Technology",
  "Electronics and Communication",
  "Electrical and Electronics",
  "Mechanical",
  "Civil",
  "Biomedical",
];
const years = [
  { value: "1", label: "1st year" },
  { value: "2", label: "2nd year" },
  { value: "3", label: "3rd year" },
  { value: "4", label: "4th year" },
];
const modes = {
  login: { title: "Welcome back", detail: "Sign in to manage your lab access.", action: "Sign in", fields: [email, { ...password, autoComplete: "current-password" }] },
  register: { title: "Create an account", detail: "Register as a student to request lab equipment.", action: "Create account",
    fields: [{ name: "name", label: "Full name", autoComplete: "name", required: true }, email,
      { name: "department", label: "Department", type: "select", placeholder: "Select department", options: departments.map((d) => ({ value: d, label: d })), required: true },
      { name: "year", label: "Year", type: "select", placeholder: "Select year", options: years, required: true },
      { ...password, placeholder: "At least 8 characters", minLength: 8, autoComplete: "new-password" },
      { name: "confirm", label: "Confirm password", type: "password", placeholder: "Re-enter your password", minLength: 8, autoComplete: "new-password", required: true }] },
  forgot: { title: "Reset your password", detail: "Enter your account email to request a reset link.", action: "Send reset link", fields: [email] },
};

function PasswordInput({ id, name, value, onChange, autoComplete, minLength, placeholder }) {
  const [show, setShow] = useState(false);

  return (
    <div className="input-group">
      <input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        className="form-control"
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        minLength={minLength}
        placeholder={placeholder}
        required
      />
      <button
        type="button"
        className="btn btn-outline-secondary"
        aria-pressed={show}
        aria-label={show ? "Hide password" : "Show password"}
        onClick={() => setShow(!show)}
      >
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

function AuthForm({ fields, submitLabel, onSubmit, onBusy }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, ""])));
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const change = (e) => setValues((current) => ({ ...current, [e.target.name]: e.target.value }));

  const send = async (e) => {
    e.preventDefault();
    setError("");
    const { confirm, ...data } = values;
    if (confirm !== undefined && confirm !== data.password) {
      setError("The two passwords don't match.");
      return;
    }
    setSending(true);
    onBusy(true);
    try {
      await onSubmit(data);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSending(false);
      onBusy(false);
    }
  };

  return (
    <form className="login-form" onSubmit={send}>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {fields.map(({ name, label, type = "text", options, placeholder, ...rest }) => {
        const shared = { id: name, name, value: values[name], onChange: change };
        return (
          <div className="mb-3" key={name}>
            <label htmlFor={name} className="form-label">{label}</label>
            {type === "select" ? (
              <select {...shared} className="form-select" required={rest.required}>
                <option value="" disabled>{placeholder}</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : type === "password" ? (
              <PasswordInput {...shared} placeholder={placeholder} autoComplete={rest.autoComplete} minLength={rest.minLength} />
            ) : (
              <input {...shared} {...rest} type={type} placeholder={placeholder} className="form-control" />
            )}
          </div>
        );
      })}
      <button type="submit" className="btn btn-primary w-100" disabled={sending} aria-busy={sending}>
        {sending && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
        {sending ? "Please wait…" : submitLabel}
      </button>
    </form>
  );
}

export default function Login() {
  const [mode, setMode] = useState("login");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const portalRole = import.meta.env.VITE_PORTAL === "staff" ? "staff" : "student";
  const portalHome = portalRole === "staff" ? "/dashboard" : "/";
  const storedRole = localStorage.getItem("role");
  const wrongPortalSession = Boolean(localStorage.getItem("token") && storedRole !== portalRole);
  const [notice, setNotice] = useState(() => location.state?.portalAccessDenied
    ? "This account does not have access to that page."
    : wrongPortalSession
      ? "Your saved session belongs to the other portal. Please sign in with the correct account."
      : "");
  const [noticeType, setNoticeType] = useState(() => location.state?.portalAccessDenied ? "danger" : wrongPortalSession ? "warning" : "success");

  useEffect(() => {
    if (wrongPortalSession) {
      localStorage.removeItem("token");
      localStorage.removeItem("role");
    }
  }, [wrongPortalSession]);

  if (localStorage.getItem("token") && storedRole === portalRole) {
    return <Navigate to={portalHome} replace />;
  }

  const switchMode = (value) => {
    setMode(value);
    setNotice("");
    setNoticeType("success");
  };

  async function submit(values) {
    const { data } = await api.post(`/auth/${mode}`, values);
    if (mode === "login") {
      if (data.role !== portalRole) {
        setNoticeType("danger");
        setNotice(portalRole === "staff"
          ? "This is the staff portal. Sign in with a staff account."
          : "This is the student portal. Sign in with a student account.");
        return;
      }
      localStorage.setItem("token", data.token);
      localStorage.setItem("role", data.role);
      navigate(portalHome, { replace: true });
    } else if (mode === "register") {
      setMode("login");
      setNoticeType("success");
      setNotice("Account created. Sign in to get started.");
    } else {
      setNoticeType("success");
      setNotice(data.message);
    }
  }

  return (
    <main className={`login-shell login-shell--${portalRole}`}>
      <section className="login-story">
        <div className="login-story-inner">
          <div className="brand">
            <span className="brand-icon"><Icon name="flask" /></span>
            Lab Reserve
            <span className="login-portal-tag">{portalRole === "staff" ? "STAFF CONSOLE" : "STUDENT PORTAL"}</span>
          </div>
          <div className="story-copy">
            <p className="story-kicker"><span />{portalRole === "staff" ? "LAB OPERATIONS" : "LAB EQUIPMENT BOOKING"}</p>
            {portalRole === "staff" ? (
              <>
                <h1>Keep every lab<br /><em>in motion.</em></h1>
                <p>Review requests, track returns, and keep equipment ready for the next session.</p>
              </>
            ) : (
              <>
                <h1>Lab access,<br /><em>made simple.</em></h1>
                <p>Find the equipment you need, reserve a time, and keep your lab work moving.</p>
              </>
            )}
          </div>
          {portalRole === "staff" ? <StaffPreview /> : <Blueprint />}
          <div className="story-footer">
            {portalRole === "staff" ? (
              <><span><Icon name="check" /> Review requests</span><span><Icon name="calendar" /> Coordinate lab use</span></>
            ) : (
              <><span><Icon name="calendar" /> Reserve a slot</span><span><Icon name="check" /> Track approvals</span></>
            )}
          </div>
        </div>
      </section>
      <section className="login-access" aria-labelledby="login-heading">
        <div className={`login-card auth-card${portalRole === "staff" ? " staff" : ""}`}>
          <p className="eyebrow mb-3">{portalRole === "staff" ? "Staff console" : "Student portal"}</p>
          <h2 id="login-heading">{portalRole === "staff" && mode === "login" ? "Staff sign in" : modes[mode].title}</h2>
          <p className="login-detail">
            {portalRole === "staff" && mode === "login"
              ? "Sign in with your staff account to manage lab operations."
              : modes[mode].detail}
          </p>
          {notice && <div className={`alert alert-${noticeType}`} role="status">{notice}</div>}
          <AuthForm
            key={mode}
            fields={modes[mode].fields}
            onSubmit={submit}
            submitLabel={portalRole === "staff" && mode === "login" ? "Open staff console" : modes[mode].action}
            onBusy={setBusy}
          />
          {mode === "login" && <button type="button" disabled={busy} className="text-action mt-2" onClick={() => switchMode("forgot")}>Forgot password?</button>}
          <div className="login-switch">
            {mode === "login" && portalRole === "student" ? (
              <>
                New to Lab Reserve?{" "}
                <button type="button" disabled={busy} className="text-action" onClick={() => switchMode("register")}>
                  Create a student account
                </button>
              </>
            ) : mode !== "login" ? (
              <>
                Already have an account?{" "}
                <button type="button" disabled={busy} className="text-action" onClick={() => switchMode("login")}>
                  Back to sign in
                </button>
              </>
            ) : null}
          </div>
        </div>
        <p className="login-caption">Lab Equipment Booking and Approval System</p>
      </section>
    </main>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [alert, setAlert] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setAlert(null);
    if (form.password.length < 8) return setAlert({ type: "danger", text: "Use at least 8 characters." });
    if (form.password !== form.confirm) return setAlert({ type: "danger", text: "The two passwords don't match." });

    setBusy(true);
    try {
      await api.post("/auth/reset", { token, password: form.password });
      setDone(true);
    } catch (err) {
      setAlert({ type: "danger", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-sm-9 col-md-6 col-lg-5">
          <div className="card card-body shadow-sm">
            <h1 className="h5 mb-3">Set a new password</h1>

            {!token && (
              <div className="alert alert-danger" role="alert">
                This reset link is incomplete. Request a new one from the login page.
              </div>
            )}
            {alert && <div className={`alert alert-${alert.type}`} role="alert">{alert.text}</div>}

            {done ? (
              <>
                <div className="alert alert-success" role="status">Password updated. You can log in now.</div>
                <Link to="/login" className="btn btn-primary">Go to log in</Link>
              </>
            ) : (
              token && (
                <form onSubmit={submit}>
                  <div className="mb-3">
                    <label htmlFor="password" className="form-label">New password</label>
                    <PasswordInput id="password" name="password" value={form.password} onChange={change} autoComplete="new-password" minLength={8} />
                  </div>
                  <div className="mb-3">
                    <label htmlFor="confirm" className="form-label">Confirm new password</label>
                    <PasswordInput id="confirm" name="confirm" value={form.confirm} onChange={change} autoComplete="new-password" minLength={8} />
                  </div>
                  <button type="submit" className="btn btn-primary w-100" disabled={busy} aria-busy={busy}>
                    {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                    {busy ? "Saving…" : "Update password"}
                  </button>
                </form>
              )
            )}
            {!done && <Link to="/login" className="btn btn-link mt-2">Back to log in</Link>}
          </div>
        </div>
      </div>
    </div>
  );
}