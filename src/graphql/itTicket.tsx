// IT ticket desk (Operations › IT System) – Laravel GraphQL API.
// Source of truth on the backend: graphql/models/ticket.graphql.
// Every call needs the signed-in portal token (@guard); ApolloClient adds it.
import { gql } from "@apollo/client";

const TICKET_ROW = `
  id
  display_key
  title
  attachments_count
  target_fix_date
  category { key name color }
  priority { key name color }
  status { key name color category }
`;

const TICKET_FULL = `
  id
  display_key
  title
  description
  revision
  allowed_actions
  status { key name category }
  priority { key name }
  category { key name }
  reporter_name
  assignee_id
  assignee_name
  estimate_days
  target_fix_date
  resolution
  latest_update
  created { display }
  updated { display }
  closed { display }
  attachments { id name mime_type size comment_id }
  events {
    id
    kind
    actor_name
    note
    occurred { display }
    changes { field old new }
  }
  comments {
    id
    body
    author_name
    author_role
    visibility
    is_deleted
    can_edit
    can_delete
    created { display }
    replies { id body author_name created { display } }
  }
`;

// ---------------------------------------------------------------- queries

// Page 1 · Desk: queue cards, filters, table and paging in one call.
export const IT_TICKETS_QUERY = gql`
  query ItTickets(
    $view: String
    $search: String
    $priority: String
    $status: String
    $sort: TicketSort
    $page: Int
  ) {
    tickets(view: $view, search: $search, priority: $priority, status: $status, sort: $sort, page: $page) {
      view
      total
      per_page
      current_page
      last_page
      counts {
        all
        open
        done
        by_category { key name open }
      }
      data { ${TICKET_ROW} }
    }
  }
`;

// Page 3 · Drawer and ticket page. id accepts IT-0001, uuid or id.
export const IT_TICKET_QUERY = gql`
  query ItTicket($id: String!) {
    ticket(id: $id) { ${TICKET_FULL} }
  }
`;

// Page 2 / Page 4 dropdown options.
export const IT_TICKET_FORM_OPTIONS_QUERY = gql`
  query ItTicketFormOptions {
    ticketFormOptions {
      categories { key name is_default }
      priorities { key name is_default }
      statuses { key name }
      branches { id name }
      can_pick_branch
      my_branch { id name }
    }
  }
`;

// Page 4 · IT owner dropdown.
export const IT_TICKET_ASSIGNEES_QUERY = gql`
  query ItTicketAssignees($ticket: String!) {
    ticketAssignees(ticket: $ticket) { id name }
  }
`;

// Attachment download: private link valid for 5 minutes. Fetch on click.
export const IT_TICKET_FILE_URL_QUERY = gql`
  query ItTicketFileUrl($ticket: String!, $file_id: ID!) {
    ticketFileUrl(ticket: $ticket, file_id: $file_id)
  }
`;

// ---------------------------------------------------------------- mutations

export const CREATE_IT_TICKET_MUTATION = gql`
  mutation CreateItTicket(
    $title: String!
    $category_key: String!
    $priority_key: String!
    $description: String!
    $branch_id: ID
    $files: [Upload!]
    $submission_key: String!
  ) {
    createTicket(
      title: $title
      category_key: $category_key
      priority_key: $priority_key
      description: $description
      branch_id: $branch_id
      files: $files
      submission_key: $submission_key
    ) {
      id
      display_key
      title
      revision
    }
  }
`;

export const UPDATE_IT_TICKET_MUTATION = gql`
  mutation UpdateItTicket(
    $ticket: String!
    $revision: Int!
    $submission_key: String!
    $status_key: String
    $assignee_id: ID
    $category_key: String
    $priority_key: String
    $estimate_days: Float
    $target_fix_date: String
    $note: String
    $files: [Upload!]
  ) {
    updateTicket(
      ticket: $ticket
      revision: $revision
      submission_key: $submission_key
      status_key: $status_key
      assignee_id: $assignee_id
      category_key: $category_key
      priority_key: $priority_key
      estimate_days: $estimate_days
      target_fix_date: $target_fix_date
      note: $note
      files: $files
    ) {
      id
      revision
      status { key name }
      assignee_name
      resolution
    }
  }
`;

// Two documents so the visibility enum is written as a literal
// (its GraphQL type name is not in the handover).
const COMMENT_ARGS = `
  $ticket: String!
  $body: String!
  $parent_id: ID
  $files: [Upload!]
  $submission_key: String!
`;

export const ADD_IT_TICKET_COMMENT_MUTATION = gql`
  mutation AddItTicketComment(${COMMENT_ARGS}) {
    addTicketComment(
      ticket: $ticket
      body: $body
      parent_id: $parent_id
      files: $files
      submission_key: $submission_key
    ) { id }
  }
`;

export const ADD_IT_TICKET_INTERNAL_NOTE_MUTATION = gql`
  mutation AddItTicketInternalNote(${COMMENT_ARGS}) {
    addTicketComment(
      ticket: $ticket
      body: $body
      visibility: INTERNAL
      parent_id: $parent_id
      files: $files
      submission_key: $submission_key
    ) { id }
  }
`;

export const UPDATE_IT_TICKET_COMMENT_MUTATION = gql`
  mutation UpdateItTicketComment($id: ID!, $body: String!) {
    updateTicketComment(id: $id, body: $body) { id }
  }
`;

export const DELETE_IT_TICKET_COMMENT_MUTATION = gql`
  mutation DeleteItTicketComment($id: ID!) {
    deleteTicketComment(id: $id) { id }
  }
`;
