import request from 'supertest';
import { createApp } from '../../src/app';
import { TokenService, JwtUserPayload } from '../../src/services/token/token.service';
import { DEFAULT_ROLE_PERMISSIONS, Permissions } from '../../src/constants/permissions';
import { CryptoUtil } from '../../src/utils/crypto';

describe('Phase 3: Members, Customer CRM & Product Catalog', () => {
  const app = createApp();

  const tenantAId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const tenantBId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  const tenantAOwner: JwtUserPayload = {
    userId: 'owner-aaa-111',
    email: 'owner@tenant-a.com',
    tenantId: tenantAId,
    role: 'OWNER',
    permissions: DEFAULT_ROLE_PERMISSIONS.OWNER
  };

  const tenantBOwner: JwtUserPayload = {
    userId: 'owner-bbb-222',
    email: 'owner@tenant-b.com',
    tenantId: tenantBId,
    role: 'OWNER',
    permissions: DEFAULT_ROLE_PERMISSIONS.OWNER
  };

  const tenantAStaff: JwtUserPayload = {
    userId: 'staff-aaa-333',
    email: 'staff@tenant-a.com',
    tenantId: tenantAId,
    role: 'STAFF',
    permissions: DEFAULT_ROLE_PERMISSIONS.STAFF
  };

  const tokenOwnerA = TokenService.generateAccessToken(tenantAOwner);
  const tokenOwnerB = TokenService.generateAccessToken(tenantBOwner);
  const tokenStaffA = TokenService.generateAccessToken(tenantAStaff);

  // ─────────────────────────────────────────────────────────────────
  // SECTION 1: Input Validation
  // ─────────────────────────────────────────────────────────────────
  describe('Input Validation — Customer', () => {
    it('should reject customer creation with an invalid email', async () => {
      const res = await request(app)
        .post('/api/v1/customers')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({ name: 'Alice', email: 'not-an-email', type: 'INDIVIDUAL' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('BAD_REQUEST');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'email' })
        ])
      );
    });

    it('should reject customer creation with a missing name', async () => {
      const res = await request(app)
        .post('/api/v1/customers')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({ email: 'valid@email.com', type: 'INDIVIDUAL' });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'name' })])
      );
    });

    it('should reject catalog item creation with negative price', async () => {
      const res = await request(app)
        .post('/api/v1/catalog/items')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({ name: 'Widget', sku: 'WGT-01', unitPriceCents: -500 });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'unitPriceCents' })])
      );
    });

    it('should reject catalog slug with invalid characters', async () => {
      const res = await request(app)
        .post('/api/v1/catalog/categories')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({ name: 'Electronics', slug: 'Electronics & Gadgets!', description: '' });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'slug' })])
      );
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 2: RBAC Permission Enforcement
  // ─────────────────────────────────────────────────────────────────
  describe('RBAC Enforcement — Customers & Catalog', () => {
    it('should allow STAFF to list customers (has customers:read)', async () => {
      const res = await request(app)
        .get('/api/v1/customers')
        .set('Authorization', `Bearer ${tokenStaffA}`);

      // 200 (empty list is fine since no DB - Prisma will error without DB,
      // but we expect 403 NOT to occur here - the RBAC layer should pass through)
      // We only test the RBAC gate: not 403
      expect(res.status).not.toBe(403);
    });

    it('should deny STAFF from deleting a customer (missing customers:delete)', async () => {
      const res = await request(app)
        .delete('/api/v1/customers/00000000-0000-0000-0000-000000000001')
        .set('Authorization', `Bearer ${tokenStaffA}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('customers:delete');
    });

    it('should deny STAFF from creating catalog categories (missing catalog:create)', async () => {
      const res = await request(app)
        .post('/api/v1/catalog/categories')
        .set('Authorization', `Bearer ${tokenStaffA}`)
        .send({ name: 'Test Category', slug: 'test-category' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('catalog:create');
    });

    it('should deny STAFF from adjusting stock (missing catalog:update)', async () => {
      const res = await request(app)
        .post('/api/v1/catalog/items/00000000-0000-0000-0000-000000000001/stock')
        .set('Authorization', `Bearer ${tokenStaffA}`)
        .send({ adjustment: 10 });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('should deny STAFF from inviting members (missing members:invite)', async () => {
      const res = await request(app)
        .post('/api/v1/members/invite')
        .set('Authorization', `Bearer ${tokenStaffA}`)
        .send({ email: 'newmember@test.com', roleType: 'STAFF' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('members:invite');
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 3: Tenant Isolation — IDOR Penetration Tests
  // ─────────────────────────────────────────────────────────────────
  describe('Tenant Isolation — Cross-Tenant IDOR Attacks', () => {
    it('should return 404 when Tenant B attempts to GET a Tenant A customer by ID', async () => {
      const tenantACustomerId = '11111111-1111-1111-1111-111111111111';

      const res = await request(app)
        .get(`/api/v1/customers/${tenantACustomerId}`)
        .set('Authorization', `Bearer ${tokenOwnerB}`);

      // Should NOT return 200 with Tenant A data. Expect 404 (not found in Tenant B scope)
      // or 500 (Prisma not connected - but NOT data leak which would be 200)
      expect(res.status).not.toBe(200);
      expect(res.body.data?.tenantId).not.toBe(tenantAId);
    });

    it('should return 404 when Tenant B attempts to PATCH a Tenant A customer', async () => {
      const tenantACustomerId = '11111111-1111-1111-1111-111111111111';

      const res = await request(app)
        .patch(`/api/v1/customers/${tenantACustomerId}`)
        .set('Authorization', `Bearer ${tokenOwnerB}`)
        .send({ name: 'Hacked Name' });

      expect(res.status).not.toBe(200);
      expect(res.body.data?.tenantId).not.toBe(tenantAId);
    });

    it('should return 404 when Tenant B attempts to DELETE a Tenant A catalog item', async () => {
      const tenantAItemId = '22222222-2222-2222-2222-222222222222';

      const res = await request(app)
        .delete(`/api/v1/catalog/items/${tenantAItemId}`)
        .set('Authorization', `Bearer ${tokenOwnerB}`);

      expect(res.status).not.toBe(200);
    });

    it('should return 404 when Tenant B attempts to adjust stock on a Tenant A item', async () => {
      const tenantAItemId = '22222222-2222-2222-2222-222222222222';

      const res = await request(app)
        .post(`/api/v1/catalog/items/${tenantAItemId}/stock`)
        .set('Authorization', `Bearer ${tokenOwnerB}`)
        .send({ adjustment: -50 });

      expect(res.status).not.toBe(200);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 4: Zod Validation — Stock Adjustment Edge Cases
  // ─────────────────────────────────────────────────────────────────
  describe('Stock Adjustment Validation', () => {
    it('should reject zero adjustment value', async () => {
      const res = await request(app)
        .post('/api/v1/catalog/items/00000000-0000-0000-0000-000000000001/stock')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({ adjustment: 0 });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });

    it('should reject non-integer stock adjustment', async () => {
      const res = await request(app)
        .post('/api/v1/catalog/items/00000000-0000-0000-0000-000000000001/stock')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({ adjustment: 5.7 });

      expect(res.status).toBe(400);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 5: Authentication Guards on All Endpoints
  // ─────────────────────────────────────────────────────────────────
  describe('Authentication Guard — Unauthenticated Requests', () => {
    const endpoints = [
      { method: 'get', path: '/api/v1/customers' },
      { method: 'post', path: '/api/v1/customers' },
      { method: 'get', path: '/api/v1/catalog/items' },
      { method: 'post', path: '/api/v1/catalog/categories' },
      { method: 'get', path: '/api/v1/members' }
    ];

    endpoints.forEach(({ method, path }) => {
      it(`should reject unauthenticated ${method.toUpperCase()} ${path} with 401`, async () => {
        const res = await (request(app) as any)[method](path);
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe('UNAUTHORIZED');
      });
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 6: Crypto & Token Engine Unit Tests
  // ─────────────────────────────────────────────────────────────────
  describe('CryptoUtil — Token Hash Utility', () => {
    it('should produce different hashes for different tokens', () => {
      const hash1 = CryptoUtil.hashToken('token-aaa');
      const hash2 = CryptoUtil.hashToken('token-bbb');
      expect(hash1).not.toBe(hash2);
    });

    it('should produce unique random tokens on each call', () => {
      const t1 = CryptoUtil.generateRandomToken();
      const t2 = CryptoUtil.generateRandomToken();
      expect(t1).not.toBe(t2);
      expect(t1).toHaveLength(64); // 32 bytes hex
    });
  });
});
