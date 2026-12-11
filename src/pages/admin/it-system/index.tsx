// IT ticket desk (Operations › IT System) – Page 1.
// Data: Laravel GraphQL API via components/itTickets/api (tickets, ticket, createTicket).
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  Button,
  ButtonGroup,
  Flex,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  Select,
  SimpleGrid,
  Spinner,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useToast,
} from "@chakra-ui/react";
import {
  faCheckDouble,
  faChevronLeft,
  faChevronRight,
  faDesktop,
  faDiagramProject,
  faList,
  faMagnifyingGlass,
  faPaperclip,
  faPlus,
  faRotateRight,
  faTicket,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useRouter } from "next/router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CategoryMarker, StatusBadge, UrgencyBadge } from "components/itTickets/badges";
import { DeskParams, errorMessage, useItDesk, useItTicket, useItTicketActions } from "components/itTickets/api";
import NewTicketModal from "components/itTickets/NewTicketModal";
import TicketDrawer from "components/itTickets/TicketDrawer";
import {
  CATEGORY_META,
  DeskView,
  formatFixDateLong,
  formatFixDateShort,
  LIMITS,
  OPEN_STATUSES,
  SortKey,
  Status,
  STATUS_META,
  TicketRow,
  Urgency,
  URGENCIES,
  URGENCY_META,
} from "components/itTickets/types";
import AdminLayout from "layouts/admin";

const VIEWS: DeskView[] = ["open", "admin", "customer", "integration", "done"];
const SORTS: { value: SortKey; label: string }[] = [
  { value: "updated", label: "Updated" },
  { value: "urgency", label: "Urgency" },
  { value: "fix_date", label: "Fix date" },
];

const CARDS: {
  view: Exclude<DeskView, "open">;
  label: string;
  caption: string;
  icon: any;
  color: string;
}[] = [
  { view: "admin", label: CATEGORY_META.admin.label, caption: "Open tickets", icon: faDesktop, color: CATEGORY_META.admin.color },
  { view: "customer", label: CATEGORY_META.customer.label, caption: "Open tickets", icon: faUsers, color: CATEGORY_META.customer.color },
  { view: "integration", label: CATEGORY_META.integration.label, caption: "Open tickets", icon: faDiagramProject, color: CATEGORY_META.integration.color },
  { view: "done", label: "Done", caption: "Resolved tickets", icon: faCheckDouble, color: "#16a34a" },
];

const parseParams = (sp: URLSearchParams): DeskParams => {
  const view = sp.get("view") as DeskView;
  const urgency = sp.get("urgency") as Urgency;
  const status = sp.get("status") as Status;
  const sort = sp.get("sort") as SortKey;
  return {
    view: VIEWS.includes(view) ? view : "open",
    q: (sp.get("q") ?? "").slice(0, LIMITS.search),
    urgency: URGENCIES.includes(urgency) ? urgency : "",
    status: OPEN_STATUSES.includes(status) && view !== "done" ? status : "",
    sort: SORTS.some((s) => s.value === sort) ? sort : "updated",
    page: Math.max(1, Number(sp.get("page")) || 1),
  };
};

export default function ItSystemPage() {
  const router = useRouter();
  const pathname = "/admin/it-system";
  // Pages Router: build URLSearchParams from router.query (only string values).
  const searchParams = useMemo(() => {
    const sp = new URLSearchParams();
    Object.entries(router.query).forEach(([k, v]) => {
      if (typeof v === "string") sp.set(k, v);
    });
    return sp;
  }, [router.query]);
  const toast = useToast();

  const params = parseParams(searchParams);
  const ticketId = searchParams.get("ticket");
  const tab = searchParams.get("tab") === "audit" ? "audit" : "details";

  // ---- URL helpers
  const setUrl = useCallback(
    (patch: Record<string, string | number | null>) => {
      const sp = new URLSearchParams(searchParams.toString());
      Object.entries(patch).forEach(([k, v]) => {
        const defaults: Record<string, string> = { view: "open", sort: "updated", page: "1" };
        if (v === null || v === "" || String(v) === defaults[k]) sp.delete(k);
        else sp.set(k, String(v));
      });
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, undefined, { shallow: true, scroll: false });
    },
    [router, pathname, searchParams],
  );

  // ---- desk query: tickets(view, search, priority, status, sort, page)
  const desk = useItDesk(params);
  const result = desk.result;
  // Zero vs unknown: show numbers only after a successful call; a dash before that.
  const firstLoad = !result && desk.loading;
  const refreshing = !!result && desk.loading;
  const failed = !result && !desk.loading && !!desk.error;

  // ---- search box (debounced into the URL)
  const [searchText, setSearchText] = useState(params.q);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => setSearchText(params.q), [params.q]);
  const onSearch = (v: string) => {
    setSearchText(v);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setUrl({ q: v.trim() || null, page: 1 }), 300);
  };

  const isFiltered = params.view !== "open" || !!params.q || !!params.urgency || !!params.status || params.sort !== "updated";

  const selectCard = (v: Exclude<DeskView, "open">) =>
    setUrl({ view: params.view === v ? "open" : v, status: null, page: 1 });
  const clearFilters = () => {
    setSearchText("");
    setUrl({ view: null, q: null, urgency: null, status: null, sort: null, page: null });
  };

  // ---- dialogs: new ticket and quick-view drawer.
  // "Update ticket" in the drawer goes to the full ticket page.
  const [newOpen, setNewOpen] = useState(false);
  const actions = useItTicketActions();

  // Drawer: ticket(id). A ticket the user may not see returns "not found";
  // the drawer shows the error and the desk stays.
  const drawer = useItTicket(ticketId);
  const drawerError = drawer.error ? errorMessage(drawer.error, "Ticket not found.") : drawer.notFound ? "Ticket not found." : null;

  const openTicket = (id: string) => setUrl({ ticket: id, tab: null });
  const openTicketPage = (id: string) => router.push(`${pathname}/${encodeURIComponent(id)}`);

  const perPage = result?.perPage ?? 12;
  const total = result?.total ?? 0;
  const page = result?.page ?? params.page;
  const rangeFirst = total === 0 ? 0 : (page - 1) * perPage + 1;
  const rangeLast = Math.min(page * perPage, total);
  const heading =
    params.view === "open" ? "Open tickets" : params.view === "done" ? "Done" : CATEGORY_META[params.view].label;

  return (
    <AdminLayout>
    <Box pt={{ base: "130px", md: "97px", xl: "97px" }}>
      <Box px={{ base: "12px", md: "24px" }} pt="24px" pb="40px">
        {/* ---------------- Header (Q02–Q06) */}
        <Breadcrumb fontSize="13px" color="gray.500" mb="6px" separator="›">
          <BreadcrumbItem>
            <BreadcrumbLink href="/admin/jobs">Operations</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem isCurrentPage>
            <BreadcrumbLink aria-current="page" fontWeight="600" color="gray.700">
              IT System
            </BreadcrumbLink>
          </BreadcrumbItem>
        </Breadcrumb>

        <Flex justify="space-between" align={{ base: "flex-start", md: "center" }} gap="12px" wrap="wrap" mb="20px">
          <Box>
            <Flex align="center" gap="8px" color="blue.600" fontSize="13px" fontWeight="600">
              <FontAwesomeIcon icon={faTicket} /> Service desk
            </Flex>
            <h1 className="mb-0">IT ticket desk</h1>
            <Text color="gray.500" fontSize="14px">
              Report issues, track progress and review fixes.
            </Text>
          </Box>
          <Button colorScheme="blue" leftIcon={<FontAwesomeIcon icon={faPlus} />} onClick={() => setNewOpen(true)}>
            New ticket
          </Button>
        </Flex>

        {/* ---------------- Queue cards (Q07–Q15): tickets.counts */}
        <SimpleGrid columns={{ base: 2, lg: 4 }} spacing="14px" mb="20px">
          {CARDS.map((c) => {
            const active = params.view === c.view;
            const count = result ? result.counts[c.view] : null;
            return (
              <Box
                key={c.view}
                as="button"
                type="button"
                textAlign="left"
                aria-pressed={active}
                aria-label={`${c.label}, ${count ?? "unknown"} ${c.caption.toLowerCase()}`}
                onClick={() => selectCard(c.view)}
                p="16px"
                bg="white"
                borderRadius="12px"
                border="2px solid"
                borderColor={active ? c.color : "transparent"}
                boxShadow="sm"
                transition="all .15s"
                _hover={{ boxShadow: "md" }}
              >
                <Flex align="center" gap="8px" fontSize="13px" fontWeight="600" color="gray.700">
                  <Box color={c.color}>
                    <FontAwesomeIcon icon={c.icon} />
                  </Box>
                  <Text noOfLines={1}>{c.label}</Text>
                </Flex>
                <Text fontSize="28px" fontWeight="700" mt="6px" lineHeight="1.1">
                  {count ?? "—"}
                </Text>
                <Text fontSize="12px" color="gray.500">
                  {c.caption}
                </Text>
              </Box>
            );
          })}
        </SimpleGrid>

        {/* ---------------- Queue panel (Q16–Q41) */}
        <Box bg="white" borderRadius="12px" boxShadow="sm" overflow="hidden">
          <Flex justify="space-between" align="center" px="16px" pt="14px" wrap="wrap" gap="8px">
            <Flex align="center" gap="8px">
              <FontAwesomeIcon icon={faList} style={{ color: "#64748b" }} />
              <Text fontWeight="700">{heading}</Text>
              <Badge borderRadius="full" px="8px">
                {result ? result.total : "—"}
              </Badge>
            </Flex>
            <IconButton
              aria-label="Refresh tickets"
              icon={<FontAwesomeIcon icon={faRotateRight} spin={refreshing} />}
              size="sm"
              variant="ghost"
              onClick={desk.refetch}
              isDisabled={desk.loading}
            />
          </Flex>

          {/* Filters (Q21–Q24) */}
          <Flex px="16px" py="12px" gap="10px" wrap="wrap">
            <InputGroup flex={{ base: "1 1 100%", md: "1 1 260px" }} maxW={{ md: "360px" }}>
              <InputLeftElement pointerEvents="none" color="gray.400">
                <FontAwesomeIcon icon={faMagnifyingGlass} />
              </InputLeftElement>
              <Input
                placeholder="Search tickets or ID"
                value={searchText}
                maxLength={LIMITS.search}
                onChange={(e) => onSearch(e.target.value)}
                aria-label="Search tickets or ID"
              />
            </InputGroup>
            <Select
              w={{ base: "calc(50% - 5px)", md: "160px" }}
              value={params.urgency}
              onChange={(e) => setUrl({ urgency: e.target.value || null, page: 1 })}
              aria-label="Filter by urgency"
            >
              <option value="">All urgencies</option>
              {URGENCIES.map((u) => (
                <option key={u} value={u}>
                  {URGENCY_META[u].label}
                </option>
              ))}
            </Select>
            {params.view !== "done" && (
              <Select
                w={{ base: "calc(50% - 5px)", md: "170px" }}
                value={params.status}
                onChange={(e) => setUrl({ status: e.target.value || null, page: 1 })}
                aria-label="Filter by status"
              >
                <option value="">All statuses</option>
                {OPEN_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </Select>
            )}
            <Select
              w={{ base: "100%", md: "170px" }}
              value={params.sort}
              onChange={(e) => setUrl({ sort: e.target.value, page: 1 })}
              aria-label="Sort tickets"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  Sort: {s.label}
                </option>
              ))}
            </Select>
          </Flex>

          {/* A refresh failed but older results are still shown. */}
          {result && desk.error && !desk.loading && (
            <Alert status="warning" fontSize="13px" mx="16px" mb="10px" w="auto" borderRadius="8px">
              <AlertIcon />
              {errorMessage(desk.error, "Could not refresh the tickets.")}
              <Button size="xs" ml="auto" onClick={desk.refetch}>
                Retry
              </Button>
            </Alert>
          )}

          {/* Table / states (Q28–Q37) */}
          {firstLoad ? (
            <Flex direction="column" align="center" py="60px" gap="10px" color="gray.500">
              <Spinner />
              Loading tickets…
            </Flex>
          ) : failed ? (
            <Flex direction="column" align="center" py="60px" gap="8px" color="gray.500" textAlign="center" px="16px">
              <Text fontWeight="600" color="gray.700">
                Could not load tickets
              </Text>
              <Text fontSize="14px">{errorMessage(desk.error)}</Text>
              <Button size="sm" colorScheme="blue" variant="outline" onClick={desk.refetch} mt="4px">
                Retry
              </Button>
            </Flex>
          ) : !result || result.total === 0 ? (
            <Flex direction="column" align="center" py="60px" gap="6px" color="gray.500" textAlign="center" px="16px">
              <Text fontWeight="600" color="gray.700">
                {isFiltered ? "No matching tickets" : "No open tickets yet"}
              </Text>
              <Text fontSize="14px">
                {isFiltered ? "Try a different search or filter." : "New tickets will appear here."}
              </Text>
              {isFiltered && (
                <Button size="sm" variant="link" colorScheme="blue" onClick={clearFilters} mt="4px">
                  Clear filters
                </Button>
              )}
            </Flex>
          ) : (
            <>
              {/* Desktop table */}
              <Box display={{ base: "none", md: "block" }} overflowX="auto" opacity={refreshing ? 0.6 : 1}>
                <Table size="sm">
                  <Thead bg="gray.50">
                    <Tr>
                      <Th>Ticket</Th>
                      <Th>Category</Th>
                      <Th>Urgency</Th>
                      <Th>Status</Th>
                      <Th>Est. fix date</Th>
                      <Th w="40px">
                        <Box as="span" srOnly>
                          Open ticket
                        </Box>
                      </Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {result.rows.map((t) => (
                      <Tr
                        key={t.id}
                        cursor="pointer"
                        _hover={{ bg: "gray.50" }}
                        bg={ticketId === t.id ? "blue.50" : undefined}
                        onClick={() => openTicket(t.id)}
                      >
                        <Td py="10px" maxW="420px">
                          <TicketCell t={t} onOpen={openTicket} />
                        </Td>
                        <Td>
                          <CategoryMarker category={t.category} />
                        </Td>
                        <Td>
                          <UrgencyBadge urgency={t.urgency} />
                        </Td>
                        <Td>
                          <StatusBadge status={t.status} />
                        </Td>
                        <Td fontSize="13px" color={t.fixDate ? undefined : "gray.500"} title={formatFixDateLong(t.fixDate)}>
                          {formatFixDateShort(t.fixDate)}
                        </Td>
                        <Td color="gray.400">
                          {ticketId === t.id && drawer.loading ? <Spinner size="xs" /> : <FontAwesomeIcon icon={faChevronRight} />}
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </Box>

              {/* Mobile stacked rows */}
              <Box display={{ base: "block", md: "none" }} opacity={refreshing ? 0.6 : 1}>
                {result.rows.map((t) => (
                  <Box
                    key={t.id}
                    px="16px"
                    py="12px"
                    borderTop="1px solid"
                    borderColor="gray.100"
                    onClick={() => openTicket(t.id)}
                    cursor="pointer"
                  >
                    <Flex justify="space-between" gap="8px">
                      <TicketCell t={t} onOpen={openTicket} />
                      <Box color="gray.400" pt="4px">
                        {ticketId === t.id && drawer.loading ? <Spinner size="xs" /> : <FontAwesomeIcon icon={faChevronRight} />}
                      </Box>
                    </Flex>
                    <Flex gap="12px" wrap="wrap" mt="8px" align="center">
                      <CategoryMarker category={t.category} />
                      <UrgencyBadge urgency={t.urgency} />
                      <StatusBadge status={t.status} />
                      <Text fontSize="12px" color="gray.500">
                        Est. fix date: {formatFixDateShort(t.fixDate)}
                      </Text>
                    </Flex>
                  </Box>
                ))}
              </Box>
            </>
          )}

          {/* Footer (Q38–Q42): tickets.total · current_page · last_page */}
          {result && (
            <Flex
              justify="space-between"
              align="center"
              px="16px"
              py="10px"
              borderTop="1px solid"
              borderColor="gray.100"
              fontSize="13px"
              color="gray.600"
              wrap="wrap"
              gap="8px"
            >
              <Flex gap="12px" align="center">
                <Text>
                  {refreshing
                    ? "Refreshing…"
                    : total === 0
                      ? "0 tickets"
                      : `${rangeFirst}–${rangeLast} of ${total} tickets`}
                </Text>
                {isFiltered && total > 0 && (
                  <Button size="xs" variant="link" colorScheme="blue" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )}
              </Flex>
              {result.pageCount > 1 && (
                <ButtonGroup size="sm" variant="outline">
                  <IconButton
                    aria-label="Previous page"
                    icon={<FontAwesomeIcon icon={faChevronLeft} />}
                    isDisabled={page <= 1 || desk.loading}
                    onClick={() => setUrl({ page: page - 1 })}
                  />
                  <IconButton
                    aria-label="Next page"
                    icon={<FontAwesomeIcon icon={faChevronRight} />}
                    isDisabled={page >= result.pageCount || desk.loading}
                    onClick={() => setUrl({ page: page + 1 })}
                  />
                </ButtonGroup>
              )}
            </Flex>
          )}
        </Box>
      </Box>

      {/* ---------------- Dialogs */}
      <NewTicketModal
        isOpen={newOpen}
        onClose={() => setNewOpen(false)}
        onCreate={actions.createTicket}
        onCreated={(displayKey) => {
          setNewOpen(false);
          toast({ status: "success", title: `${displayKey} created`, isClosable: true });
          setUrl({ ticket: displayKey, tab: null });
          desk.refetch();
        }}
      />

      <TicketDrawer
        ticketId={ticketId}
        ticket={drawer.ticket}
        loading={drawer.loading}
        errorText={drawerError}
        isOpen={!!ticketId}
        onClose={() => setUrl({ ticket: null, tab: null })}
        tab={tab}
        onTabChange={(t) => setUrl({ tab: t === "audit" ? "audit" : null })}
        onRetry={drawer.refetch}
        onOpenPage={() => ticketId && openTicketPage(ticketId)}
      />
    </Box>
    </AdminLayout>
  );
}

function TicketCell({ t, onOpen }: { t: TicketRow; onOpen: (id: string) => void }) {
  return (
    <Box minW={0}>
      <Flex align="center" gap="8px" fontSize="12px" color="gray.500">
        <Text>{t.id}</Text>
        {t.attachmentsCount > 0 && (
          <Flex align="center" gap="3px" aria-label={`${t.attachmentsCount} attachments`}>
            <FontAwesomeIcon icon={faPaperclip} />
            {t.attachmentsCount}
          </Flex>
        )}
      </Flex>
      <Text
        as="a"
        href={`?ticket=${encodeURIComponent(t.id)}`}
        onClick={(e: React.MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          onOpen(t.id);
        }}
        fontWeight="600"
        fontSize="14px"
        color="gray.800"
        _hover={{ color: "blue.600", textDecoration: "underline" }}
        wordBreak="break-word"
        whiteSpace="normal"
      >
        {t.title}
      </Text>
    </Box>
  );
}
