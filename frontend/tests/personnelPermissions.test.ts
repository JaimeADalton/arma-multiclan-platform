import { describe, expect, it } from 'vitest';
import { hasPermission, PERMISSIONS } from '../src/utils/permissions';
import { UserRole, UserStatus, type User } from '../src/types';

const makeUser = (role: UserRole, permissions?: string[]): Pick<User, 'role' | 'permissions'> => ({
  role,
  permissions,
});

describe('personnel permissions', () => {
  it('grants personnel management through effective permissions', () => {
    expect(
      hasPermission(
        makeUser(UserRole.RECRUITER, [PERMISSIONS.USER_PERSONNEL_MANAGE]),
        PERMISSIONS.USER_PERSONNEL_MANAGE
      )
    ).toBe(true);
  });

  it('does not grant personnel management to normal users', () => {
    expect(hasPermission(makeUser(UserRole.USER), PERMISSIONS.USER_PERSONNEL_MANAGE)).toBe(false);
  });

  it('keeps the permission label available for UI panels', () => {
    expect(PERMISSIONS.USER_PERSONNEL_MANAGE).toBe('user.personnel.manage');
    expect(UserStatus.EXTERNAL).toBe('EXTERNAL');
  });
});
