import { useId, useState } from "react";
import { motion } from "motion/react";
import { errorText } from "../api";
import { shakeVariants } from "./motion";

const blank = (fields) =>
  Object.fromEntries(fields.map((f) => [f.name, ""]));

export default function FormUI({ fields, onSubmit, submitLabel = "Save", initial, onBusy, className = "card card-body shadow-sm" }) {
  const [v, setV] = useState(() => ({ ...blank(fields), ...initial }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const prefix = useId();

  const change = (e) => setV({ ...v, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    onBusy?.(true);
    try {
      await onSubmit(v);
      setV({});
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  };

  return (
    <form className={className} onSubmit={submit}>
      {error && <motion.div key={error} className="alert alert-danger" role="alert" variants={shakeVariants} initial="initial" animate="animate">{error}</motion.div>}

      {fields.map(({ name, label, type = "text", options, required = true, step, min, minLength, placeholder, autoComplete }) => {
        const props = { id: `${prefix}-${name}`, name, value: v[name] ?? "", onChange: change, required };
        return (
          <div className="mb-3" key={name}>
            <label htmlFor={props.id} className="form-label">{label}</label>
            {options ? (
              <select className="form-select" {...props}>
                <option value="">Select…</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : (
              <input type={type} step={step} min={min} minLength={minLength} placeholder={placeholder} autoComplete={autoComplete} className="form-control" {...props} />
            )}
          </div>
        );
      })}

      <button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}>
        {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}