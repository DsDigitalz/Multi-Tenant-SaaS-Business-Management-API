import { z } from 'zod';
import { MemberRole } from '@prisma/client';

export const inviteMemberSchema = z.object({
  email: z.string().email('Valid email is required'),
  roleType: z.nativeEnum(MemberRole).default(MemberRole.STAFF),
  customRoleId: z.string().uuid().optional(),
  jobTitle: z.string().max(100).optional(),
  department: z.string().max(100).optional()
});

export const acceptInviteSchema = z.object({
  token: z.string().min(1, 'Invitation token is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required')
});

export const updateMemberSchema = z.object({
  roleType: z.nativeEnum(MemberRole).optional(),
  customRoleId: z.string().uuid().nullable().optional(),
  jobTitle: z.string().max(100).optional(),
  department: z.string().max(100).optional()
});

export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
