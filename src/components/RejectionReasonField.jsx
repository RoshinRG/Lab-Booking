import { rejectionReasons } from "../utils/rejectionReasons";

export default function RejectionReasonField({
  id,
  value,
  onChange,
  customMessage,
  onCustomMessageChange,
  disabled,
}) {
  return (
    <div className="d-grid gap-2">
      <label htmlFor={id} className="form-label mb-0">Reason for rejection</label>
      <select
        id={id}
        className="form-select form-select-sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      >
        <option value="">Select a reason</option>
        {rejectionReasons.map((reason) => (
          <option key={reason.value} value={reason.value}>{reason.label}</option>
        ))}
      </select>
      {value === "other" && (
        <>
          <label htmlFor={`${id}-message`} className="form-label mb-0">Message to student</label>
          <textarea
            id={`${id}-message`}
            className="form-control"
            rows={3}
            maxLength={255}
            value={customMessage}
            onChange={(event) => onCustomMessageChange(event.target.value)}
            disabled={disabled}
          />
        </>
      )}
    </div>
  );
}
