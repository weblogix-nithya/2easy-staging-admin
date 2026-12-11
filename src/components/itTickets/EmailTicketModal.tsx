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
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  Textarea,
} from "@chakra-ui/react";
import {
  faChevronDown,
  faChevronRight,
  faCopy,
  faDownload,
  faEnvelope,
  faEnvelopeOpenText,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useMemo, useState } from "react";
import { ConflictError } from "./api";
import {
  buildEmailBody,
  buildEmailSubject,
  formatTicketNumber,
  LIMITS,
  parseRecipients,
  Ticket,
  TicketMessage,
} from "./types";

interface Props {
  ticket: Ticket | null;
  isOpen: boolean;
  isExample: boolean;
  onClose: () => void;
  onPrepare: (
    id: string,
    revision: number,
    input: { to: string[]; cc: string[]; intro: string },
  ) => Promise<TicketMessage>;
}

const buildEml = (m: TicketMessage) => {
  const lines = [
    "X-Unsent: 1",
    `To: ${m.to.join(", ")}`,
    ...(m.cc.length ? [`Cc: ${m.cc.join(", ")}`] : []),
    `Subject: ${m.subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    m.body,
  ];
  return lines.join("\r\n");
};

export default function EmailTicketModal({ ticket, isOpen, isExample, onClose, onPrepare }: Props) {
  const [toRaw, setToRaw] = useState("");
  const [ccRaw, setCcRaw] = useState("");
  const [intro, setIntro] = useState("");
  const [previewOpen, setPreviewOpen] = useState(true);
  const [error, setError] = useState<{ msg: string; field?: "to" | "cc" } | null>(null);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<TicketMessage | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [baseRevision, setBaseRevision] = useState(0);

  useEffect(() => {
    if (isOpen && ticket) {
      setToRaw("");
      setCcRaw("");
      setIntro("");
      setPreviewOpen(true);
      setError(null);
      setReceipt(null);
      setCopyState("idle");
      setBaseRevision(ticket.revision);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const subject = useMemo(() => (ticket ? buildEmailSubject(ticket) : ""), [ticket]);
  const body = useMemo(() => (ticket ? buildEmailBody(ticket, intro) : ""), [ticket, intro]);

  if (!ticket) return null;
  const stale = !receipt && ticket.revision !== baseRevision;

  const prepare = async () => {
    const parsed = parseRecipients(toRaw, ccRaw);
    if (parsed.error) {
      setError({ msg: parsed.error, field: parsed.field });
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const m = await onPrepare(ticket.id, baseRevision, { to: parsed.to, cc: parsed.cc, intro });
      setReceipt(m);
    } catch (err: any) {
      if (err instanceof ConflictError) setBaseRevision(ticket.revision);
      setError({ msg: err?.message ?? "Could not prepare the draft. Please try again." });
    } finally {
      setSaving(false);
    }
  };

  const mailtoHref = receipt
    ? `mailto:${receipt.to.map(encodeURIComponent).join(",")}?${[
        receipt.cc.length ? `cc=${receipt.cc.map(encodeURIComponent).join(",")}` : "",
        `subject=${encodeURIComponent(receipt.subject)}`,
        `body=${encodeURIComponent(receipt.body)}`,
      ]
        .filter(Boolean)
        .join("&")}`
    : "#";

  const downloadEml = () => {
    if (!receipt) return;
    const blob = new Blob([buildEml(receipt)], { type: "message/rfc822" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${formatTicketNumber(ticket.number)}-draft.eml`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const copy = async () => {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(`${receipt.subject}\n\n${receipt.body}`);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      size="xl"
      closeOnOverlayClick={!saving}
      closeOnEsc={!saving}
      isCentered
      scrollBehavior="inside"
    >
      <ModalOverlay />
      <ModalContent mx="12px">
        <ModalHeader pb="4px">
          <Flex align="center" gap="10px">
            <Flex w="30px" h="30px" borderRadius="8px" bg="blue.50" color="blue.600" align="center" justify="center">
              <FontAwesomeIcon icon={faEnvelope} />
            </Flex>
            Email ticket
          </Flex>
          <Text fontSize="13px" fontWeight="400" color="gray.500" mt="4px" noOfLines={2}>
            {formatTicketNumber(ticket.number)} · {ticket.title}
          </Text>
        </ModalHeader>
        <ModalCloseButton isDisabled={saving} aria-label="Close" />

        <ModalBody>
          {receipt ? (
            // ---------------- Receipt (E14–E20)
            <>
              <Flex align="center" gap="10px" p="12px" bg="blue.50" borderRadius="8px" mb="14px">
                <FontAwesomeIcon icon={faEnvelopeOpenText} style={{ color: "#2563eb" }} />
                <Box>
                  <Text fontWeight="700" fontSize="14px">
                    Email draft ready
                  </Text>
                  <Text fontSize="13px" color="gray.600">
                    Nothing has been sent. Open it in your email app or download it to review and send.
                  </Text>
                </Box>
              </Flex>
              <Text fontSize="14px">
                <b>To:</b> {receipt.to.join(", ")}
              </Text>
              {receipt.cc.length > 0 && (
                <Text fontSize="14px">
                  <b>Cc:</b> {receipt.cc.join(", ")}
                </Text>
              )}
              <Flex gap="8px" wrap="wrap" my="14px">
                <Button as="a" href={mailtoHref} size="sm" colorScheme="blue" leftIcon={<FontAwesomeIcon icon={faEnvelope} />}>
                  Open email app
                </Button>
                <Button size="sm" variant="outline" onClick={downloadEml} leftIcon={<FontAwesomeIcon icon={faDownload} />}>
                  Download .eml
                </Button>
                <Button size="sm" variant="outline" onClick={copy} leftIcon={<FontAwesomeIcon icon={faCopy} />}>
                  {copyState === "copied" ? "Copied" : "Copy message"}
                </Button>
              </Flex>
              {copyState === "failed" && (
                <Text fontSize="13px" color="orange.600" mb="8px" role="alert">
                  Couldn&apos;t copy automatically. Select the text below and copy it manually.
                </Text>
              )}
              <Box p="12px" bg="gray.50" borderRadius="8px" fontSize="13px" userSelect="text">
                <Text fontWeight="600" mb="8px">
                  {receipt.subject}
                </Text>
                <Text whiteSpace="pre-wrap">{receipt.body}</Text>
              </Box>
            </>
          ) : (
            // ---------------- Compose (E03–E10)
            <>
              {error && !error.field && (
                <Alert status="error" borderRadius="8px" mb="14px" fontSize="14px">
                  <AlertIcon />
                  {error.msg}
                </Alert>
              )}
              {stale && (
                <Alert status="warning" borderRadius="8px" mb="14px" fontSize="14px">
                  <AlertIcon />
                  This ticket was updated. The preview now shows the latest details.
                </Alert>
              )}

              <FormControl isRequired isInvalid={error?.field === "to"} mb="12px">
                <FormLabel fontSize="14px">To</FormLabel>
                <Textarea
                  rows={2}
                  autoFocus
                  value={toRaw}
                  maxLength={LIMITS.maxRecipientField}
                  placeholder="name@example.com, another@example.com"
                  onChange={(e) => setToRaw(e.target.value)}
                  isDisabled={saving}
                />
                {error?.field === "to" ? (
                  <FormErrorMessage>{error.msg}</FormErrorMessage>
                ) : (
                  <FormHelperText fontSize="12px">Separate addresses with commas, semicolons or new lines.</FormHelperText>
                )}
              </FormControl>

              <FormControl isInvalid={error?.field === "cc"} mb="12px">
                <FormLabel fontSize="14px">
                  Cc{" "}
                  <Text as="span" fontSize="12px" color="gray.500" fontWeight="400">
                    Optional
                  </Text>
                </FormLabel>
                <Textarea
                  rows={1}
                  value={ccRaw}
                  maxLength={LIMITS.maxRecipientField}
                  onChange={(e) => setCcRaw(e.target.value)}
                  isDisabled={saving}
                />
                {error?.field === "cc" && <FormErrorMessage>{error.msg}</FormErrorMessage>}
              </FormControl>

              <FormControl mb="12px">
                <FormLabel fontSize="14px">
                  Message{" "}
                  <Text as="span" fontSize="12px" color="gray.500" fontWeight="400">
                    Optional
                  </Text>
                </FormLabel>
                <Textarea
                  rows={3}
                  value={intro}
                  maxLength={LIMITS.intro}
                  placeholder="Add a short note above the ticket details"
                  onChange={(e) => setIntro(e.target.value)}
                  isDisabled={saving}
                />
                <FormHelperText fontSize="12px" textAlign="right">
                  {intro.length}/{LIMITS.intro}
                </FormHelperText>
              </FormControl>

              <Button
                variant="link"
                size="sm"
                onClick={() => setPreviewOpen((v) => !v)}
                aria-expanded={previewOpen}
                leftIcon={<FontAwesomeIcon icon={previewOpen ? faChevronDown : faChevronRight} />}
                mb="8px"
              >
                Email preview
              </Button>
              {previewOpen && (
                <Box p="12px" bg="gray.50" borderRadius="8px" fontSize="13px">
                  <Text fontWeight="600" mb="8px">
                    {subject}
                  </Text>
                  <Text whiteSpace="pre-wrap">{body}</Text>
                </Box>
              )}

              <Text fontSize="12px" color="gray.500" mt="10px">
                {isExample ? "Example draft. " : ""}
                Company mail isn&apos;t connected yet, so you can prepare a draft for your own email app. Files and the
                internal audit log stay in the ticket.
              </Text>
            </>
          )}
        </ModalBody>

        <ModalFooter gap="10px">
          {receipt ? (
            <Button colorScheme="blue" onClick={onClose}>
              Back to ticket
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={onClose} isDisabled={saving}>
                Back
              </Button>
              <Button colorScheme="blue" onClick={prepare} isLoading={saving} loadingText="Preparing…">
                Prepare email draft
              </Button>
            </>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
