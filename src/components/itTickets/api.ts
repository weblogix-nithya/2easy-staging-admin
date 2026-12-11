// IT ticket desk – API layer. Calls the Laravel GraphQL API (graphql/itTicket.tsx)
// and maps responses into the UI types in ./types, so the components stay the same.
import { useApolloClient, useMutation, useQuery } from "@apollo/client";
import { useCallback, useMemo } from "react";
import {
  ADD_IT_TICKET_COMMENT_MUTATION,
  ADD_IT_TICKET_INTERNAL_NOTE_MUTATION,
  CREATE_IT_TICKET_MUTATION,
  DELETE_IT_TICKET_COMMENT_MUTATION,
  IT_TICKET_ASSIGNEES_QUERY,
  IT_TICKET_FILE_URL_QUERY,
  IT_TICKET_FORM_OPTIONS_QUERY,
  IT_TICKET_QUERY,
  IT_TICKETS_QUERY,
  UPDATE_IT_TICKET_COMMENT_MUTATION,
  UPDATE_IT_TICKET_MUTATION,
} from "graphql/itTicket";
import {
  Attachment,
  AuditEvent,
  Category,
  DeskView,
  Person,
  SortKey,
  Status,
  Ticket,
  TicketComment,
  TicketRow,
  Urgency,
} from "./types";

// ---------------------------------------------------------------- errors

/** The ticket changed since it was loaded (extensions.reason = "conflict"). */
export class ConflictError extends Error {}

export type ErrorReason = "not_found" | "forbidden" | "conflict" | "invalid" | string;

export const errorReason = (err: any): ErrorReason | null =>
  err?.graphQLErrors?.[0]?.extensions?.reason ?? null;

/** A message that is safe to show. Validation errors list their first field message. */
export const errorMessage = (err: any, fallback = "Something went wrong. Please try again."): string => {
  const g = err?.graphQLErrors?.[0];
  if (g) {
    const validation = g.extensions?.validation;
    if (validation && typeof validation === "object") {
      const first = Object.values(validation).flat()[0];
      if (typeof first === "string") return first;
    }
    if (g.message) return g.message;
  }
  if (err?.networkError) return "Could not reach the server. Check your connection and try again.";
  return err?.message || fallback;
};

const toError = (err: any, fallback?: string) => {
  const msg = errorMessage(err, fallback);
  return errorReason(err) === "conflict" ? new ConflictError(msg) : new Error(msg);
};

// ---------------------------------------------------------------- helpers

/** One key per form open (create, update, comment); reuse it on retry. */
export const newSubmissionKey = (): string => {
  const c: any = typeof crypto !== "undefined" ? crypto : null;
  if (c?.randomUUID) return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
};

const numberFromKey = (key: string) => Number(String(key ?? "").replace(/\D/g, "")) || 0;

const SORT_TO_API: Record<SortKey, string> = {
  updated: "UPDATED",
  urgency: "URGENCY",
  fix_date: "FIX_DATE",
};

const FIELD_LABEL: Record<string, string> = {
  status: "Status",
  status_key: "Status",
  priority: "Urgency",
  priority_key: "Urgency",
  category: "Category",
  category_key: "Category",
  assignee: "IT owner",
  assignee_id: "IT owner",
  estimate_days: "Estimated effort",
  target_fix_date: "Estimated fix date",
  title: "Title",
  description: "Description",
};

const humanize = (s: string) => {
  const t = String(s ?? "").replace(/_/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : "";
};

const str = (v: any) => (v === null || v === undefined ? "" : String(v));

// ---------------------------------------------------------------- mappers

const mapRow = (d: any): TicketRow => ({
  id: d.display_key,
  number: numberFromKey(d.display_key),
  title: d.title ?? "",
  attachmentsCount: d.attachments_count ?? 0,
  category: d.category?.key as Category,
  urgency: d.priority?.key as Urgency,
  status: d.status?.key as Status,
  fixDate: d.target_fix_date ?? null,
});

const mapAttachment = (a: any): Attachment => ({
  id: String(a.id),
  name: a.name ?? "file",
  bytes: Number(a.size) || 0,
  type: a.mime_type ?? "",
  commentId: a.comment_id != null ? String(a.comment_id) : null,
});

const mapEvent = (e: any): AuditEvent => ({
  id: String(e.id),
  kind: e.kind ?? "updated",
  actor: e.actor_name ?? "",
  atDisplay: e.occurred?.display ?? "",
  note: e.note ?? null,
  changes: (e.changes ?? []).map((c: any) => ({
    field: FIELD_LABEL[c.field] ?? humanize(c.field),
    from: str(c.old),
    to: str(c.new) || "Not set",
  })),
});

const IT_ROLE_RE = /\b(it|admin|super|support|staff)\b/i;

const mapComments = (d: any, attachments: Attachment[]): TicketComment[] => {
  const out: TicketComment[] = [];
  const filesFor = (id: string) => attachments.filter((a) => a.commentId === id);
  for (const c of d.comments ?? []) {
    const id = String(c.id);
    out.push({
      id,
      number: out.length + 1,
      author: { id: c.author_name ?? "", name: c.author_name ?? "Unknown" },
      fromIT: IT_ROLE_RE.test(c.author_role ?? ""),
      body: c.is_deleted ? "" : c.body ?? "",
      atDisplay: c.created?.display ?? "",
      attachments: c.is_deleted ? [] : filesFor(id),
      internal: String(c.visibility ?? "").toUpperCase() === "INTERNAL",
      isDeleted: !!c.is_deleted,
      canEdit: !!c.can_edit,
      canDelete: !!c.can_delete,
      parentId: null,
    });
    for (const r of c.replies ?? []) {
      const rid = String(r.id);
      out.push({
        id: rid,
        number: out.length + 1,
        author: { id: r.author_name ?? "", name: r.author_name ?? "Unknown" },
        fromIT: !!d.assignee_name && r.author_name === d.assignee_name,
        body: r.body ?? "",
        atDisplay: r.created?.display ?? "",
        attachments: filesFor(rid),
        internal: false,
        isDeleted: false,
        canEdit: false,
        canDelete: false,
        parentId: id,
      });
    }
  }
  return out;
};

export const mapTicket = (d: any): Ticket => {
  const attachments: Attachment[] = (d.attachments ?? []).map(mapAttachment);
  return {
    id: d.display_key,
    apiId: String(d.id),
    number: numberFromKey(d.display_key),
    title: d.title ?? "",
    description: d.description ?? "",
    category: d.category?.key as Category,
    urgency: d.priority?.key as Urgency,
    status: d.status?.key as Status,
    reporter: { id: "", name: d.reporter_name ?? "Unknown" },
    owner: d.assignee_id ? { id: String(d.assignee_id), name: d.assignee_name ?? "" } : null,
    estimatedDays: d.estimate_days ?? null,
    fixDate: d.target_fix_date ?? null,
    latestUpdate: d.latest_update ?? null,
    resolution: d.resolution ?? null,
    closedDisplay: d.closed?.display ?? null,
    createdDisplay: d.created?.display ?? null,
    updatedDisplay: d.updated?.display ?? null,
    revision: Number(d.revision) || 0,
    allowedActions: d.allowed_actions ?? [],
    // Files added in a comment are shown in the thread, not in the ticket list.
    attachments: attachments.filter((a) => !a.commentId),
    // Already newest first and filtered for this viewer by the API.
    events: (d.events ?? []).map(mapEvent),
    comments: mapComments(d, attachments),
  };
};

// ---------------------------------------------------------------- desk

export interface DeskParams {
  view: DeskView;
  q: string;
  urgency: Urgency | "";
  status: Status | "";
  sort: SortKey;
  page: number;
}

export interface DeskResult {
  counts: Record<Category | "done", number>;
  rows: TicketRow[];
  total: number;
  perPage: number;
  page: number;
  pageCount: number;
}

export const useItDesk = (p: DeskParams) => {
  const variables = useMemo(
    () => ({
      view: p.view,
      search: p.q.trim() || undefined,
      // The URL calls it urgency; the API argument is priority.
      priority: p.urgency || undefined,
      // Status is ignored in the Done view.
      status: p.view !== "done" && p.status ? p.status : undefined,
      sort: SORT_TO_API[p.sort],
      page: p.page,
    }),
    [p.view, p.q, p.urgency, p.status, p.sort, p.page],
  );

  const q = useQuery(IT_TICKETS_QUERY, {
    variables,
    fetchPolicy: "cache-and-network",
    notifyOnNetworkStatusChange: true,
    errorPolicy: "all",
  });

  const result: DeskResult | null = useMemo(() => {
    const t = q.data?.tickets;
    if (!t) return null;
    const by = (key: string) =>
      (t.counts?.by_category ?? []).find((c: any) => c.key === key)?.open ?? 0;
    return {
      counts: {
        admin: by("admin"),
        customer: by("customer"),
        integration: by("integration"),
        done: t.counts?.done ?? 0,
      },
      rows: (t.data ?? []).map(mapRow),
      total: t.total ?? 0,
      perPage: t.per_page ?? 12,
      page: t.current_page ?? 1,
      pageCount: Math.max(1, t.last_page ?? 1),
    };
  }, [q.data]);

  return {
    result,
    loading: q.loading,
    error: q.error,
    refetch: () => q.refetch(),
  };
};

// ---------------------------------------------------------------- ticket

export const useItTicket = (id: string | null) => {
  const q = useQuery(IT_TICKET_QUERY, {
    variables: { id: id ?? "" },
    skip: !id,
    fetchPolicy: "network-only",
    notifyOnNetworkStatusChange: true,
    errorPolicy: "all",
  });
  const ticket = useMemo(() => (q.data?.ticket ? mapTicket(q.data.ticket) : null), [q.data]);
  return {
    ticket,
    loading: q.loading,
    error: q.error,
    notFound: !q.loading && !!id && (!!q.error || (q.called && !q.data?.ticket)),
    refetch: () => q.refetch(),
  };
};

// ---------------------------------------------------------------- form options

export interface Option {
  key: string;
  name: string;
  is_default?: boolean;
}

export interface FormOptions {
  categories: Option[];
  priorities: Option[];
  statuses: Option[];
  branches: { id: string; name: string }[];
  canPickBranch: boolean;
  myBranch: { id: string; name: string } | null;
}

export const useItFormOptions = (skip = false) => {
  const q = useQuery(IT_TICKET_FORM_OPTIONS_QUERY, { skip, fetchPolicy: "cache-first" });
  const options: FormOptions | null = useMemo(() => {
    const o = q.data?.ticketFormOptions;
    if (!o) return null;
    return {
      categories: o.categories ?? [],
      priorities: o.priorities ?? [],
      statuses: o.statuses ?? [],
      branches: (o.branches ?? []).map((b: any) => ({ id: String(b.id), name: b.name })),
      canPickBranch: !!o.can_pick_branch,
      myBranch: o.my_branch ? { id: String(o.my_branch.id), name: o.my_branch.name } : null,
    };
  }, [q.data]);
  return { options, loading: q.loading, error: q.error };
};

export const useItAssignees = (ticketApiId: string | null) => {
  const q = useQuery(IT_TICKET_ASSIGNEES_QUERY, {
    variables: { ticket: ticketApiId ?? "" },
    skip: !ticketApiId,
    fetchPolicy: "network-only",
  });
  const assignees: Person[] = useMemo(
    () => (q.data?.ticketAssignees ?? []).map((a: any) => ({ id: String(a.id), name: a.name })),
    [q.data],
  );
  return { assignees, loading: q.loading, error: q.error };
};

// ---------------------------------------------------------------- writes

export interface CreateInput {
  title: string;
  description: string;
  categoryKey: string;
  priorityKey: string;
  branchId: string | null;
  files: File[];
  submissionKey: string;
}

/** Only the fields that changed; null clears a value. */
export interface UpdateInput {
  status_key?: string;
  assignee_id?: string | null;
  category_key?: string;
  priority_key?: string;
  estimate_days?: number | null;
  target_fix_date?: string | null;
  note?: string;
  files?: File[];
}

export const useItTicketActions = () => {
  const client = useApolloClient();
  const [createM] = useMutation(CREATE_IT_TICKET_MUTATION);
  const [updateM] = useMutation(UPDATE_IT_TICKET_MUTATION);
  const [commentM] = useMutation(ADD_IT_TICKET_COMMENT_MUTATION);
  const [internalM] = useMutation(ADD_IT_TICKET_INTERNAL_NOTE_MUTATION);
  const [editCommentM] = useMutation(UPDATE_IT_TICKET_COMMENT_MUTATION);
  const [deleteCommentM] = useMutation(DELETE_IT_TICKET_COMMENT_MUTATION);

  const createTicket = useCallback(
    async (input: CreateInput): Promise<{ id: string; displayKey: string }> => {
      try {
        const res = await createM({
          variables: {
            title: input.title.trim(),
            description: input.description.trim(),
            category_key: input.categoryKey,
            priority_key: input.priorityKey,
            branch_id: input.branchId || undefined,
            files: input.files.length ? input.files : undefined,
            submission_key: input.submissionKey,
          },
        });
        const t = res.data?.createTicket;
        if (!t) throw res.errors?.[0] ?? new Error("Could not create the ticket.");
        return { id: String(t.id), displayKey: t.display_key };
      } catch (err) {
        throw toError(err, "Could not create the ticket. Please try again.");
      }
    },
    [createM],
  );

  const updateTicket = useCallback(
    async (ticket: Ticket, revision: number, submissionKey: string, input: UpdateInput) => {
      const variables: Record<string, any> = {
        ticket: ticket.apiId,
        revision,
        submission_key: submissionKey,
      };
      Object.entries(input).forEach(([k, v]) => {
        if (v === undefined) return;
        if (k === "files") {
          if ((v as File[]).length) variables.files = v;
        } else if (k === "note") {
          if (String(v).trim()) variables.note = String(v).trim();
        } else variables[k] = v;
      });
      try {
        const res = await updateM({ variables });
        if (!res.data?.updateTicket) throw res.errors?.[0] ?? new Error("Could not save the update.");
        return res.data.updateTicket;
      } catch (err) {
        throw toError(err, "Could not save the update. Please try again.");
      }
    },
    [updateM],
  );

  const addComment = useCallback(
    async (
      ticket: Ticket,
      body: string,
      files: File[],
      opts: { internal?: boolean; parentId?: string | null; submissionKey: string },
    ) => {
      const mutate = opts.internal ? internalM : commentM;
      try {
        await mutate({
          variables: {
            ticket: ticket.apiId,
            body: body.trim(),
            parent_id: opts.parentId || undefined,
            files: files.length ? files : undefined,
            submission_key: opts.submissionKey,
          },
        });
      } catch (err) {
        throw toError(err, "Could not send the comment.");
      }
    },
    [commentM, internalM],
  );

  const editComment = useCallback(
    async (id: string, body: string) => {
      try {
        await editCommentM({ variables: { id, body: body.trim() } });
      } catch (err) {
        throw toError(err, "Could not edit the comment.");
      }
    },
    [editCommentM],
  );

  const deleteComment = useCallback(
    async (id: string) => {
      try {
        await deleteCommentM({ variables: { id } });
      } catch (err) {
        throw toError(err, "Could not delete the comment.");
      }
    },
    [deleteCommentM],
  );

  /** Private link valid for 5 minutes: fetch it on click, then open it. */
  const getFileUrl = useCallback(
    async (ticketApiId: string, fileId: string): Promise<string> => {
      try {
        const res = await client.query({
          query: IT_TICKET_FILE_URL_QUERY,
          variables: { ticket: ticketApiId, file_id: fileId },
          fetchPolicy: "network-only",
        });
        const url = res.data?.ticketFileUrl;
        if (!url) throw new Error("Could not get a download link for this file.");
        return url;
      } catch (err) {
        throw toError(err, "Could not download the file.");
      }
    },
    [client],
  );

  return { createTicket, updateTicket, addComment, editComment, deleteComment, getFileUrl };
};
