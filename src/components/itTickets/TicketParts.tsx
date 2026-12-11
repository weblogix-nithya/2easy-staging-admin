// Read-only building blocks for the ticket page: summary, description,
// attachments, progress timeline and audit log.
import { Avatar, Badge, Box, Divider, Flex, SimpleGrid, Spinner, Text, useToast } from "@chakra-ui/react";
import { faCircle, faCircleCheck, faClock, faFile, faRotateLeft } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";
import { useItTicketActions } from "./api";
import { Attachment, AuditEvent, formatBytes, formatEffort, formatFixDateLong, Ticket } from "./types";

export const EVENT_LABEL: Record<string, string> = {
  created: "Ticket created",
  updated: "Ticket updated",
  assigned: "IT owner changed",
  status_changed: "Status changed",
  resolved: "Resolved",
  reopened: "Reopened",
  requester_note: "Requester update",
  attachment_added: "Attachment added",
  email_drafted: "Email draft prepared",
  email_sent: "Email sent",
  mail_delivered: "Email delivered",
};

export const eventLabel = (kind: string) =>
  EVENT_LABEL[kind] ?? (kind ? kind.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "Update");

// Ticket-work kinds shown in the Progress section (the Audit log shows everything).
export const PROGRESS_KINDS = [
  "created",
  "updated",
  "assigned",
  "status_changed",
  "resolved",
  "reopened",
  "requester_note",
  "attachment_added",
];

export const SectionTitle = ({ icon, children, count }: { icon: any; children: React.ReactNode; count?: number }) => (
  <Flex align="center" gap="8px" mb="10px" mt="20px">
    <FontAwesomeIcon icon={icon} style={{ color: "#64748b" }} />
    <Text fontWeight="700" fontSize="14px">
      {children}
    </Text>
    {count !== undefined && (
      <Badge borderRadius="full" px="7px" colorScheme="gray">
        {count}
      </Badge>
    )}
  </Flex>
);

const SummaryItem = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <Box>
    <Text fontSize="12px" color="gray.500" mb="2px">
      {label}
    </Text>
    <Box fontSize="14px" fontWeight="500">
      {children}
    </Box>
  </Box>
);

const PersonLine = ({ name }: { name: string }) => (
  <Flex align="center" gap="6px">
    <Avatar name={name} size="xs" aria-hidden />
    {name}
  </Flex>
);

export function TicketSummary({ ticket, compact }: { ticket: Ticket; compact?: boolean }) {
  return (
    <SimpleGrid columns={compact ? 2 : { base: 2, md: 3 }} spacing="14px" p="14px" bg="gray.50" borderRadius="8px">
      <SummaryItem label="Reported by">
        <PersonLine name={ticket.reporter.name} />
      </SummaryItem>
      <SummaryItem label="IT owner">
        {ticket.owner ? <PersonLine name={ticket.owner.name} /> : <Text color="gray.500">Unassigned</Text>}
      </SummaryItem>
      <SummaryItem label="Created">
        <Text>{ticket.createdDisplay ?? "—"}</Text>
      </SummaryItem>
      <SummaryItem label="Estimated effort">
        <Text color={ticket.estimatedDays === null ? "gray.500" : undefined}>{formatEffort(ticket.estimatedDays)}</Text>
      </SummaryItem>
      <SummaryItem label="Estimated fix date">
        <Text color={ticket.fixDate ? undefined : "gray.500"}>{formatFixDateLong(ticket.fixDate)}</Text>
      </SummaryItem>
      <SummaryItem label={ticket.closedDisplay ? "Closed" : "Last updated"}>
        <Text>{ticket.closedDisplay ?? ticket.updatedDisplay ?? "—"}</Text>
      </SummaryItem>
    </SimpleGrid>
  );
}

/**
 * Download through ticketFileUrl: a private link valid for 5 minutes, fetched on click.
 * The tab is opened before the request so popup blockers allow it.
 */
export function useDownload(ticketApiId: string) {
  const toast = useToast();
  const { getFileUrl } = useItTicketActions();
  const [busyId, setBusyId] = useState<string | null>(null);

  const download = async (a: Attachment) => {
    if (busyId) return;
    setBusyId(a.id);
    const win = typeof window !== "undefined" ? window.open("", "_blank") : null;
    try {
      const url = await getFileUrl(ticketApiId, a.id);
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch (err: any) {
      win?.close();
      toast({ status: "error", title: err?.message ?? "Could not download the file.", isClosable: true });
    } finally {
      setBusyId(null);
    }
  };

  return { download, busyId };
}

export function AttachmentList({
  ticketApiId,
  attachments,
  singleColumn,
}: {
  ticketApiId: string;
  attachments: Attachment[];
  singleColumn?: boolean;
}) {
  const { download, busyId } = useDownload(ticketApiId);
  if (attachments.length === 0)
    return (
      <Text fontSize="13px" color="gray.500">
        No files attached
      </Text>
    );
  return (
    <SimpleGrid columns={singleColumn ? 1 : { base: 1, md: 2 }} spacing="6px">
      {attachments.map((a) => (
        <Flex
          key={a.id}
          as="button"
          type="button"
          onClick={() => download(a)}
          align="center"
          gap="10px"
          w="100%"
          textAlign="left"
          p="8px 10px"
          border="1px solid"
          borderColor="gray.200"
          borderRadius="6px"
          _hover={{ bg: "gray.50" }}
          aria-label={`Download ${a.name}`}
        >
          {busyId === a.id ? <Spinner size="xs" /> : <FontAwesomeIcon icon={faFile} style={{ color: "#2563eb" }} />}
          <Text fontSize="13px" flex="1" noOfLines={1} color="blue.700">
            {a.name}
          </Text>
          <Text fontSize="12px" color="gray.500">
            {formatBytes(a.bytes)}
          </Text>
        </Flex>
      ))}
    </SimpleGrid>
  );
}

const timelineIcon = (kind: string) =>
  kind === "created" ? faCircle : kind === "resolved" ? faCircleCheck : kind === "reopened" ? faRotateLeft : faClock;

export function ProgressTimeline({ events }: { events: AuditEvent[] }) {
  if (events.length === 0)
    return (
      <Text fontSize="13px" color="gray.500">
        No progress yet.
      </Text>
    );
  return (
    <Box borderLeft="2px solid" borderColor="gray.200" ml="6px" pl="16px">
      {events.map((e) => (
        <Box key={e.id} position="relative" mb="14px">
          <Box position="absolute" left="-25px" top="2px" bg="white" fontSize="12px">
            <FontAwesomeIcon
              icon={timelineIcon(e.kind)}
              style={{ color: e.kind === "resolved" ? "#16a34a" : e.kind === "created" ? "#94a3b8" : "#2563eb" }}
            />
          </Box>
          <Text fontSize="13px" fontWeight="600">
            {eventLabel(e.kind)}
          </Text>
          <Text fontSize="12px" color="gray.500">
            {e.actor} · {e.atDisplay}
          </Text>
          {e.note && (
            <Text fontSize="13px" mt="4px" whiteSpace="pre-wrap">
              {e.note}
            </Text>
          )}
        </Box>
      ))}
    </Box>
  );
}

export function AuditLog({ events }: { events: AuditEvent[] }) {
  if (events.length === 0)
    return (
      <Text fontSize="13px" color="gray.500">
        No audit events.
      </Text>
    );
  return (
    <>
      {events.map((e, i) => (
        <Box key={e.id}>
          {i > 0 && <Divider my="12px" />}
          <Flex justify="space-between" gap="8px" wrap="wrap">
            <Text fontSize="14px" fontWeight="600">
              {eventLabel(e.kind)}
            </Text>
            <Text fontSize="12px" color="gray.500">
              {e.atDisplay}
            </Text>
          </Flex>
          <Text fontSize="12px" color="gray.600">
            by {e.actor}
          </Text>
          {e.note && (
            <Text fontSize="13px" mt="6px" whiteSpace="pre-wrap">
              {e.note}
            </Text>
          )}
          {e.changes && e.changes.length > 0 && (
            <Box mt="6px" fontSize="12px">
              {e.changes.map((c, j) => (
                <Flex key={j} gap="6px" wrap="wrap">
                  <Text color="gray.500" minW="110px">
                    {c.field}
                  </Text>
                  {c.from && (
                    <>
                      <Text as="s" color="gray.500">
                        {c.from}
                      </Text>
                      <Text color="gray.400">→</Text>
                    </>
                  )}
                  <Text fontWeight="500" wordBreak="break-word">
                    {c.to}
                  </Text>
                </Flex>
              ))}
            </Box>
          )}
        </Box>
      ))}
    </>
  );
}
