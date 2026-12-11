// IT ticket desk – shared types, labels and helpers.
// The UI works on these shapes; components/itTickets/api.ts maps the Laravel
// GraphQL API (graphql/itTicket.tsx) into them.

export type Category = "admin" | "customer" | "integration";
export type Urgency = "critical" | "high" | "normal" | "low";
export type Status = "new" | "in_progress" | "waiting" | "done";
export type DeskView = "open" | Category | "done";
export type SortKey = "updated" | "urgency" | "fix_date";

export interface Person {
  id: string;
  name: string;
}

export interface Attachment {
  id: string;
  name: string;
  bytes: number;
  type: string;
  commentId?: string | null;
}

export interface FieldChange {
  field: string;
  from: string;
  to: string;
}

// API event kinds: created updated assigned status_changed resolved reopened
// requester_note attachment_added, plus email_* (email API not built yet).
export type EventKind = string;

export interface AuditEvent {
  id: string;
  kind: EventKind;
  actor: string;
  atDisplay: string; // occurred.display, already in the branch time zone
  note?: string | null;
  changes?: FieldChange[];
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  senderId: string;
  senderName: string;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  state: "draft";
  revision: number;
  createdAt: string;
}

export interface TicketComment {
  id: string;
  number: number; // position in the thread, shown as #1, #2…
  author: Person;
  fromIT: boolean;
  body: string; // "" when deleted
  atDisplay: string;
  attachments: Attachment[];
  internal: boolean; // visibility = INTERNAL (IT only)
  isDeleted: boolean;
  canEdit: boolean;
  canDelete: boolean;
  parentId: string | null; // set on replies
}

// One row of the desk table (tickets.data[]).
export interface TicketRow {
  id: string; // display_key, e.g. IT-0042 (used in URLs)
  number: number;
  title: string;
  attachmentsCount: number;
  category: Category;
  urgency: Urgency;
  status: Status;
  fixDate: string | null;
}

// Allowed actions from the API (allowed_actions[]).
export type TicketAction =
  | "update"
  | "comment"
  | "reopen"
  | "assign"
  | "change_status"
  | "resolve"
  | "email"
  | "internal_note"
  | string;

export interface Ticket {
  id: string; // display_key (IT-0042): URLs and ticket(id:)
  apiId: string; // server id, sent to mutations
  number: number;
  title: string;
  description: string;
  category: Category;
  urgency: Urgency;
  status: Status;
  reporter: Person;
  owner: Person | null;
  estimatedDays: number | null;
  fixDate: string | null; // YYYY-MM-DD (date only)
  latestUpdate: string | null;
  resolution: string | null;
  closedDisplay: string | null;
  createdDisplay: string | null;
  updatedDisplay: string | null;
  revision: number;
  allowedActions: TicketAction[];
  attachments: Attachment[];
  events: AuditEvent[];
  comments: TicketComment[];
}

// ---------------------------------------------------------------- labels

export const CATEGORY_META: Record<
  Category,
  { label: string; short: string; color: string }
> = {
  admin: { label: "System issue – Admin", short: "Admin issue", color: "#2563eb" },
  customer: { label: "System issue – Customer", short: "Customer issue", color: "#7c3aed" },
  integration: { label: "Integration", short: "Integration", color: "#0d9488" },
};

export const URGENCY_META: Record<Urgency, { label: string; color: string; rank: number }> = {
  critical: { label: "Critical", color: "#991b1b", rank: 0 },
  high: { label: "High", color: "#c2410c", rank: 1 },
  normal: { label: "Normal", color: "#2563eb", rank: 2 },
  low: { label: "Low", color: "#64748b", rank: 3 },
};

export const STATUS_META: Record<Status, { label: string; color: string; bg: string }> = {
  new: { label: "New", color: "#475569", bg: "#f1f5f9" },
  in_progress: { label: "In progress", color: "#1d4ed8", bg: "#eff6ff" },
  waiting: { label: "Waiting for info", color: "#b45309", bg: "#fffbeb" },
  done: { label: "Done", color: "#15803d", bg: "#f0fdf4" },
};

export const CATEGORIES: Category[] = ["admin", "customer", "integration"];
export const URGENCIES: Urgency[] = ["critical", "high", "normal", "low"];
export const OPEN_STATUSES: Status[] = ["new", "in_progress", "waiting"];
export const ALL_STATUSES: Status[] = [...OPEN_STATUSES, "done"];
export const PAGE_SIZE = 12;

export const LIMITS = {
  title: 140,
  description: 5000,
  note: 4000,
  comment: 2000,
  intro: 2000,
  search: 140,
  maxFiles: 5,
  maxFileBytes: 5_242_880,
  maxTotalBytes: 12_582_912,
  maxFileName: 150,
  maxRecipients: 20,
  maxRecipientField: 2500,
  maxAddress: 254,
};

export const ALLOWED_EXTENSIONS = ["png", "jpg", "jpeg", "pdf", "txt", "log", "csv"];

// ---------------------------------------------------------------- helpers

export const formatTicketNumber = (n: number) => `IT-${String(n).padStart(4, "0")}`;

export const isOpen = (s: Status) => s !== "done";

export const formatBytes = (bytes: number) =>
  bytes < 1_048_576
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1_048_576).toFixed(1)} MB`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// Date-only values are parsed by hand so they never shift through UTC midnight.
export const formatFixDateShort = (d: string | null) => {
  if (!d) return "Not set";
  const [, m, day] = d.split("-").map(Number);
  return `${day} ${MONTHS[m - 1]}`;
};

export const formatFixDateLong = (d: string | null) => {
  if (!d) return "Not set";
  const [y, m, day] = d.split("-").map(Number);
  return `${day} ${MONTHS_LONG[m - 1]} ${y}`;
};

export const formatEffort = (days: number | null) =>
  days === null ? "Not set" : `${days} ${days === 1 ? "day" : "days"}`;

// Reference desk labels all event times AEST (Brisbane).
export const formatEventTime = (iso: string) =>
  new Date(iso).toLocaleString("en-AU", {
    timeZone: "Australia/Brisbane",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }) + " AEST";

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

// ---------------------------------------------------------------- file rules

export const validateFiles = (
  existing: File[],
  incoming: File[],
): { accepted: File[]; error: string | null } => {
  const accepted = [...existing];
  for (const f of incoming) {
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    // eslint-disable-next-line no-control-regex
    if (/[\\/\u0000-\u001f]/.test(f.name) || f.name.length > LIMITS.maxFileName)
      return { accepted: existing, error: `"${f.name}" has an invalid file name (max ${LIMITS.maxFileName} characters).` };
    if (!ALLOWED_EXTENSIONS.includes(ext))
      return { accepted: existing, error: `"${f.name}" is not a supported type. Use PNG, JPG, PDF, TXT, LOG or CSV.` };
    if (f.size < 1) return { accepted: existing, error: `"${f.name}" is empty.` };
    if (f.size > LIMITS.maxFileBytes)
      return { accepted: existing, error: `"${f.name}" is larger than 5 MB.` };
    accepted.push(f);
  }
  if (accepted.length > LIMITS.maxFiles)
    return { accepted: existing, error: `You can attach up to ${LIMITS.maxFiles} files.` };
  const total = accepted.reduce((s, f) => s + f.size, 0);
  if (total > LIMITS.maxTotalBytes)
    return { accepted: existing, error: "Selected files exceed the 12 MB combined limit." };
  return { accepted, error: null };
};

// ---------------------------------------------------------------- email rules

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const parseRecipients = (
  toRaw: string,
  ccRaw: string,
): { to: string[]; cc: string[]; error: string | null; field?: "to" | "cc" } => {
  if (toRaw.length > LIMITS.maxRecipientField)
    return { to: [], cc: [], error: "The To field is too long.", field: "to" };
  if (ccRaw.length > LIMITS.maxRecipientField)
    return { to: [], cc: [], error: "The Cc field is too long.", field: "cc" };
  const split = (s: string) => s.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
  const seen = new Set<string>();
  const to: string[] = [];
  const cc: string[] = [];
  for (const [list, out, field] of [
    [split(toRaw), to, "to"],
    [split(ccRaw), cc, "cc"],
  ] as const) {
    for (const addr of list) {
      if (addr.length > LIMITS.maxAddress || !EMAIL_RE.test(addr))
        return { to: [], cc: [], error: `"${addr}" is not a valid email address.`, field };
      const key = addr.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(addr);
    }
  }
  if (to.length === 0)
    return { to, cc, error: "Add at least one recipient in To.", field: "to" };
  if (to.length + cc.length > LIMITS.maxRecipients)
    return { to, cc, error: `Use at most ${LIMITS.maxRecipients} recipients across To and Cc.` };
  return { to, cc, error: null };
};

export const buildEmailSubject = (t: Ticket) =>
  `[${formatTicketNumber(t.number)}] ${t.title.replace(/\s*\n\s*/g, " ")}`;

export const buildEmailBody = (t: Ticket, intro: string) => {
  const lines: string[] = [];
  if (intro.trim()) lines.push(intro.trim(), "");
  lines.push(
    `2Easy Freight IT ticket ${formatTicketNumber(t.number)}`,
    `Title: ${t.title}`,
    `Category: ${CATEGORY_META[t.category].label}`,
    `Urgency: ${URGENCY_META[t.urgency].label}`,
    `Status: ${STATUS_META[t.status].label}`,
    `Estimated effort: ${formatEffort(t.estimatedDays)}`,
    `Estimated fix date: ${formatFixDateLong(t.fixDate)}`,
    "",
    "Description:",
    t.description,
  );
  if (t.latestUpdate) lines.push("", "Latest update:", t.latestUpdate);
  if (t.resolution && t.resolution !== t.latestUpdate)
    lines.push("", "Resolution:", t.resolution);
  return lines.join("\n");
};
