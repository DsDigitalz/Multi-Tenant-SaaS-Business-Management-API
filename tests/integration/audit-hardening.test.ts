import request from 'supertest';
import { createApp } from '../../src/app';
import { TokenService, JwtUserPayload } from '../../src/services/token/token.service';
import { DEFAULT_ROLE_PERMISSIONS } from '../../src/constants/permissions';
import { updateCustomerSchema } from '../../src/modules/customers/customer.validator';
import { updateCatalogItemSchema } from '../../src/modules/catalog/catalog.validator';
import { sanitizeAuditData } from '../../src/middlewares/audit.middleware';
import { prisma } from '../../src/database/prisma.service';
import { TenantViolationError } from '../../src/errors/app.error';

describe('Codebase Audit & Regression Hardening Tests', () => {
  const app = createApp();
  const tenantAId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

  const ownerPayload: JwtUserPayload = {
    userId: 'owner-aaa-111',
    email: 'owner@tenant-a.com',
    tenantId: tenantAId,
    role: 'OWNER',
    permissions: DEFAULT_ROLE_PERMISSIONS.OWNER
  };

  const adminPayload: JwtUserPayload = {
    userId: 'admin-aaa-222',
    email: 'admin@tenant-a.com',
    tenantId: tenantAId,
    role: 'ADMIN',
    permissions: DEFAULT_ROLE_PERMISSIONS.ADMIN
  };

  const tokenOwner = TokenService.generateAccessToken(ownerPayload);
  const tokenAdmin = TokenService.generateAccessToken(adminPayload);

  describe('Root & API Base Discovery Endpoints', () => {
    it('should return 200 API welcome payload at GET /', async () => {
      const res = await request(app).get('/');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.links.docs).toBe('/docs');
      expect(res.body.data.links.health).toBe('/health');
      expect(res.body.data.links.apiBase).toBe('/api/v1');
    });

    it('should return 200 API v1 index payload at GET /api/v1', async () => {
      const res = await request(app).get('/api/v1');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.endpoints.auth).toBe('/api/v1/auth');
      expect(res.body.data.endpoints.orders).toBe('/api/v1/orders');
    });
  });

  describe('Partial PATCH Validator Integrity (No Default Overwrites)', () => {
    it('should NOT inject default customer type on partial PATCH update', () => {
      const parsed = updateCustomerSchema.parse({ name: 'Updated Client Name' });
      expect(parsed).toEqual({ name: 'Updated Client Name' });
      expect(parsed.type).toBeUndefined();
    });

    it('should NOT inject default stockQuantity, type, or isActive on partial catalog PATCH update', () => {
      const parsed = updateCatalogItemSchema.parse({ name: 'Renamed Widget' });
      expect(parsed).toEqual({ name: 'Renamed Widget' });
      expect(parsed.stockQuantity).toBeUndefined();
      expect(parsed.type).toBeUndefined();
      expect(parsed.isActive).toBeUndefined();
    });
  });

  describe('UUID Route Parameter Validation', () => {
    it('should return 400 BAD_REQUEST for malformed UUID on GET /api/v1/customers/:id', async () => {
      const res = await request(app)
        .get('/api/v1/customers/not-a-uuid')
        .set('Authorization', `Bearer ${tokenOwner}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });

    it('should return 400 BAD_REQUEST for malformed UUID on GET /api/v1/catalog/items/:id', async () => {
      const res = await request(app)
        .get('/api/v1/catalog/items/invalid-123')
        .set('Authorization', `Bearer ${tokenOwner}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });

    it('should return 400 BAD_REQUEST for malformed UUID on GET /api/v1/orders/:id', async () => {
      const res = await request(app)
        .get('/api/v1/orders/bad-order-id')
        .set('Authorization', `Bearer ${tokenOwner}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });

    it('should return 400 BAD_REQUEST for malformed UUID on DELETE /api/v1/members/:id', async () => {
      const res = await request(app)
        .delete('/api/v1/members/12345')
        .set('Authorization', `Bearer ${tokenOwner}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });
  });

  describe('Prisma Extension Fail-Safe Tenant Isolation', () => {
    it('should block findFirst on tenant-scoped model when AsyncLocalStorage context is missing', async () => {
      await expect(prisma.customer.findFirst({ where: { id: '11111111-1111-1111-1111-111111111111' } })).rejects.toThrow(
        TenantViolationError
      );
    });

    it('should block findUnique on tenant-scoped model when AsyncLocalStorage context is missing', async () => {
      await expect(prisma.catalogItem.findUnique({ where: { id: '22222222-2222-2222-2222-222222222222' } })).rejects.toThrow(
        TenantViolationError
      );
    });
  });

  describe('Privilege Escalation & Public Route Guards', () => {
    it('should forbid ADMIN from inviting a new OWNER', async () => {
      const res = await request(app)
        .post('/api/v1/members/invite')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ email: 'escalate@tenant-a.com', roleType: 'OWNER' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('should allow public POST /api/v1/members/accept-invite through tenant middleware for validation', async () => {
      const res = await request(app)
        .post('/api/v1/members/accept-invite')
        .send({ token: '' });

      // Should reach Zod validator (400), not fail with missing X-Tenant-ID or 401
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });
  });

  describe('Case-Insensitive Audit Redaction', () => {
    it('should redact mixed-case sensitive credential keys', () => {
      const sanitized = sanitizeAuditData({
        Password: 'secret',
        AccessToken: 'jwt-123',
        clientInfo: { CreditCard: '4111', normalField: 'ok' }
      });

      expect(sanitized.Password).toBe('[REDACTED]');
      expect(sanitized.AccessToken).toBe('[REDACTED]');
      expect(sanitized.clientInfo.CreditCard).toBe('[REDACTED]');
      expect(sanitized.clientInfo.normalField).toBe('ok');
    });
  });
});
