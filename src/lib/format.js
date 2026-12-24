const parse = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

/** Dates and times are shown in the viewer's own time zone. */
export function formatDate(value) {
  const d = parse(value);
  return d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
}

export function formatDateTime(value) {
  const d = parse(value);
  return d ? `${formatDate(d)}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : "—";
}

export const formatNumber = (value) => (value === null || value === undefined ? "—" : Number(value).toLocaleString("en-US"));

export const formatPercent = (value, digits = 1) => (value === null || value === undefined ? "—" : `${(value * 100).toFixed(digits)}%`);

/** Calendar day in the viewer's time zone, as the YYYY-MM-DD a date input expects. */
export function toDateInput(value) {
  const d = parse(value) ?? new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

export const fromDateInput = (value) => new Date(`${value}T12:00:00`).toISOString();

export function initials(name = "") {
  return name
    .split(/[ .]+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
