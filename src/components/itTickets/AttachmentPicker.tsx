import { Box, Flex, IconButton, Text } from "@chakra-ui/react";
import {
  faCloudArrowUp,
  faPaperclip,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useDropzone } from "react-dropzone";
import { formatBytes, validateFiles } from "./types";

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  error: string | null;
  onError: (e: string | null) => void;
  disabled?: boolean;
}

// Shared picker for New ticket (N09–N13) and Update (U13–U16).
// Removing a chip only changes local state; nothing is sent until submit.
export default function AttachmentPicker({ files, onChange, error, onError, disabled }: Props) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    multiple: true,
    disabled,
    noKeyboard: false,
    onDrop: (accepted) => {
      const res = validateFiles(files, accepted);
      onError(res.error);
      if (!res.error) onChange(res.accepted);
    },
  });

  return (
    <Box>
      <Flex align="baseline" gap="8px" mb="6px">
        <Text fontWeight="600" fontSize="14px">
          Attachments
        </Text>
        <Text fontSize="12px" color="gray.500">
          Optional
        </Text>
      </Flex>
      <Box
        {...getRootProps()}
        border="1px dashed"
        borderColor={error ? "red.400" : isDragActive ? "blue.400" : "gray.300"}
        bg={isDragActive ? "blue.50" : "gray.50"}
        borderRadius="8px"
        px="16px"
        py="14px"
        textAlign="center"
        cursor={disabled ? "not-allowed" : "pointer"}
        opacity={disabled ? 0.6 : 1}
        role="button"
        aria-label="Choose files or drop them here"
      >
        <input {...getInputProps()} accept=".png,.jpg,.jpeg,.pdf,.txt,.log,.csv" />
        <Flex justify="center" align="center" gap="8px" color="blue.600" fontWeight="600" fontSize="14px">
          <FontAwesomeIcon icon={faCloudArrowUp} />
          Choose files or drop them here
        </Flex>
        <Text fontSize="12px" color="gray.500" mt="4px">
          PNG, JPG, PDF, TXT, LOG or CSV · up to 5 MB each · max 5 files, 12 MB total
        </Text>
      </Box>

      {error && (
        <Text role="alert" color="red.500" fontSize="13px" mt="6px">
          {error}
        </Text>
      )}

      {files.length > 0 && (
        <Flex wrap="wrap" gap="8px" mt="10px">
          {files.map((f, i) => (
            <Flex
              key={`${f.name}-${i}`}
              align="center"
              gap="6px"
              pl="10px"
              pr="2px"
              py="2px"
              border="1px solid"
              borderColor="gray.200"
              borderRadius="full"
              fontSize="13px"
              bg="white"
              maxW="100%"
            >
              <FontAwesomeIcon icon={faPaperclip} style={{ color: "#64748b" }} />
              <Text noOfLines={1} maxW="220px">
                {f.name}
              </Text>
              <Text color="gray.500" whiteSpace="nowrap">
                {formatBytes(f.size)}
              </Text>
              <IconButton
                aria-label={`Remove ${f.name}`}
                icon={<FontAwesomeIcon icon={faXmark} />}
                size="xs"
                variant="ghost"
                borderRadius="full"
                isDisabled={disabled}
                onClick={() => {
                  onError(null);
                  onChange(files.filter((_, j) => j !== i));
                }}
              />
            </Flex>
          ))}
        </Flex>
      )}
    </Box>
  );
}
