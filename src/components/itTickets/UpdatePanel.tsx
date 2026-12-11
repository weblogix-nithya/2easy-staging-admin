// Page 4 · "Update ticket" / "Reopen ticket" form on the ticket page.
// ticketAssignees + ticketFormOptions → updateTicket (only changed fields + revision).
import {
  Alert,
  AlertIcon,
  Box,
  Button,
  Flex,
  FormControl,
  FormErrorMessage,
  FormHelperText,
  FormLabel,
  Input,
  Select,
  SimpleGrid,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { faClipboardList, faRotateLeft } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useRef, useState } from "react";
import AttachmentPicker from "./AttachmentPicker";
import { ConflictError, newSubmissionKey, Option, UpdateInput, useItAssignees, useItFormOptions } from "./api";
import {
  ALL_STATUSES,
  CATEGORIES,
  CATEGORY_META,
  LIMITS,
  OPEN_STATUSES,
  STATUS_META,
  Ticket,
  URGENCIES,
  URGENCY_META,
} from "./types";

interface Props {
  ticket: Ticket;
  onSave: (ticket: Ticket, revision: number, submissionKey: string, input: UpdateInput) => Promise<unknown>;
  onSaved: (statusKey: string) => void;
  /** Reload the ticket after a conflict; the draft stays in the form. */
  onConflict: () => void;
}

// Fallbacks while ticketFormOptions loads (keys match the API).
const FALLBACK_STATUSES: Option[] = ALL_STATUSES.map((s) => ({ key: s, name: STATUS_META[s].label }));
const FALLBACK_CATEGORIES: Option[] = CATEGORIES.map((c) => ({ key: c, name: CATEGORY_META[c].label }));
const FALLBACK_PRIORITIES: Option[] = URGENCIES.map((u) => ({ key: u, name: URGENCY_META[u].label }));

export default function UpdatePanel({ ticket, onSave, onSaved, onConflict }: Props) {
  const reopening = ticket.status === "done";
  const { options } = useItFormOptions();
  const { assignees } = useItAssignees(ticket.apiId);

  const statuses = options?.statuses?.length ? options.statuses : FALLBACK_STATUSES;
  const categories = options?.categories?.length ? options.categories : FALLBACK_CATEGORIES;
  const priorities = options?.priorities?.length ? options.priorities : FALLBACK_PRIORITIES;
  const statusChoices = reopening
    ? statuses.filter((s) => (OPEN_STATUSES as string[]).includes(s.key))
    : statuses;

  const [status, setStatus] = useState("new");
  const [ownerId, setOwnerId] = useState("");
  const [category, setCategory] = useState("admin");
  const [priority, setPriority] = useState("normal");
  const [days, setDays] = useState("");
  const [fixDate, setFixDate] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ days?: string; note?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isConflict, setIsConflict] = useState(false);
  const [baseRevision, setBaseRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const submissionKey = useRef("");

  // Load the latest saved values into the form (keeps the note and files).
  const loadFrom = (t: Ticket) => {
    setStatus(t.status === "done" ? "in_progress" : t.status);
    setOwnerId(t.owner?.id ?? "");
    setCategory(t.category);
    setPriority(t.urgency);
    setDays(t.estimatedDays === null ? "" : String(t.estimatedDays));
    setFixDate(t.fixDate ?? "");
    setBaseRevision(t.revision);
    submissionKey.current = newSubmissionKey();
  };

  const reset = (t: Ticket) => {
    loadFrom(t);
    setNote("");
    setFiles([]);
    setFileError(null);
    setFieldErrors({});
    setFormError(null);
    setIsConflict(false);
  };

  useEffect(() => {
    reset(ticket);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket.id, ticket.status === "done"]);

  // After our own save, take the reloaded values and revision. After a conflict
  // the user's draft stays until they press "Load latest ticket".
  const justSaved = useRef(false);
  useEffect(() => {
    if (justSaved.current) {
      justSaved.current = false;
      loadFrom(ticket);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket.revision]);

  const closing = !reopening && status === "done";
  const noteLabel = closing ? "Resolution note" : reopening ? "Reason for reopening" : "Progress update";
  const notePlaceholder = closing
    ? "What was fixed and how was it verified?"
    : reopening
      ? "Why does this ticket need more work?"
      : "Share progress with the requester (optional)";
  const noteRequired = closing || reopening;
  const primaryLabel = closing ? "Mark as Done" : reopening ? "Reopen ticket" : "Save update";

  const submit = async () => {
    const e: typeof fieldErrors = {};
    let estimatedDays: number | null = null;
    if (days.trim()) {
      const n = Number(days);
      if (!Number.isFinite(n) || n < 0.5 || n > 365 || !Number.isInteger(n * 2))
        e.days = "Enter 0.5 to 365 working days in half-day steps.";
      else estimatedDays = n;
    }
    if (noteRequired && !note.trim()) e.note = `${noteLabel} is required.`;
    setFieldErrors(e);
    if (Object.keys(e).length || fileError) {
      setFormError("Please fix the highlighted fields.");
      return;
    }

    // Send only what changed (null clears a value).
    const input: UpdateInput = {};
    if (reopening || status !== ticket.status) input.status_key = status;
    if (!reopening) {
      if ((ownerId || null) !== (ticket.owner?.id ?? null)) input.assignee_id = ownerId || null;
      if (category !== ticket.category) input.category_key = category;
      if (priority !== ticket.urgency) input.priority_key = priority;
      if (estimatedDays !== ticket.estimatedDays) input.estimate_days = estimatedDays;
      if ((fixDate || null) !== ticket.fixDate) input.target_fix_date = fixDate || null;
    }
    if (note.trim()) input.note = note;
    if (files.length) input.files = files;

    if (Object.keys(input).length === 0) {
      setFormError("Nothing to save. Add a note, a file or change a field.");
      return;
    }

    setFormError(null);
    setIsConflict(false);
    setSaving(true);
    try {
      justSaved.current = true;
      await onSave(ticket, baseRevision, submissionKey.current, input);
      setNote("");
      setFiles([]);
      submissionKey.current = newSubmissionKey();
      onSaved(input.status_key ?? ticket.status);
    } catch (err: any) {
      justSaved.current = false;
      const conflict = err instanceof ConflictError;
      setIsConflict(conflict);
      setFormError(
        conflict
          ? "This ticket was changed by someone else. Load the latest version and re-apply your changes."
          : err?.message ?? "Could not save the update. Please try again.",
      );
      if (conflict) onConflict();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box bg="white" borderRadius="12px" boxShadow="sm" p={{ base: "16px", md: "20px" }}>
      <Flex align="center" gap="10px" mb="14px">
        <Flex w="30px" h="30px" borderRadius="8px" bg="blue.50" color="blue.600" align="center" justify="center">
          <FontAwesomeIcon icon={reopening ? faRotateLeft : faClipboardList} />
        </Flex>
        <Text fontWeight="700" fontSize="16px">
          {reopening ? "Reopen ticket" : "Update ticket"}
        </Text>
      </Flex>

      {formError && (
        <Alert status={isConflict ? "warning" : "error"} borderRadius="8px" mb="14px" fontSize="14px" alignItems="flex-start">
          <AlertIcon />
          <Flex direction="column" gap="6px">
            {formError}
            {isConflict && (
              <Button
                size="xs"
                alignSelf="flex-start"
                onClick={() => {
                  loadFrom(ticket);
                  setIsConflict(false);
                  setFormError(null);
                }}
              >
                Load latest ticket
              </Button>
            )}
          </Flex>
        </Alert>
      )}

      <SimpleGrid columns={{ base: 1, sm: 2, xl: 3 }} spacing="14px" mb="14px">
        <FormControl>
          <FormLabel fontSize="14px">Status</FormLabel>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} isDisabled={saving}>
            {statusChoices.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
          </Select>
        </FormControl>

        {!reopening && (
          <>
            <FormControl>
              <FormLabel fontSize="14px">IT owner</FormLabel>
              <Select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} isDisabled={saving}>
                <option value="">Unassigned</option>
                {/* Keep the current owner selectable even if the list hasn't loaded. */}
                {ticket.owner && !assignees.some((a) => a.id === ticket.owner?.id) && (
                  <option value={ticket.owner.id}>{ticket.owner.name}</option>
                )}
                {assignees.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </FormControl>
            <FormControl>
              <FormLabel fontSize="14px">Category</FormLabel>
              <Select value={category} onChange={(e) => setCategory(e.target.value)} isDisabled={saving}>
                {categories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormControl>
            <FormControl>
              <FormLabel fontSize="14px">Urgency</FormLabel>
              <Select value={priority} onChange={(e) => setPriority(e.target.value)} isDisabled={saving}>
                {priorities.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </FormControl>
            <FormControl isInvalid={!!fieldErrors.days}>
              <FormLabel fontSize="14px">Estimated working days</FormLabel>
              <Input
                type="number"
                step={0.5}
                min={0.5}
                max={365}
                placeholder="Not set"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                isDisabled={saving}
              />
              {fieldErrors.days ? (
                <FormErrorMessage>{fieldErrors.days}</FormErrorMessage>
              ) : (
                <FormHelperText fontSize="12px">Half-day steps</FormHelperText>
              )}
            </FormControl>
            <FormControl>
              <FormLabel fontSize="14px">Estimated fix date</FormLabel>
              <Input type="date" value={fixDate} onChange={(e) => setFixDate(e.target.value)} isDisabled={saving} />
              <FormHelperText fontSize="12px">Clear to unset</FormHelperText>
            </FormControl>
          </>
        )}
      </SimpleGrid>

      <FormControl isRequired={noteRequired} isInvalid={!!fieldErrors.note} mb="14px">
        <FormLabel fontSize="14px">{noteLabel}</FormLabel>
        <Textarea
          value={note}
          maxLength={LIMITS.note}
          rows={3}
          placeholder={notePlaceholder}
          onChange={(e) => setNote(e.target.value)}
          isDisabled={saving}
        />
        {fieldErrors.note ? (
          <FormErrorMessage>{fieldErrors.note}</FormErrorMessage>
        ) : (
          <FormHelperText fontSize="12px" textAlign="right">
            {note.length}/{LIMITS.note}
          </FormHelperText>
        )}
      </FormControl>

      <AttachmentPicker files={files} onChange={setFiles} error={fileError} onError={setFileError} disabled={saving} />

      <Flex justify="flex-end" gap="10px" mt="16px">
        <Button variant="ghost" onClick={() => reset(ticket)} isDisabled={saving}>
          Reset
        </Button>
        <Button colorScheme={closing ? "green" : "blue"} onClick={submit} isLoading={saving} loadingText="Saving…">
          {primaryLabel}
        </Button>
      </Flex>
    </Box>
  );
}
