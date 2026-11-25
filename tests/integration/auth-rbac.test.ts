import request from 'supertest';
import { createApp } from '../../src/app';
import { TokenService, JwtUserPayload } from '../../src/services/token/token.service';
import { CryptoUtil } from '../../src/utils/crypto';
import { DEFAULT_ROLE_PERMISSIONS, Permissions } from '../../src/constants/permissions';

describe('Phase 2: Authentication & Role-Based Access Control (RBAC)', () => {
  const app = createApp();

  const testTenantId = '11111111-2222-3333-4444-555555555555';
  const testUserId = 'user-owner-123';

  const ownerPayload: JwtUserPayload = {
    userId: testUserId,
    email: 'owner@acmecorp.com',
    tenantId: testTenantId,
    role: 'OWNER',
    permissions: DEFAULT_ROLE_PERMISSIONS.OWNER
  };

  const staffPayload: JwtUserPayload = {
    userId: 'user-staff-456',
    email: 'staff@acmecorp.com',
    tenantId: testTenantId,
    role: 'STAFF',
    permissions: DEFAULT_ROLE_PERMISSIONS.STAFF // Note: does not have billing:read
  };

  const ownerToken = TokenService.generateAccessToken(ownerPayload);
  const staffToken = TokenService.generateAccessToken(staffPayload);

  describe('Password Hashing & Crypto Engine', () => {
    it('should securely hash passwords and verify matches', async () => {
      const password = 'SuperSecureP@ssword2026';
      const hash = await CryptoUtil.hashPassword(password);

      expect(hash).not.toBe(password);
      expect(hash.startsWith('$2')).toBe(true);

      const isValid = await CryptoUtil.comparePassword(password, hash);
      expect(isValid).toBe(true);

      const isInvalid = await CryptoUtil.comparePassword('WrongPassword', hash);
      expect(isInvalid).toBe(false);
    });

    it('should generate deterministic sha256 token hashes', () => {
      const rawToken = 'my_raw_refresh_token_string';
      const hash1 = CryptoUtil.hashToken(rawToken);
      const hash2 = CryptoUtil.hashToken(rawToken);

      expect(hash1).toBe(hash2);
      expect(hash1).toHaveLength(64);
    });
  });

  describe('JWT Access Token Engine', () => {
    it('should encode and decode token payload correctly', () => {
      const token = TokenService.generateAccessToken(ownerPayload);
      const decoded = TokenService.verifyAccessToken(token);

      expect(decoded.userId).toBe(ownerPayload.userId);
      expect(decoded.email).toBe(ownerPayload.email);
      expect(decoded.tenantId).toBe(ownerPayload.tenantId);
      expect(decoded.role).toBe('OWNER');
      expect(decoded.permissions).toEqual(DEFAULT_ROLE_PERMISSIONS.OWNER);
    });

    it('should reject invalid or tampered access tokens with 401', () => {
      expect(() => TokenService.verifyAccessToken('invalid.token.here')).toThrow(
        /Invalid access token/
      );
    });
  });

  describe('Protected Route Authentication (/api/v1/auth/me)', () => {
    it('should reject requests without Authorization header with 401', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('should accept valid Bearer token and return active user & tenant context', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.userId).toBe(ownerPayload.userId);
      expect(res.body.data.tenantId).toBe(testTenantId);
    });

    it('should reject tenant mismatch when X-Tenant-ID conflicts with token tenant', async () => {
      const conflictingTenant = '99999999-9999-9999-9999-999999999999';
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Tenant-ID', conflictingTenant);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('Tenant mismatch');
    });
  });

  describe('Granular Role-Based Access Control (RBAC)', () => {
    it('should allow OWNER to access billing report via unconditional bypass', async () => {
      const res = await request(app)
        .get('/api/v1/protected/billing-report')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('CONFIDENTIAL_BILLING_DATA');
    });

    it('should deny STAFF from accessing billing report when missing billing:read permission', async () => {
      const res = await request(app)
        .get('/api/v1/protected/billing-report')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('Missing required permissions');
      expect(res.body.error.message).toContain(Permissions.BILLING_READ);
    });

    it('should allow custom role possessing billing:read to access billing report', async () => {
      const accountantPayload: JwtUserPayload = {
        userId: 'user-acc-789',
        email: 'accountant@acmecorp.com',
        tenantId: testTenantId,
        role: 'ACCOUNTANT',
        permissions: [Permissions.BILLING_READ, Permissions.CUSTOMERS_READ]
      };
      const accountantToken = TokenService.generateAccessToken(accountantPayload);

      const res = await request(app)
        .get('/api/v1/protected/billing-report')
        .set('Authorization', `Bearer ${accountantToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });
});
