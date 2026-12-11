// Page 3 · Quick-view drawer on the desk (ticket(id)). Editing happens on the
// full ticket page (/admin/it-system/[id]) via the footer button.
import {
  Alert,
  AlertIcon,
  Badge,
  Button,
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  Flex,
  Spinner,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import {
  faArrowUpRightFromSquare,
  faCircleCheck,
  faClockRotateLeft,
  faComments,
  faFileLines,
  faPaperclip,
  faPen,
  faRotateLeft,
  faTicket,
  faWaveSquare,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { CategoryMarker, StatusBadge, UrgencyBadge } from "./badges";
import { AttachmentList, AuditLog, PROGRESS_KINDS, ProgressTimeline, SectionTitle, TicketSummary } from "./TicketParts";
import { Ticket } from "./types";

interface Props {
  ticketId: string | null;
  ticket: Ticket | null;
  loading: boolean;
  errorText: string | null;
  isOpen: boolean;
  onClose: () => void;
  tab: "details" | "audit";
  onTabChange: (t: "details" | "audit") => void;
  onRetry: () => void;
  onOpenPage: () => void;
}

export default function TicketDrawer(props: Props) {
  const { ticketId, ticket, loading, errorText, isOpen, onClose, tab, onTabChange } = props;
  const size = useBreakpointValue({ base: "full", md: "md" }) ?? "md";

  const actions = ticket?.allowedActions ?? [];
  const primary = actions.includes("update")
    ? { label: "Update ticket", icon: faPen }
    : actions.includes("reopen")
      ? { label: "Reopen ticket", icon: faRotateLeft }
      : actions.includes("comment")
        ? { label: "Add update", icon: faComments }
        : { label: "Open ticket", icon: faArrowUpRightFromSquare };

  const progressEvents = (ticket?.events ?? []).filter((e) => PROGRESS_KINDS.includes(e.kind));

  return (
    <Drawer isOpen={isOpen} onClose={onClose} placement="right" size={size}>
      <DrawerOverlay />
      <DrawerContent>
        <DrawerCloseButton aria-label="Close ticket" />
        {!ticket ? (
          <>
            <DrawerHeader borderBottomWidth="1px" pb="12px">
              <Flex align="center" gap="8px" fontSize="13px" color="gray.500" fontWeight="600">
                <FontAwesomeIcon icon={faTicket} />
                {ticketId}
              </Flex>
            </DrawerHeader>
            <DrawerBody>
              {loading ? (
                <Flex direction="column" align="center" py="60px" gap="10px" color="gray.500">
                  <Spinner />
                  Loading ticket…
                </Flex>
              ) : (
                <Alert status="error" borderRadius="8px" fontSize="14px" alignItems="flex-start">
                  <AlertIcon />
                  <Flex direction="column" gap="6px">
                    {errorText ?? "Ticket not found."}
                    <Button size="xs" alignSelf="flex-start" onClick={props.onRetry}>
                      Retry
                    </Button>
                  </Flex>
                </Alert>
              )}
            </DrawerBody>
          </>
        ) : (
          <>
            <DrawerHeader borderBottomWidth="1px" pb="12px">
              <Flex align="center" gap="8px" fontSize="13px" color="gray.500" fontWeight="600">
                <FontAwesomeIcon icon={faTicket} />
                {ticket.id}
                {loading && <Spinner size="xs" />}
              </Flex>
              <Text fontSize="18px" mt="4px" pr="24px" wordBreak="break-word">
                {ticket.title}
              </Text>
              <Flex gap="12px" mt="10px" wrap="wrap" align="center">
                <StatusBadge status={ticket.status} />
                <UrgencyBadge urgency={ticket.urgency} />
                <CategoryMarker category={ticket.category} />
                {ticket.comments.length > 0 && (
                  <Flex align="center" gap="4px" fontSize="12px" color="gray.500" fontWeight="500">
                    <FontAwesomeIcon icon={faComments} /> {ticket.comments.length}
                  </Flex>
                )}
              </Flex>
            </DrawerHeader>

            <DrawerBody px="0">
              <Tabs index={tab === "audit" ? 1 : 0} onChange={(i) => onTabChange(i === 1 ? "audit" : "details")} isLazy>
                <TabList px="24px">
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
                  <TabPanel px="24px">
                    <TicketSummary ticket={ticket} compact />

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
                    <AttachmentList ticketApiId={ticket.apiId} attachments={ticket.attachments} singleColumn />

                    <SectionTitle icon={faWaveSquare}>Progress</SectionTitle>
                    <ProgressTimeline events={progressEvents} />
                  </TabPanel>
                  <TabPanel px="24px">
                    <AuditLog events={ticket.events} />
                  </TabPanel>
                </TabPanels>
              </Tabs>
            </DrawerBody>

            {/* Email ticket is hidden until the email API (Page 5) is built. */}
            <DrawerFooter borderTopWidth="1px" gap="10px" justifyContent="flex-end">
              <Button colorScheme="blue" leftIcon={<FontAwesomeIcon icon={primary.icon} />} onClick={props.onOpenPage}>
                {primary.label}
              </Button>
            </DrawerFooter>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
