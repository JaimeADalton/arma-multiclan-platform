import { describe, expect, it } from 'vitest';
import { EventStatus } from '../src/types';
import {
  getEventStatusLabel,
  getNextPrimaryEventStatus,
  isAttendanceEditable,
  isEventFinishedLike,
  isRegistrationOpen,
} from '../src/utils/eventStatus';

describe('event lifecycle helpers', () => {
  it('limits slot operations to registration open', () => {
    expect(isRegistrationOpen(EventStatus.REGISTRATION_OPEN)).toBe(true);
    expect(isRegistrationOpen(EventStatus.PUBLISHED)).toBe(false);
    expect(isRegistrationOpen(EventStatus.REGISTRATION_CLOSED)).toBe(false);
  });

  it('keeps attendance editable only while finished, not after closure', () => {
    expect(isEventFinishedLike(EventStatus.FINISHED)).toBe(true);
    expect(isEventFinishedLike(EventStatus.ATTENDANCE_CLOSED)).toBe(true);
    expect(isAttendanceEditable(EventStatus.FINISHED)).toBe(true);
    expect(isAttendanceEditable(EventStatus.ATTENDANCE_CLOSED)).toBe(false);
  });

  it('exposes the primary transition sequence', () => {
    expect(getNextPrimaryEventStatus(EventStatus.DRAFT)).toBe(EventStatus.PUBLISHED);
    expect(getNextPrimaryEventStatus(EventStatus.PUBLISHED)).toBe(EventStatus.REGISTRATION_OPEN);
    expect(getNextPrimaryEventStatus(EventStatus.REGISTRATION_OPEN)).toBe(EventStatus.REGISTRATION_CLOSED);
    expect(getNextPrimaryEventStatus(EventStatus.REGISTRATION_CLOSED)).toBe(EventStatus.FINISHED);
    expect(getNextPrimaryEventStatus(EventStatus.FINISHED)).toBe(EventStatus.ATTENDANCE_CLOSED);
    expect(getNextPrimaryEventStatus(EventStatus.ATTENDANCE_CLOSED)).toBeNull();
  });

  it('has operator-facing labels for every state', () => {
    Object.values(EventStatus).forEach((status) => {
      expect(getEventStatusLabel(status)).not.toBe(status);
    });
  });
});
