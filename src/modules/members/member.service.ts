import { PrismaClient, MemberRole, UserStatus } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { getTenantContext } from '../../database/tenant-context';
import { CryptoUtil } from '../../utils/crypto';
import { ConflictError, NotFoundError, ForbiddenError, BadRequestError } from '../../errors/app.error';
import { InviteMemberInput, AcceptInviteInput, UpdateMemberInput } from './member.validator';
import { parsePagination } from '../../utils/pagination';

const prisma = new PrismaClient();

export class MemberService {
  /**
   * Lists all members of the current tenant with pagination & search.
   */
  public static async listMembers(query: any) {
    const { tenantId } = getTenantContext();
    const { page, limit, skip } = parsePagination(query);

    const search = typeof query.search === 'string' ? query.search.trim() : undefined;
    const role = typeof query.role === 'string' ? (query.role as MemberRole) : undefined;

    const where: any = {
      tenantId,
      ...(role ? { roleType: role } : {}),
      ...(search
        ? {
            user: {
              OR: [
                { firstName: { contains: search, mode: 'insensitive' } },
                { lastName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } }
              ]
            }
          }
        : {})
    };

    const [members, total] = await Promise.all([
      prisma.tenantMember.findMany({
        where,
        skip,
        take: limit,
        orderBy: { joinedAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              avatarUrl: true,
              status: true
            }
          },
          customRole: {
            select: { id: true, name: true }
          }
        }
      }),
      prisma.tenantMember.count({ where })
    ]);

    return { members, total, page, limit };
  }

  /**
   * Invites a new team member by creating a time-limited invitation token.
   */
  public static async inviteMember(input: InviteMemberInput) {
    const { tenantId } = getTenantContext();

    // Prevent inviting already existing member
    const existingMember = await prisma.tenantMember.findFirst({
      where: {
        tenantId,
        user: { email: input.email.toLowerCase() }
      }
    });
    if (existingMember) {
      throw new ConflictError('A team member with this email already belongs to this organization');
    }

    // Check if an active unexpired invitation exists
    const existingInvite = await prisma.tenantInvitation.findFirst({
      where: {
        tenantId,
        email: input.email.toLowerCase(),
        expiresAt: { gt: new Date() },
        acceptedAt: null
      }
    });
    if (existingInvite) {
      throw new ConflictError('An active invitation for this email is already pending');
    }

    const token = uuidv4();
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours

    const invitation = await prisma.tenantInvitation.create({
      data: {
        tenantId,
        email: input.email.toLowerCase(),
        roleType: input.roleType,
        token,
        expiresAt
      }
    });

    return {
      invitationId: invitation.id,
      email: invitation.email,
      roleType: invitation.roleType,
      expiresAt: invitation.expiresAt,
      invitationLink: `https://nexusapi.local/invite/accept?token=${token}`
    };
  }

  /**
   * Accepts invitation and joins organization.
   */
  public static async acceptInvitation(input: AcceptInviteInput) {
    const invitation = await prisma.tenantInvitation.findUnique({
      where: { token: input.token },
      include: { tenant: true }
    });

    if (!invitation) {
      throw new NotFoundError('Invalid invitation token');
    }

    if (invitation.acceptedAt) {
      throw new BadRequestError('This invitation has already been accepted');
    }

    if (invitation.expiresAt < new Date()) {
      throw new BadRequestError('This invitation has expired');
    }

    // Find or create user
    let user = await prisma.user.findUnique({
      where: { email: invitation.email.toLowerCase() }
    });

    if (!user) {
      const passwordHash = await CryptoUtil.hashPassword(input.password);
      user = await prisma.user.create({
        data: {
          email: invitation.email.toLowerCase(),
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          status: UserStatus.ACTIVE,
          emailVerified: true
        }
      });
    }

    // Add to organization
    const member = await prisma.tenantMember.create({
      data: {
        tenantId: invitation.tenantId,
        userId: user.id,
        roleType: invitation.roleType
      }
    });

    // Mark invitation accepted
    await prisma.tenantInvitation.update({
      where: { id: invitation.id },
      data: { acceptedAt: new Date() }
    });

    return {
      memberId: member.id,
      tenantId: invitation.tenantId,
      organizationName: invitation.tenant.name,
      userId: user.id,
      role: member.roleType
    };
  }

  /**
   * Updates a member's role or title. Protects OWNER from demotion.
   */
  public static async updateMember(memberId: string, input: UpdateMemberInput) {
    const { tenantId, userId: actorUserId } = getTenantContext();

    const member = await prisma.tenantMember.findFirst({
      where: { id: memberId, tenantId }
    });

    if (!member) {
      throw new NotFoundError('Member not found');
    }

    if (member.roleType === MemberRole.OWNER && input.roleType && input.roleType !== MemberRole.OWNER) {
      throw new ForbiddenError('The organization Owner cannot be demoted');
    }

    const updated = await prisma.tenantMember.update({
      where: { id: memberId },
      data: {
        ...(input.roleType ? { roleType: input.roleType } : {}),
        ...(input.customRoleId !== undefined ? { customRoleId: input.customRoleId } : {}),
        ...(input.jobTitle !== undefined ? { jobTitle: input.jobTitle } : {}),
        ...(input.department !== undefined ? { department: input.department } : {})
      }
    });

    return updated;
  }

  /**
   * Removes a member from organization. Prevents removing the OWNER.
   */
  public static async removeMember(memberId: string) {
    const { tenantId } = getTenantContext();

    const member = await prisma.tenantMember.findFirst({
      where: { id: memberId, tenantId }
    });

    if (!member) {
      throw new NotFoundError('Member not found');
    }

    if (member.roleType === MemberRole.OWNER) {
      throw new ForbiddenError('The organization Owner cannot be removed from the organization');
    }

    await prisma.tenantMember.delete({
      where: { id: memberId }
    });

    return { removed: true };
  }
}
