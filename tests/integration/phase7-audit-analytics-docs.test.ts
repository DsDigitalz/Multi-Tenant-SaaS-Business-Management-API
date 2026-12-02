import request from 'supertest';
import { createApp } from '../../src/app';
import { TokenService, JwtUserPayload } from '../../src/services/token/token.service';
import { DEFAULT_ROLE_PERMISSIONS, Permissions } from '../../src/constants/permissions';
import { sanitizeAuditData } from '../../src/middlewares/audit.middleware';

describe('Phase 7: Audit Logging, Analytics & OpenAPI Documentation', () => {
  const app = createApp();

  const tenantAId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

  const tenantAOwner: JwtUserPayload = {
    userId: 'owner-aaa-111',
    email: 'owner@tenant-a.com',
    tenantId: tenantAId,
    role: 'OWNER',
    permissions: DEFAULT_ROLE_PERMISSIONS.OWNER
  };

  const tenantAStaff: JwtUserPayload = {
    userId: 'staff-aaa-333',
    email: 'staff@tenant-a.com',
    tenantId: tenantAId,
    role: 'STAFF',
    permissions: DEFAULT_ROLE_PERMISSIONS.STAFF // has orders:read (for analytics), lacks audit:read
  };

  const tokenOwnerA = TokenService.generateAccessToken(tenantAOwner);
  const tokenStaffA = TokenService.generateAccessToken(tenantAStaff);

  // ─────────────────────────────────────────────────────────────────
  // SECTION 1: Swagger UI & OpenAPI Specification
  // ─────────────────────────────────────────────────────────────────
  describe('OpenAPI 3.0 & Swagger UI Endpoints', () => {
    it('should serve Swagger UI documentation at /docs/ with 200', async () => {
      const res = await request(app).get('/docs/');
      expect(res.status).toBe(200);
      expect(res.text).toContain('swagger-ui');
    });

    it('should serve complete OpenAPI JSON document at /docs.json', async () => {
      const res = await request(app).get('/docs.json');
      expect(res.status).toBe(200);
      expect(res.body.openapi).toBe('3.0.0');
      expect(res.body.info.title).toContain('Nexus');
      expect(res.body.paths).toHaveProperty('/auth/register');
      expect(res.body.paths).toHaveProperty('/members/invite');
      expect(res.body.paths['/members/invite'].post.requestBody.required).toBe(true);
      expect(res.body.paths['/members/invite'].post.requestBody.content['application/json'].schema.required).toEqual(['email']);
      expect(res.body.paths).toHaveProperty('/members/accept-invite');
      expect(res.body.paths['/members/accept-invite'].post.requestBody.required).toBe(true);
      expect(res.body.paths['/members/accept-invite'].post.requestBody.content['application/json'].schema.required).toEqual([
        'token',
        'password',
        'firstName',
        'lastName'
      ]);
      expect(res.body.paths).toHaveProperty('/members/{id}');
      expect(res.body.paths['/members/{id}'].patch.requestBody.required).toBe(true);
      expect(res.body.paths).toHaveProperty('/customers');
      expect(res.body.paths).toHaveProperty('/customers/{id}');
      expect(res.body.paths['/customers/{id}'].patch.requestBody.required).toBe(true);
      expect(res.body.paths).toHaveProperty('/catalog/categories');
      expect(res.body.paths['/catalog/categories'].post.requestBody.required).toBe(true);
      expect(res.body.paths['/catalog/categories'].post.requestBody.content['application/json'].schema.required).toEqual([
        'name',
        'slug'
      ]);
      expect(res.body.paths).toHaveProperty('/catalog/items');
      expect(res.body.paths['/catalog/items'].post.requestBody.required).toBe(true);
      expect(res.body.paths['/catalog/items'].post.requestBody.content['application/json'].schema.required).toEqual([
        'name',
        'sku',
        'unitPriceCents'
      ]);
      expect(res.body.paths).toHaveProperty('/catalog/items/{id}');
      expect(res.body.paths['/catalog/items/{id}'].patch.requestBody.required).toBe(true);
      expect(res.body.paths).toHaveProperty('/catalog/items/{id}/stock');
      expect(res.body.paths['/catalog/items/{id}/stock'].post.requestBody.required).toBe(true);
      expect(res.body.paths).toHaveProperty('/orders');
      expect(res.body.paths['/orders'].post.requestBody.required).toBe(true);
      expect(res.body.paths['/orders'].post.requestBody.content['application/json'].schema.required).toEqual([
        'customerId',
        'items'
      ]);
      expect(res.body.paths).toHaveProperty('/orders/{id}');
      expect(res.body.paths).toHaveProperty('/orders/{id}/status');
      expect(res.body.paths['/orders/{id}/status'].patch.requestBody.required).toBe(true);
      expect(res.body.paths).toHaveProperty('/orders/{id}/cancel');
      expect(res.body.paths).toHaveProperty('/orders/transactions');
      expect(res.body.paths['/orders/transactions'].post.requestBody.required).toBe(true);
      expect(res.body.paths['/orders/transactions'].post.requestBody.content['application/json'].schema.required).toEqual([
        'orderId',
        'amountCents'
      ]);
      expect(res.body.paths).toHaveProperty('/orders/transactions/{id}');
      expect(res.body.paths).toHaveProperty('/orders/transactions/{id}/status');
      expect(res.body.paths['/orders/transactions/{id}/status'].patch.requestBody.required).toBe(true);
      expect(res.body.paths).toHaveProperty('/billing/subscription');
      expect(res.body.paths).toHaveProperty('/billing/upgrade');
      expect(res.body.paths['/billing/upgrade'].post.requestBody.required).toBe(true);
      expect(res.body.paths['/billing/upgrade'].post.requestBody.content['application/json'].schema.required).toEqual([
        'tier'
      ]);
      expect(res.body.paths).toHaveProperty('/billing/portal');
      expect(res.body.paths['/billing/portal'].post.requestBody.content['application/json'].schema.properties).toHaveProperty(
        'returnUrl'
      );
      expect(res.body.paths).toHaveProperty('/billing/webhook');
      expect(res.body.paths['/billing/webhook'].post.requestBody.required).toBe(true);
      expect(res.body.paths).toHaveProperty('/audit');
      expect(res.body.paths).toHaveProperty('/analytics/overview');
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 2: Audit Logs RBAC Enforcement
  // ─────────────────────────────────────────────────────────────────
  describe('Audit Logs — RBAC Enforcement', () => {
    it('should deny STAFF from reading audit logs (missing audit:read)', async () => {
      const res = await request(app)
        .get('/api/v1/audit')
        .set('Authorization', `Bearer ${tokenStaffA}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('audit:read');
    });

    it('should allow OWNER to pass RBAC check for audit logs', async () => {
      const res = await request(app)
        .get('/api/v1/audit')
        .set('Authorization', `Bearer ${tokenOwnerA}`);

      // Passes RBAC check (not 403 or 401)
      expect(res.status).not.toBe(403);
      expect(res.status).not.toBe(401);
    });

    it('should reject unauthenticated request to /api/v1/audit with 401', async () => {
      const res = await request(app).get('/api/v1/audit');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 3: Tenant Analytics RBAC Enforcement
  // ─────────────────────────────────────────────────────────────────
  describe('Tenant Analytics Overview — RBAC Enforcement', () => {
    it('should allow STAFF with orders:read to access analytics overview', async () => {
      const res = await request(app)
        .get('/api/v1/analytics/overview')
        .set('Authorization', `Bearer ${tokenStaffA}`);

      // Passes RBAC check (not 403 or 401)
      expect(res.status).not.toBe(403);
      expect(res.status).not.toBe(401);
    });

    it('should reject unauthenticated request to /api/v1/analytics/overview with 401', async () => {
      const res = await request(app).get('/api/v1/analytics/overview');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 4: Audit Data Sanitizer Unit Tests
  // ─────────────────────────────────────────────────────────────────
  describe('Audit Data Sanitization Engine', () => {
    it('should redact sensitive credentials while preserving legitimate fields', () => {
      const sensitiveInput = {
        name: 'Jane Doe',
        email: 'jane@example.com',
        password: 'PlainTextPassword123!',
        token: 'eyJhbGciOi...',
        refreshToken: 'uuid.refresh...',
        secret: 'stripe_sk_live_123',
        address: {
          city: 'New York',
          creditCard: '4111222233334444'
        }
      };

      const sanitized = sanitizeAuditData(sensitiveInput);

      expect(sanitized.name).toBe('Jane Doe');
      expect(sanitized.email).toBe('jane@example.com');
      expect(sanitized.password).toBe('[REDACTED]');
      expect(sanitized.token).toBe('[REDACTED]');
      expect(sanitized.refreshToken).toBe('[REDACTED]');
      expect(sanitized.secret).toBe('[REDACTED]');
      expect(sanitized.address.city).toBe('New York');
      expect(sanitized.address.creditCard).toBe('[REDACTED]');
    });

    it('should handle arrays of objects recursively', () => {
      const list = [
        { id: 1, apiKey: 'key_123' },
        { id: 2, apiKey: 'key_456' }
      ];

      const sanitized = sanitizeAuditData(list);
      expect(sanitized[0].id).toBe(1);
      expect(sanitized[0].apiKey).toBe('[REDACTED]');
      expect(sanitized[1].id).toBe(2);
      expect(sanitized[1].apiKey).toBe('[REDACTED]');
    });
  });
});
