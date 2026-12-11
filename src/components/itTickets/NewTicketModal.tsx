// Page 2 · New ticket dialog: ticketFormOptions → createTicket.
import {
  Alert,
  AlertIcon,
  Button,
  Flex,
  FormControl,
  FormErrorMessage,
  FormHelperText,
  FormLabel,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Select,
  SimpleGrid,
  Spinner,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { faPlus } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useRef, useState } from "react";
import AttachmentPicker from "./AttachmentPicker";
import { CreateInput, errorMessage, newSubmissionKey, useItFormOptions } from "./api";
import { LIMITS } from "./types";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (input: CreateInput) => Promise<{ id: string; displayKey: string }>;
  onCreated: (displayKey: string) => void;
}

export default function NewTicketModal({ isOpen, onClose, onCreate, onCreated }: Props) {
  const { options, loading: optionsLoading, error: optionsError } = useItFormOptions(!isOpen);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("");
  const [branchId, setBranchId] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ title?: string; description?: string; branch?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submissionKey = useRef("");
  const titleRef = useRef<HTMLInputElement>(null);

  const showBranch = !!options?.canPickBranch;
  const branchRequired = showBranch && !options?.myBranch;

  // Fresh form (and a fresh submission key) every time the dialog opens.
  useEffect(() => {
    if (isOpen) {
      submissionKey.current = newSubmissionKey();
      setTitle("");
      setDescription("");
      setFiles([]);
      setFileError(null);
      setErrors({});
      setFormError(null);
    }
  }, [isOpen]);

  // Preselect the defaults once the options arrive.
  useEffect(() => {
    if (!isOpen || !options) return;
    const pick = (list: { key: string; is_default?: boolean }[]) =>
      (list.find((o) => o.is_default) ?? list[0])?.key ?? "";
    setCategory(pick(options.categories));
    setPriority(pick(options.priorities));
    setBranchId(options.myBranch?.id ?? "");
  }, [isOpen, options]);

  const submit = async () => {
    const e: typeof errors = {};
    if (!title.trim()) e.title = "Enter a ticket title.";
    if (!description.trim()) e.description = "Describe the problem.";
    if (branchRequired && !branchId) e.branch = "Choose a branch.";
    setErrors(e);
    if (Object.keys(e).length || fileError) {
      setFormError("Please fix the highlighted fields.");
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const t = await onCreate({
        title,
        description,
        categoryKey: category,
        priorityKey: priority,
        branchId: showBranch ? branchId || null : null,
        files,
        // Reused on retry so a double click never creates two tickets.
        submissionKey: submissionKey.current,
      });
      onCreated(t.displayKey);
    } catch (err: any) {
      setFormError(err?.message ?? "Could not create the ticket. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const ready = !!options && !optionsLoading;

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      size="xl"
      initialFocusRef={titleRef}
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
              <FontAwesomeIcon icon={faPlus} />
            </Flex>
            New ticket
          </Flex>
          <Text fontSize="14px" fontWeight="400" color="gray.500" mt="4px">
            Tell IT what needs fixing. You can follow progress on the desk.
          </Text>
        </ModalHeader>
        <ModalCloseButton isDisabled={saving} aria-label="Close" />
        <ModalBody>
          {optionsError && !options && (
            <Alert status="error" borderRadius="8px" mb="14px" fontSize="14px">
              <AlertIcon />
              {errorMessage(optionsError, "Could not load the form options.")}
            </Alert>
          )}
          {formError && (
            <Alert status="error" borderRadius="8px" mb="14px" fontSize="14px">
              <AlertIcon />
              {formError}
            </Alert>
          )}

          <FormControl isRequired isInvalid={!!errors.title} mb="14px">
            <FormLabel fontSize="14px">Ticket title</FormLabel>
            <Input
              ref={titleRef}
              value={title}
              maxLength={LIMITS.title}
              placeholder="Summarise what needs fixing"
              onChange={(e) => setTitle(e.target.value)}
              isDisabled={saving}
            />
            {errors.title ? (
              <FormErrorMessage>{errors.title}</FormErrorMessage>
            ) : (
              <FormHelperText textAlign="right" fontSize="12px">
                {title.length}/{LIMITS.title}
              </FormHelperText>
            )}
          </FormControl>

          <SimpleGrid columns={{ base: 1, sm: 2 }} spacing="14px" mb="14px">
            <FormControl isRequired>
              <FormLabel fontSize="14px">Category</FormLabel>
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                isDisabled={saving || !ready}
                icon={optionsLoading ? <Spinner size="xs" /> : undefined}
              >
                {(options?.categories ?? []).map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormControl>
            <FormControl isRequired>
              <FormLabel fontSize="14px">Urgency</FormLabel>
              <Select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                isDisabled={saving || !ready}
                icon={optionsLoading ? <Spinner size="xs" /> : undefined}
              >
                {(options?.priorities ?? []).map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </FormControl>
            {showBranch && (
              <FormControl isRequired={branchRequired} isInvalid={!!errors.branch}>
                <FormLabel fontSize="14px">Branch</FormLabel>
                <Select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  isDisabled={saving}
                  placeholder={branchRequired ? "Choose a branch" : "My branch"}
                >
                  {(options?.branches ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
                {errors.branch && <FormErrorMessage>{errors.branch}</FormErrorMessage>}
              </FormControl>
            )}
          </SimpleGrid>

          <FormControl isRequired isInvalid={!!errors.description} mb="14px">
            <FormLabel fontSize="14px">Description</FormLabel>
            <Textarea
              value={description}
              maxLength={LIMITS.description}
              rows={5}
              placeholder="What went wrong, where it happened and what you expected to happen"
              onChange={(e) => setDescription(e.target.value)}
              isDisabled={saving}
            />
            {errors.description ? (
              <FormErrorMessage>{errors.description}</FormErrorMessage>
            ) : (
              <FormHelperText textAlign="right" fontSize="12px">
                {description.length}/{LIMITS.description}
              </FormHelperText>
            )}
          </FormControl>

          <AttachmentPicker files={files} onChange={setFiles} error={fileError} onError={setFileError} disabled={saving} />
        </ModalBody>
        <ModalFooter gap="10px">
          <Button variant="ghost" onClick={onClose} isDisabled={saving}>
            Cancel
          </Button>
          <Button colorScheme="blue" onClick={submit} isLoading={saving} loadingText="Creating…" isDisabled={!ready}>
            Create ticket
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
