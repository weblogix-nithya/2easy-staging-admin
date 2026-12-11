// Right-hand conversation thread on the ticket page: search, list and composer.
// Search: type a comment number (#3 or 3) and press Enter to jump to it, or type
// text and press Enter to step through matches (Shift+Enter goes back).
import {
  Avatar,
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  InputRightElement,
  Text,
  Textarea,
  useToast,
} from "@chakra-ui/react";
import {
  faChevronDown,
  faChevronUp,
  faComments,
  faMagnifyingGlass,
  faPaperclip,
  faLock,
  faPaperPlane,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useMemo, useRef, useState } from "react";
import { newSubmissionKey } from "./api";
import { useDropzone } from "react-dropzone";
import { useDownload } from "./TicketParts";
import { formatBytes, LIMITS, Person, TicketComment, validateFiles } from "./types";

interface Props {
  ticketApiId: string;
  comments: TicketComment[];
  me: Person;
  isIT: boolean;
  /** allowed_actions has internal_note */
  canInternal: boolean;
  /** Done tickets lock comments until IT reopens them. */
  locked: boolean;
  onSend: (body: string, files: File[], internal: boolean, submissionKey: string) => Promise<unknown>;
  onEdit: (id: string, body: string) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
}

const ID_RE = /^#?\s*(\d+)$/;

export default function CommentsPanel(props: Props) {
  const { ticketApiId, comments, me, isIT, canInternal, locked, onSend, onEdit, onDelete } = props;
  const toast = useToast();
  const { download } = useDownload(ticketApiId);
  const [text, setText] = useState("");
  const [internal, setInternal] = useState(false);
  const submissionKey = useRef(newSubmissionKey());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const saveEdit = async (id: string) => {
    if (!editText.trim()) return;
    setBusyId(id);
    try {
      await onEdit(id, editText);
      setEditingId(null);
    } catch (err: any) {
      toast({ status: "error", title: err?.message ?? "Could not edit the comment.", isClosable: true });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this comment?")) return;
    setBusyId(id);
    try {
      await onDelete(id);
    } catch (err: any) {
      toast({ status: "error", title: err?.message ?? "Could not delete the comment.", isClosable: true });
    } finally {
      setBusyId(null);
    }
  };
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // ---- search
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(-1);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [searchMsg, setSearchMsg] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<string, HTMLDivElement>());

  const q = query.trim();
  const idMatch = q.match(ID_RE);
  const textMatches = useMemo(() => {
    if (!q || idMatch) return [];
    const needle = q.toLowerCase();
    return comments.filter(
      (c) => c.body.toLowerCase().includes(needle) || c.author.name.toLowerCase().includes(needle),
    );
  }, [comments, q, idMatch]);

  // Keep the newest comment in view when one is added (unless the user is searching).
  useEffect(() => {
    const el = listRef.current;
    if (el && !q) el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comments.length]);

  const scrollToComment = (id: string) => {
    const list = listRef.current;
    const el = itemRefs.current.get(id);
    if (!list || !el) return;
    list.scrollTo({ top: el.offsetTop - list.clientHeight / 2 + el.clientHeight / 2, behavior: "smooth" });
    setFocusId(id);
  };

  const runSearch = (direction: 1 | -1) => {
    if (!q) return;
    if (idMatch) {
      const n = Number(idMatch[1]);
      const hit = comments.find((c) => c.number === n);
      if (hit) {
        setSearchMsg(null);
        scrollToComment(hit.id);
      } else {
        setFocusId(null);
        setSearchMsg(`Comment #${n} not found`);
      }
      return;
    }
    if (!textMatches.length) {
      setFocusId(null);
      setSearchMsg("No matching comments");
      return;
    }
    const next =
      activeIdx < 0 ? 0 : (activeIdx + direction + textMatches.length) % textMatches.length;
    setActiveIdx(next);
    setSearchMsg(null);
    scrollToComment(textMatches[next].id);
  };

  const clearSearch = () => {
    setQuery("");
    setActiveIdx(-1);
    setFocusId(null);
    setSearchMsg(null);
  };

  // ---- composer
  const { getRootProps, getInputProps, open, isDragActive } = useDropzone({
    multiple: true,
    noClick: true,
    noKeyboard: true,
    disabled: sending || locked,
    onDrop: (accepted) => {
      const res = validateFiles(files, accepted);
      setFileError(res.error);
      if (!res.error) setFiles(res.accepted);
    },
  });

  const canSend = (text.trim().length > 0 || files.length > 0) && !sending && !locked;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      // Same key on retry; a new one once the comment is saved.
      await onSend(text, files, canInternal && internal, submissionKey.current);
      submissionKey.current = newSubmissionKey();
      setText("");
      setInternal(false);
      setFiles([]);
      setFileError(null);
      clearSearch();
    } catch (err: any) {
      toast({ status: "error", title: err?.message ?? "Could not send the comment.", isClosable: true });
    } finally {
      setSending(false);
    }
  };

  const needle = !idMatch && q ? q.toLowerCase() : "";
  const highlight = (body: string, onBlue: boolean) => {
    if (!needle) return body;
    const parts: React.ReactNode[] = [];
    const lower = body.toLowerCase();
    let from = 0;
    let i = lower.indexOf(needle);
    while (i >= 0) {
      parts.push(body.slice(from, i));
      parts.push(
        <Box as="mark" key={i} bg={onBlue ? "yellow.300" : "yellow.200"} color="gray.900" borderRadius="2px" px="1px">
          {body.slice(i, i + needle.length)}
        </Box>,
      );
      from = i + needle.length;
      i = lower.indexOf(needle, from);
    }
    parts.push(body.slice(from));
    return parts;
  };

  return (
    <Flex
      direction="column"
      bg="white"
      borderRadius="12px"
      boxShadow="sm"
      h={{ base: "600px", lg: "calc(100vh - 120px)" }}
      position={{ lg: "sticky" }}
      top={{ lg: "108px" }}
      {...getRootProps()}
      outline={isDragActive ? "2px dashed" : undefined}
      outlineColor="blue.400"
    >
      <input {...getInputProps()} accept=".png,.jpg,.jpeg,.pdf,.txt,.log,.csv" />

      {/* Header + search */}
      <Box px="16px" pt="14px" pb="10px" borderBottom="1px solid" borderColor="gray.100">
        <Flex align="center" gap="8px" mb="10px">
          <FontAwesomeIcon icon={faComments} style={{ color: "#64748b" }} />
          <Text fontWeight="700">Comments</Text>
          <Badge borderRadius="full" px="8px">
            {comments.length}
          </Badge>
        </Flex>
        <Flex gap="6px" align="center">
          <InputGroup size="sm">
            <InputLeftElement pointerEvents="none" color="gray.400">
              <FontAwesomeIcon icon={faMagnifyingGlass} />
            </InputLeftElement>
            <Input
              borderRadius="8px"
              placeholder="Search comments or #number, press Enter"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(-1);
                setSearchMsg(null);
                setFocusId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  runSearch(e.shiftKey ? -1 : 1);
                } else if (e.key === "Escape") clearSearch();
              }}
              aria-label="Search comments"
            />
            {query && (
              <InputRightElement>
                <IconButton
                  aria-label="Clear search"
                  icon={<FontAwesomeIcon icon={faXmark} />}
                  size="xs"
                  variant="ghost"
                  onClick={clearSearch}
                />
              </InputRightElement>
            )}
          </InputGroup>
          {textMatches.length > 0 && (
            <Flex align="center" gap="2px" flexShrink={0}>
              <Text fontSize="12px" color="gray.600" minW="38px" textAlign="center">
                {activeIdx < 0 ? textMatches.length : `${activeIdx + 1}/${textMatches.length}`}
              </Text>
              <IconButton
                aria-label="Previous match"
                icon={<FontAwesomeIcon icon={faChevronUp} />}
                size="xs"
                variant="ghost"
                onClick={() => runSearch(-1)}
              />
              <IconButton
                aria-label="Next match"
                icon={<FontAwesomeIcon icon={faChevronDown} />}
                size="xs"
                variant="ghost"
                onClick={() => runSearch(1)}
              />
            </Flex>
          )}
        </Flex>
        {searchMsg && (
          <Text role="status" fontSize="12px" color="red.500" mt="6px">
            {searchMsg}
          </Text>
        )}
      </Box>

      {/* Thread */}
      <Box ref={listRef} flex="1" minH={0} overflowY="auto" px="16px" py="12px" position="relative">
        {comments.length === 0 ? (
          <Flex direction="column" align="center" justify="center" h="100%" color="gray.500" textAlign="center">
            <Text fontWeight="600" color="gray.700">
              No comments yet
            </Text>
            <Text fontSize="13px">Ask a question or share an update below.</Text>
          </Flex>
        ) : (
          comments.map((c) => {
            const mine = !!me.name && c.author.name === me.name;
            const focused = focusId === c.id;
            return (
              <Flex
                key={c.id}
                ref={(el: HTMLDivElement | null) => {
                  if (el) itemRefs.current.set(c.id, el);
                  else itemRefs.current.delete(c.id);
                }}
                gap="10px"
                mb="14px"
                ml={c.parentId ? "28px" : 0}
                direction={mine ? "row-reverse" : "row"}
                p="4px"
                borderRadius="10px"
                bg={focused ? "yellow.50" : "transparent"}
                outline={focused ? "2px solid" : "none"}
                outlineColor="yellow.400"
                transition="background .3s"
              >
                <Avatar name={c.author.name} size="sm" bg={c.fromIT ? "blue.500" : "teal.500"} color="white" />
                <Box maxW="80%">
                  <Flex
                    gap="6px"
                    align="center"
                    fontSize="12px"
                    color="gray.500"
                    mb="3px"
                    justify={mine ? "flex-end" : "flex-start"}
                    wrap="wrap"
                  >
                    <Text fontWeight="700" color="gray.500">
                      #{c.number}
                    </Text>
                    <Text fontWeight="600" color="gray.700">
                      {mine ? "You" : c.author.name}
                    </Text>
                    {c.fromIT && (
                      <Badge colorScheme="blue" fontSize="9px">
                        IT
                      </Badge>
                    )}
                    {c.internal && (
                      <Badge colorScheme="orange" fontSize="9px">
                        Internal
                      </Badge>
                    )}
                    {c.parentId && <Text>reply</Text>}
                    <Text>{c.atDisplay}</Text>
                  </Flex>
                  <Box
                    bg={c.isDeleted ? "gray.50" : c.internal ? "orange.50" : mine ? "blue.500" : "gray.100"}
                    color={c.isDeleted ? "gray.500" : c.internal ? "gray.800" : mine ? "white" : "gray.800"}
                    px="12px"
                    py="8px"
                    borderRadius="12px"
                    borderTopRightRadius={mine ? "2px" : "12px"}
                    borderTopLeftRadius={mine ? "12px" : "2px"}
                    fontSize="14px"
                  >
                    {c.isDeleted ? (
                      <Text fontStyle="italic">Comment deleted</Text>
                    ) : editingId === c.id ? (
                      <Box>
                        <Textarea
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          maxLength={LIMITS.comment}
                          rows={3}
                          bg="white"
                          color="gray.800"
                          isDisabled={busyId === c.id}
                          aria-label="Edit comment"
                        />
                        <Flex gap="6px" justify="flex-end" mt="6px">
                          <Button size="xs" variant="ghost" color="inherit" onClick={() => setEditingId(null)}>
                            Cancel
                          </Button>
                          <Button size="xs" onClick={() => saveEdit(c.id)} isLoading={busyId === c.id}>
                            Save
                          </Button>
                        </Flex>
                      </Box>
                    ) : (
                      c.body && (
                        <Text whiteSpace="pre-wrap" wordBreak="break-word">
                          {highlight(c.body, mine && !c.internal)}
                        </Text>
                      )
                    )}
                    {c.attachments.map((a) => (
                      <Flex
                        key={a.id}
                        as="button"
                        type="button"
                        onClick={() => download(a)}
                        align="center"
                        gap="6px"
                        mt={c.body ? "6px" : 0}
                        fontSize="12px"
                        textDecoration="underline"
                        aria-label={`Download ${a.name}`}
                      >
                        <FontAwesomeIcon icon={faPaperclip} />
                        <Text noOfLines={1}>{a.name}</Text>
                        <Text opacity={0.8}>({formatBytes(a.bytes)})</Text>
                      </Flex>
                    ))}
                  </Box>
                  {!c.isDeleted && editingId !== c.id && (c.canEdit || c.canDelete) && !locked && (
                    <Flex gap="10px" mt="3px" fontSize="11px" justify={mine ? "flex-end" : "flex-start"}>
                      {c.canEdit && (
                        <Button
                          size="xs"
                          variant="link"
                          fontSize="11px"
                          onClick={() => {
                            setEditingId(c.id);
                            setEditText(c.body);
                          }}
                        >
                          Edit
                        </Button>
                      )}
                      {c.canDelete && (
                        <Button
                          size="xs"
                          variant="link"
                          fontSize="11px"
                          colorScheme="red"
                          onClick={() => remove(c.id)}
                          isDisabled={busyId === c.id}
                        >
                          Delete
                        </Button>
                      )}
                    </Flex>
                  )}
                </Box>
              </Flex>
            );
          })
        )}
      </Box>

      {/* Composer */}
      {locked ? (
        <Flex px="16px" py="14px" borderTop="1px solid" borderColor="gray.100" align="center" gap="8px" fontSize="13px" color="gray.500">
          <FontAwesomeIcon icon={faLock} />
          This ticket is Done. Comments are locked until IT reopens it.
        </Flex>
      ) : (
      <Box px="16px" py="12px" borderTop="1px solid" borderColor="gray.100">
        {files.length > 0 && (
          <Flex wrap="wrap" gap="6px" mb="8px">
            {files.map((f, i) => (
              <Flex
                key={`${f.name}-${i}`}
                align="center"
                gap="4px"
                pl="8px"
                border="1px solid"
                borderColor="gray.200"
                borderRadius="full"
                fontSize="12px"
              >
                <Text noOfLines={1} maxW="160px">
                  {f.name}
                </Text>
                <IconButton
                  aria-label={`Remove ${f.name}`}
                  icon={<FontAwesomeIcon icon={faXmark} />}
                  size="xs"
                  variant="ghost"
                  borderRadius="full"
                  isDisabled={sending}
                  onClick={() => {
                    setFileError(null);
                    setFiles(files.filter((_, j) => j !== i));
                  }}
                />
              </Flex>
            ))}
          </Flex>
        )}
        {fileError && (
          <Text role="alert" color="red.500" fontSize="12px" mb="6px">
            {fileError}
          </Text>
        )}
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              send();
            }
          }}
          maxLength={LIMITS.comment}
          rows={3}
          resize="none"
          placeholder={isIT ? "Reply to the requester…" : "Write a comment for IT…"}
          isDisabled={sending}
          aria-label="Write a comment"
        />
        <Flex justify="space-between" align="center" mt="8px">
          <Flex align="center" gap="8px">
            <IconButton
              aria-label="Attach files"
              icon={<FontAwesomeIcon icon={faPaperclip} />}
              size="sm"
              variant="ghost"
              onClick={open}
              isDisabled={sending}
            />
            <Text fontSize="11px" color="gray.500">
              {text.length}/{LIMITS.comment} · Ctrl+Enter to send
            </Text>
            {canInternal && (
              <Checkbox
                size="sm"
                isChecked={internal}
                onChange={(e) => setInternal(e.target.checked)}
                isDisabled={sending}
              >
                <Text fontSize="12px">Internal note (IT only)</Text>
              </Checkbox>
            )}
          </Flex>
          <Button
            colorScheme="blue"
            size="sm"
            rightIcon={<FontAwesomeIcon icon={faPaperPlane} />}
            onClick={send}
            isLoading={sending}
            loadingText="Sending"
            isDisabled={!canSend}
          >
            Send
          </Button>
        </Flex>
      </Box>
      )}
    </Flex>
  );
}
