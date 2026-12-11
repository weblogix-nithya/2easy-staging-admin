// IT ticket page (Operations › IT System › IT-0001).
// Left: ticket details, audit log and the update form. Right: comments thread.
// Data: ticket(id) · updateTicket · addTicketComment · updateTicketComment · deleteTicketComment.
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  Button,
  Flex,
  Grid,
  Spinner,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  useToast,
} from "@chakra-ui/react";
import {
  faArrowLeft,
  faCircleCheck,
  faClockRotateLeft,
  faFileLines,
  faPaperclip,
  faRotateRight,
  faTicket,
  faWaveSquare,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useRouter } from "next/router";
import { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { errorMessage, errorReason, useItTicket, useItTicketActions } from "components/itTickets/api";
import { CategoryMarker, StatusBadge, UrgencyBadge } from "components/itTickets/badges";
import CommentsPanel from "components/itTickets/CommentsPanel";
import {
  AttachmentList,
  AuditLog,
  PROGRESS_KINDS,
  ProgressTimeline,
  SectionTitle,
  TicketSummary,
} from "components/itTickets/TicketParts";
import UpdatePanel from "components/itTickets/UpdatePanel";
import AdminLayout from "layouts/admin";
import { RootState } from "store/store";

const DESK_PATH = "/admin/it-system";

export default function ItTicketPage() {
  const router = useRouter();
  const toast = useToast();
  const id = typeof router.query.id === "string" ? router.query.id : "";

  const userName = useSelector((s: RootState) => s.user.userName) as string | null;
  const me = useMemo(() => ({ id: userName ?? "", name: userName ?? "" }), [userName]);

  const { ticket, loading, error, refetch } = useItTicket(id || null);
  const actions = useItTicketActions();
  const [tab, setTab] = useState(0);

  const allowed = ticket?.allowedActions ?? [];
  const canWork = allowed.includes("update") || allowed.includes("reopen");
  const canComment = ticket ? ticket.status !== "done" : false;
  // IT users get the internal-note toggle (allowed_actions has internal_note).
  const isIT = allowed.includes("internal_note") || canWork;

  const progressEvents = useMemo(
    () => (ticket?.events ?? []).filter((e) => PROGRESS_KINDS.includes(e.kind)),
    [ticket],
  );

  const backToDesk = () => router.push(DESK_PATH);
  const notFound = !loading && !ticket && (!!error || !!id);
  const reason = errorReason(error);

  return (
    <AdminLayout>
    <Box pt={{ base: "130px", md: "97px", xl: "97px" }}>
      <Box px={{ base: "12px", md: "24px" }} pt="24px" pb="40px">
        <Breadcrumb fontSize="13px" color="gray.500" mb="10px" separator="›">
          <BreadcrumbItem>
            <BreadcrumbLink href="/admin/jobs">Operations</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbLink
              href={DESK_PATH}
              onClick={(e) => {
                e.preventDefault();
                backToDesk();
              }}
            >
              IT System
            </BreadcrumbLink>
          </BreadcrumbItem>
          {ticket && (
            <BreadcrumbItem isCurrentPage>
              <BreadcrumbLink aria-current="page" fontWeight="600" color="gray.700">
                {ticket.id}
              </BreadcrumbLink>
            </BreadcrumbItem>
          )}
        </Breadcrumb>

        <Flex justify="space-between" align="center" gap="10px" wrap="wrap" mb="16px">
          <Button variant="ghost" size="sm" leftIcon={<FontAwesomeIcon icon={faArrowLeft} />} onClick={backToDesk}>
            Back to tickets
          </Button>
          {ticket && (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<FontAwesomeIcon icon={faRotateRight} spin={loading} />}
              onClick={() => refetch()}
              isDisabled={loading}
            >
              Refresh
            </Button>
          )}
          {/* Email ticket is hidden until the email API (Page 5) is built. */}
        </Flex>

        {!ticket && (loading || !router.isReady) ? (
          <Flex direction="column" align="center" py="80px" gap="10px" color="gray.500">
            <Spinner />
            Loading ticket…
          </Flex>
        ) : !ticket && notFound ? (
          <Flex
            direction="column"
            align="center"
            py="80px"
            gap="8px"
            bg="white"
            borderRadius="12px"
            boxShadow="sm"
            textAlign="center"
            px="16px"
          >
            <Text fontWeight="700" fontSize="16px">
              {reason && reason !== "not_found" ? "Could not load the ticket" : "Ticket not found"}
            </Text>
            <Text color="gray.500" fontSize="14px">
              {error ? errorMessage(error) : "It may not exist, or you don't have access to it."}
            </Text>
            <Flex gap="8px" mt="8px">
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
              <Button colorScheme="blue" size="sm" onClick={backToDesk}>
                Back to tickets
              </Button>
            </Flex>
          </Flex>
        ) : ticket ? (
          <>
            {error && (
              <Alert status="warning" borderRadius="8px" mb="14px" fontSize="14px">
                <AlertIcon />
                {errorMessage(error, "Could not refresh the ticket.")}
              </Alert>
            )}
            <Grid templateColumns={{ base: "1fr", lg: "minmax(0, 1.7fr) minmax(340px, 1fr)" }} gap="20px" alignItems="stretch">
              {/* ---------------- Left: details */}
              <Flex direction="column" gap="20px" minW={0}>
                <Box bg="white" borderRadius="12px" boxShadow="sm" p={{ base: "16px", md: "20px" }}>
                  <Flex align="center" gap="8px" fontSize="13px" color="gray.500" fontWeight="600">
                    <FontAwesomeIcon icon={faTicket} />
                    {ticket.id}
                  </Flex>
                  <Text as="h1" fontSize={{ base: "20px", md: "24px" }} fontWeight="700" mt="4px" mb="0" wordBreak="break-word">
                    {ticket.title}
                  </Text>
                  <Flex gap="12px" mt="10px" mb="16px" wrap="wrap" align="center">
                    <StatusBadge status={ticket.status} />
                    <UrgencyBadge urgency={ticket.urgency} />
                    <CategoryMarker category={ticket.category} />
                  </Flex>

                  <Tabs index={tab} onChange={setTab} isLazy>
                    <TabList>
                      <Tab fontSize="14px" gap="6px">
                        <FontAwesomeIcon icon={faFileLines} /> Ticket details
                      </Tab>
                      <Tab fontSize="14px" gap="6px">
                        <FontAwesomeIcon icon={faClockRotateLeft} /> Audit log
                        <Badge borderRadius="full" px="7px" ml="2px">
                          {ticket.events.length}
                        </Badge>
                      </Tab>
                    </TabList>
                    <TabPanels>
                      <TabPanel px="0">
                        <TicketSummary ticket={ticket} />

                        <SectionTitle icon={faFileLines}>Description</SectionTitle>
                        <Text fontSize="14px" whiteSpace="pre-wrap" wordBreak="break-word">
                          {ticket.description}
                        </Text>

                        {ticket.resolution && (
                          <>
                            <SectionTitle icon={faCircleCheck}>Resolution</SectionTitle>
                            <Text fontSize="14px" whiteSpace="pre-wrap" p="10px" bg="green.50" borderRadius="6px">
                              {ticket.resolution}
                            </Text>
                          </>
                        )}

                        <SectionTitle icon={faPaperclip} count={ticket.attachments.length}>
                          Attachments
                        </SectionTitle>
                        <AttachmentList ticketApiId={ticket.apiId} attachments={ticket.attachments} />

                        <SectionTitle icon={faWaveSquare}>Progress</SectionTitle>
                        <ProgressTimeline events={progressEvents} />
                      </TabPanel>
                      <TabPanel px="0">
                        <AuditLog events={ticket.events} />
                      </TabPanel>
                    </TabPanels>
                  </Tabs>
                </Box>

                {canWork ? (
                  <UpdatePanel
                    ticket={ticket}
                    onSave={actions.updateTicket}
                    onConflict={() => refetch()}
                    onSaved={async (statusKey) => {
                      await refetch();
                      toast({
                        status: "success",
                        title: `${ticket.id} ${statusKey === "done" ? "marked as Done" : ticket.status === "done" ? "reopened" : "updated"}`,
                        isClosable: true,
                      });
                    }}
                  />
                ) : (
                  <Text fontSize="13px" color="gray.500" px="4px">
                    {canComment
                      ? "Need to add more information? Use the comments on the right — IT will see it straight away."
                      : "This ticket is Done. Ask IT to reopen it if the problem comes back."}
                  </Text>
                )}
              </Flex>

              {/* ---------------- Right: comments (fills the whole column, pinned while scrolling) */}
              <Box minW={0}>
                <CommentsPanel
                  ticketApiId={ticket.apiId}
                  comments={ticket.comments}
                  me={me}
                  isIT={isIT}
                  canInternal={allowed.includes("internal_note")}
                  locked={!canComment}
                  onSend={async (body, files, internal, submissionKey) => {
                    await actions.addComment(ticket, body, files, { internal, submissionKey });
                    await refetch();
                  }}
                  onEdit={async (commentId, body) => {
                    await actions.editComment(commentId, body);
                    await refetch();
                  }}
                  onDelete={async (commentId) => {
                    await actions.deleteComment(commentId);
                    await refetch();
                  }}
                />
              </Box>
            </Grid>
          </>
        ) : null}
      </Box>
    </Box>
    </AdminLayout>
  );
}
