export const rejectionReasons = [
  {
    value: "already-booked",
    label: "Already booked",
    message: "This equipment is reserved for those dates. Please choose other dates.",
  },
  {
    value: "under-maintenance",
    label: "Under maintenance",
    message: "This equipment is under maintenance and can't be issued yet.",
  },
  {
    value: "unpaid-fines",
    label: "Unpaid fines",
    message: "Please clear your pending fines before booking again.",
  },
  {
    value: "overdue-return",
    label: "Overdue return",
    message: "Please return your overdue equipment first.",
  },
  {
    value: "training-needed",
    label: "Training needed",
    message: "This equipment needs training or a safety briefing before use.",
  },
  {
    value: "faculty-approval",
    label: "Faculty approval needed",
    message: "Please get approval from your faculty guide and apply again.",
  },
  {
    value: "restricted-equipment",
    label: "Restricted equipment",
    message: "This equipment is limited to certain departments or years.",
  },
  {
    value: "purpose-unclear",
    label: "Purpose unclear",
    message: "Please describe your project or experiment in more detail.",
  },
  {
    value: "duration-too-long",
    label: "Duration too long",
    message: "The requested period is too long. Please choose fewer days.",
  },
  {
    value: "needed-for-classes",
    label: "Needed for classes",
    message: "This equipment is required for scheduled lab sessions.",
  },
  { value: "other", label: "Other" },
];

export function getRejectionMessage(value, customMessage = "") {
  if (value === "other") return customMessage.trim();
  return rejectionReasons.find((reason) => reason.value === value)?.message || "";
}
