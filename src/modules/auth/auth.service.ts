import { TenantStatus, UserStatus, MemberRole, SubscriptionTier } from '@prisma/client';
import { basePrisma as prisma } from '../../database/prisma.service';
import { CryptoUtil } from '../../utils/crypto';
import { TokenService, JwtUserPayload } from '../../services/token/token.service';
import { DEFAULT_ROLE_PERMISSIONS } from '../../constants/permissions';
import { ConflictError, UnauthorizedError } from '../../errors/app.error';
import { EmailProducer } from '../../queues/producers/email.producer';
import { RegisterInput, LoginInput } from './auth.validator';

export class AuthService {
  /**
   * Registers a new User, provisions their Tenant organization,
   * creates an initial FREE subscription, and assigns them as OWNER.
   */
  public static async register(input: RegisterInput, ipAddress?: string, userAgent?: string) {
    // 1. Check email uniqueness
    const existingUser = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() }
    });
    if (existingUser) {
      throw new ConflictError('A user with this email address already exists');
    }

    // 2. Check organization slug uniqueness
    const existingTenant = await prisma.tenant.findUnique({
      where: { slug: input.organizationSlug.toLowerCase() }
    });
    if (existingTenant) {
      throw new ConflictError('An organization with this slug already exists');
    }

    // 3. Ensure Default Subscription Plan exists (FREE)
    let freePlan = await prisma.subscriptionPlan.findUnique({
      where: { tier: SubscriptionTier.FREE }
    });
    if (!freePlan) {
      freePlan = await prisma.subscriptionPlan.create({
        data: {
          tier: SubscriptionTier.FREE,
          name: 'Free Trial',
          description: 'Essential business tooling for solo entrepreneurs',
          monthlyPriceCents: 0,
          annualPriceCents: 0,
          maxEmployees: 2,
          maxCustomers: 25,
          maxProducts: 10
        }
      });
    }

    // 4. Hash password
    const passwordHash = await CryptoUtil.hashPassword(input.password);

    // 5. Execute atomic registration transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create Tenant
      const tenant = await tx.tenant.create({
        data: {
          name: input.organizationName,
          slug: input.organizationSlug.toLowerCase(),
          status: TenantStatus.ACTIVE
        }
      });

      // Create Tenant Subscription
      await tx.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          planId: freePlan.id,
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        }
      });

      // Create User
      const user = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          status: UserStatus.ACTIVE,
          emailVerified: true
        }
      });

      // Assign as Tenant Member with OWNER role
      const member = await tx.tenantMember.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          roleType: MemberRole.OWNER,
          jobTitle: 'Founder / Owner',
          department: 'Executive'
        }
      });

      return { tenant, user, member };
    });

    // 6. Generate Tokens
    const permissions = DEFAULT_ROLE_PERMISSIONS.OWNER;
    const tokenPayload: JwtUserPayload = {
      userId: result.user.id,
      email: result.user.email,
      tenantId: result.tenant.id,
      role: 'OWNER',
      permissions
    };

    const accessToken = TokenService.generateAccessToken(tokenPayload);
    const { rawToken, tokenHash, familyId, expiresAt } = TokenService.generateRefreshToken();

    // Store Refresh Token in DB
    await prisma.refreshToken.create({
      data: {
        tokenHash,
        familyId,
        userId: result.user.id,
        expiresAt,
        ipAddress,
        userAgent
      }
    });

    // Dispatch non-blocking welcome email
    EmailProducer.dispatchWelcomeEmail(
      result.user.email,
      `${result.user.firstName} ${result.user.lastName}`,
      result.tenant.name
    ).catch((err) => {
      if (process.env.NODE_ENV !== 'test') {
        console.warn('[AuthService] Welcome email dispatch warning:', err.message);
      }
    });

    return {
      user: {
        id: result.user.id,
        email: result.user.email,
        firstName: result.user.firstName,
        lastName: result.user.lastName
      },
      tenant: {
        id: result.tenant.id,
        name: result.tenant.name,
        slug: result.tenant.slug
      },
      role: 'OWNER',
      permissions,
      tokens: {
        accessToken,
        refreshToken: rawToken
      }
    };
  }

  /**
   * Authenticates user, verifies tenant membership, and issues new token pair.
   */
  public static async login(input: LoginInput, ipAddress?: string, userAgent?: string) {
    const user = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
      include: {
        memberships: {
          include: {
            tenant: true,
            customRole: {
              include: {
                permissions: {
                  include: { permission: true }
                }
              }
            }
          }
        }
      }
    });

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isPasswordValid = await CryptoUtil.comparePassword(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError('User account is suspended or inactive');
    }

    if (!user.memberships || user.memberships.length === 0) {
      throw new UnauthorizedError('User does not belong to any tenant organization');
    }

    // Determine target tenant
    let targetMembership = user.memberships[0];
    if (input.tenantSlug) {
      const matched = user.memberships.find(
        (m) => m.tenant.slug.toLowerCase() === input.tenantSlug?.toLowerCase()
      );
      if (!matched) {
        throw new UnauthorizedError(`User does not belong to organization '${input.tenantSlug}'`);
      }
      targetMembership = matched;
    }

    const tenant = targetMembership.tenant;
    if (tenant.status === TenantStatus.SUSPENDED || tenant.status === TenantStatus.CANCELLED) {
      throw new UnauthorizedError('Tenant organization is currently inactive');
    }

    // Calculate Permissions
    let roleName = targetMembership.roleType as string;
    let permissions: string[] = [];

    if (targetMembership.roleType === MemberRole.CUSTOM && targetMembership.customRole) {
      roleName = targetMembership.customRole.name;
      permissions = targetMembership.customRole.permissions.map((rp) => rp.permission.slug);
    } else {
      permissions = DEFAULT_ROLE_PERMISSIONS[roleName] || [];
    }

    const tokenPayload: JwtUserPayload = {
      userId: user.id,
      email: user.email,
      tenantId: tenant.id,
      role: roleName,
      permissions
    };

    const accessToken = TokenService.generateAccessToken(tokenPayload);
    const { rawToken, tokenHash, familyId, expiresAt } = TokenService.generateRefreshToken();

    await prisma.refreshToken.create({
      data: {
        tokenHash,
        familyId,
        userId: user.id,
        expiresAt,
        ipAddress,
        userAgent
      }
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName
      },
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug
      },
      role: roleName,
      permissions,
      tokens: {
        accessToken,
        refreshToken: rawToken
      }
    };
  }

  /**
   * Refreshes access token with Refresh Token Rotation (RTR).
   * Detects reuse and revokes entire token family if stolen.
   */
  public static async refreshToken(
    rawRefreshToken: string,
    ipAddress?: string,
    userAgent?: string
  ) {
    const tokenHash = CryptoUtil.hashToken(rawRefreshToken);

    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { tokenHash }
    });

    if (!tokenRecord) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    // REUSE DETECTION: Token already revoked!
    if (tokenRecord.isRevoked) {
      // Invalidate all tokens belonging to this familyId
      await prisma.refreshToken.updateMany({
        where: { familyId: tokenRecord.familyId },
        data: { isRevoked: true }
      });

      throw new UnauthorizedError(
        'Security Alert: Refresh token reuse detected. All sessions in this session lineage have been revoked.'
      );
    }

    // Expiration check
    if (tokenRecord.expiresAt < new Date()) {
      await prisma.refreshToken.update({
        where: { id: tokenRecord.id },
        data: { isRevoked: true }
      });
      throw new UnauthorizedError('Refresh token has expired');
    }

    // Revoke old token
    await prisma.refreshToken.update({
      where: { id: tokenRecord.id },
      data: { isRevoked: true }
    });

    // Fetch user and primary membership
    const user = await prisma.user.findUnique({
      where: { id: tokenRecord.userId },
      include: {
        memberships: {
          include: {
            tenant: true,
            customRole: {
              include: {
                permissions: { include: { permission: true } }
              }
            }
          }
        }
      }
    });

    if (!user || user.status !== UserStatus.ACTIVE || !user.memberships.length) {
      throw new UnauthorizedError('User account not found or disabled');
    }

    const membership = user.memberships[0];
    const tenant = membership.tenant;

    if (tenant.status === TenantStatus.SUSPENDED || tenant.status === TenantStatus.CANCELLED) {
      throw new UnauthorizedError('Tenant organization is currently inactive');
    }

    let roleName = membership.roleType as string;
    let permissions: string[] = [];

    if (membership.roleType === MemberRole.CUSTOM && membership.customRole) {
      roleName = membership.customRole.name;
      permissions = membership.customRole.permissions.map((rp) => rp.permission.slug);
    } else {
      permissions = DEFAULT_ROLE_PERMISSIONS[roleName] || [];
    }

    // Generate new Access Token
    const accessToken = TokenService.generateAccessToken({
      userId: user.id,
      email: user.email,
      tenantId: tenant.id,
      role: roleName,
      permissions
    });

    // Generate new Refresh Token within the SAME family
    const { rawToken: newRawToken, tokenHash: newTokenHash, expiresAt } =
      TokenService.generateRefreshToken();

    await prisma.refreshToken.create({
      data: {
        tokenHash: newTokenHash,
        familyId: tokenRecord.familyId, // Retain lineage
        userId: user.id,
        expiresAt,
        ipAddress,
        userAgent
      }
    });

    return {
      accessToken,
      refreshToken: newRawToken
    };
  }

  /**
   * Logs out user by revoking the refresh token.
   */
  public static async logout(rawRefreshToken: string) {
    const tokenHash = CryptoUtil.hashToken(rawRefreshToken);
    await prisma.refreshToken.updateMany({
      where: { tokenHash },
      data: { isRevoked: true }
    });
    return { loggedOut: true };
  }
}
