import { Box, Flex, Text } from "@chakra-ui/react";
import {
  faChartLine,
  faCheckDouble,
  faCircle,
  faPause,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  Category,
  CATEGORY_META,
  Status,
  STATUS_META,
  Urgency,
  URGENCY_META,
} from "./types";

const STATUS_ICON: Record<string, any> = {
  new: faCircle,
  in_progress: faChartLine,
  waiting: faPause,
  done: faCheckDouble,
};

// Keys come from the API; fall back to a neutral style for any key the UI doesn't know.
const label = (key: string) => (key ? key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "—");

export const StatusBadge = ({ status }: { status: Status }) => {
  const m = STATUS_META[status] ?? { label: label(status), color: "#475569", bg: "#f1f5f9" };
  return (
    <Flex
      as="span"
      display="inline-flex"
      align="center"
      gap="6px"
      px="8px"
      py="2px"
      borderRadius="full"
      bg={m.bg}
      color={m.color}
      fontSize="12px"
      fontWeight="600"
      whiteSpace="nowrap"
    >
      <FontAwesomeIcon icon={STATUS_ICON[status] ?? faCircle} style={{ fontSize: status === "new" ? 7 : 10 }} />
      {m.label}
    </Flex>
  );
};

export const UrgencyBadge = ({ urgency }: { urgency: Urgency }) => {
  const m = URGENCY_META[urgency] ?? { label: label(urgency), color: "#64748b" };
  return (
    <Flex as="span" display="inline-flex" align="center" gap="6px" fontSize="13px" whiteSpace="nowrap">
      <Box as="span" w="8px" h="8px" borderRadius="full" bg={m.color} flexShrink={0} />
      <Text as="span" color={m.color} fontWeight="600">
        {m.label}
      </Text>
    </Flex>
  );
};

export const CategoryMarker = ({
  category,
  long = false,
}: {
  category: Category;
  long?: boolean;
}) => {
  const m = CATEGORY_META[category] ?? { label: label(category), short: label(category), color: "#64748b" };
  return (
    <Flex as="span" display="inline-flex" align="center" gap="6px" fontSize="13px" whiteSpace="nowrap">
      <Box as="span" w="9px" h="9px" borderRadius="2px" bg={m.color} flexShrink={0} />
      <Text as="span">{long ? m.label : m.short}</Text>
    </Flex>
  );
};
