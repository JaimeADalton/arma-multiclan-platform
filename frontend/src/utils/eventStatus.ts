import { EventStatus } from '../types';

export const EVENT_UPCOMING_STATUSES = [
  EventStatus.PUBLISHED,
  EventStatus.REGISTRATION_OPEN,
  EventStatus.REGISTRATION_CLOSED,
];

export const isRegistrationOpen = (status: EventStatus | string) =>
  status === EventStatus.REGISTRATION_OPEN;

export const isEventFinishedLike = (status: EventStatus | string) =>
  status === EventStatus.FINISHED || status === EventStatus.ATTENDANCE_CLOSED;

export const isAttendanceEditable = (status: EventStatus | string) =>
  status === EventStatus.FINISHED;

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

export const getNextPrimaryEventStatus = (status: EventStatus | string) => {
  switch (status) {
    case EventStatus.DRAFT:
      return EventStatus.PUBLISHED;
    case EventStatus.PUBLISHED:
      return EventStatus.REGISTRATION_OPEN;
    case EventStatus.REGISTRATION_OPEN:
      return EventStatus.REGISTRATION_CLOSED;
    case EventStatus.REGISTRATION_CLOSED:
      return EventStatus.FINISHED;
    case EventStatus.FINISHED:
      return EventStatus.ATTENDANCE_CLOSED;
    default:
      return null;
  }
};
