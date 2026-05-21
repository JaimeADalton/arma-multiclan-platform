import { EventStatus } from '@prisma/client';

export const EVENT_REGISTRATION_STATUSES: EventStatus[] = [
  EventStatus.REGISTRATION_OPEN,
  EventStatus.REGISTRATION_CLOSED,
];

export const EVENT_TERMINAL_STATUSES: EventStatus[] = [
  EventStatus.FINISHED,
  EventStatus.ATTENDANCE_CLOSED,
];

export const EVENT_UPCOMING_STATUSES: EventStatus[] = [
  EventStatus.PUBLISHED,
  EventStatus.REGISTRATION_OPEN,
  EventStatus.REGISTRATION_CLOSED,
];

const LEGACY_EVENT_STATUS_MAP: Record<string, EventStatus> = {
  ACTIVE: EventStatus.REGISTRATION_OPEN,
  INACTIVE: EventStatus.PUBLISHED,
  FINISHED: EventStatus.FINISHED,
};

export const normalizeEventStatusInput = (status: string): EventStatus | null => {
  const normalized = status.trim().toUpperCase();
  if (normalized in LEGACY_EVENT_STATUS_MAP) {
    return LEGACY_EVENT_STATUS_MAP[normalized];
  }

  return Object.values(EventStatus).includes(normalized as EventStatus)
    ? (normalized as EventStatus)
    : null;
};

export const normalizeEventStatusQuery = (status?: string | null): EventStatus | undefined => {
  if (!status) {
    return undefined;
  }

  return normalizeEventStatusInput(status) ?? undefined;
};

export const isRegistrationOpen = (status: EventStatus | string) =>
  status === EventStatus.REGISTRATION_OPEN;

export const isEventFinishedLike = (status: EventStatus | string) =>
  status === EventStatus.FINISHED || status === EventStatus.ATTENDANCE_CLOSED;

export const isAttendanceEditable = (status: EventStatus | string) =>
  status === EventStatus.FINISHED;

export const isEventContentEditable = (status: EventStatus | string) =>
  !isEventFinishedLike(status);

export const getEventStatusLabel = (status: EventStatus | string) => {
  switch (status) {
    case EventStatus.DRAFT:
      return 'Borrador';
    case EventStatus.PUBLISHED:
      return 'Publicado';
    case EventStatus.REGISTRATION_OPEN:
      return 'Inscripciones abiertas';
    case EventStatus.REGISTRATION_CLOSED:
      return 'Inscripciones cerradas';
    case EventStatus.FINISHED:
      return 'Finalizado';
    case EventStatus.ATTENDANCE_CLOSED:
      return 'Asistencia cerrada';
    default:
      return String(status);
  }
};

const ALLOWED_TRANSITIONS: Record<EventStatus, EventStatus[]> = {
  [EventStatus.DRAFT]: [
    EventStatus.PUBLISHED,
    EventStatus.REGISTRATION_OPEN,
  ],
  [EventStatus.PUBLISHED]: [
    EventStatus.DRAFT,
    EventStatus.REGISTRATION_OPEN,
  ],
  [EventStatus.REGISTRATION_OPEN]: [
    EventStatus.REGISTRATION_CLOSED,
    EventStatus.FINISHED,
  ],
  [EventStatus.REGISTRATION_CLOSED]: [
    EventStatus.REGISTRATION_OPEN,
    EventStatus.FINISHED,
  ],
  [EventStatus.FINISHED]: [
    EventStatus.ATTENDANCE_CLOSED,
  ],
  [EventStatus.ATTENDANCE_CLOSED]: [],
};

export const canTransitionEventStatus = (from: EventStatus, to: EventStatus) =>
  from === to || ALLOWED_TRANSITIONS[from].includes(to);

export const describeEventStatusTransition = (from: EventStatus, to: EventStatus) =>
  `${getEventStatusLabel(from)} -> ${getEventStatusLabel(to)}`;
