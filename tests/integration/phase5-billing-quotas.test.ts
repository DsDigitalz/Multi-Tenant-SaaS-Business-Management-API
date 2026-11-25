import request from 'supertest';
import { createApp } from '../../src/app';
import { TokenService, JwtUserPayload } from '../../src/services/token/token.service';
import { DEFAULT_ROLE_PERMISSIONS, Permissions } from '../../src/constants/permissions';

describe('Phase 5: SaaS Subscriptions, Stripe & Plan Quotas', () => {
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

  const tenantAStaff: JwtUserPayload = {
    userId: 'staff-aaa-333',
    email: 'staff@tenant-a.com',
    tenantId: tenantAId,
    role: 'STAFF',
    permissions: DEFAULT_ROLE_PERMISSIONS.STAFF // lacks billing:read and billing:manage
  };

  const tokenOwnerA = TokenService.generateAccessToken(tenantAOwner);
  const tokenStaffA = TokenService.generateAccessToken(tenantAStaff);

  // ─────────────────────────────────────────────────────────────────
  // SECTION 1: Public Endpoints & Plan Listing
  // ─────────────────────────────────────────────────────────────────
  describe('Subscription Plans Listing', () => {
    it('should allow public access to GET /api/v1/billing/plans without auth header', async () => {
      const res = await request(app).get('/api/v1/billing/plans');
      // Pass through tenant & auth middleware (not 401 or 403)
      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 2: RBAC Protection on Billing Endpoints
  // ─────────────────────────────────────────────────────────────────
  describe('RBAC Protection — Billing Operations', () => {
    it('should deny STAFF from reading subscription details (missing billing:read)', async () => {
      const res = await request(app)
        .get('/api/v1/billing/subscription')
        .set('Authorization', `Bearer ${tokenStaffA}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('billing:read');
    });

    it('should allow OWNER to pass RBAC check for subscription details', async () => {
      const res = await request(app)
        .get('/api/v1/billing/subscription')
        .set('Authorization', `Bearer ${tokenOwnerA}`);

      // Passes the RBAC gate (not 403)
      expect(res.status).not.toBe(403);
    });

    it('should deny STAFF from upgrading subscription plan (missing billing:manage)', async () => {
      const res = await request(app)
        .post('/api/v1/billing/upgrade')
        .set('Authorization', `Bearer ${tokenStaffA}`)
        .send({ tier: 'PROFESSIONAL' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('billing:manage');
    });

    it('should deny STAFF from creating customer portal session (missing billing:manage)', async () => {
      const res = await request(app)
        .post('/api/v1/billing/portal')
        .set('Authorization', `Bearer ${tokenStaffA}`)
        .send({});

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('billing:manage');
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 3: Input Validation — Billing Schemas
  // ─────────────────────────────────────────────────────────────────
  describe('Input Validation — Plan Upgrade & Customer Portal', () => {
    it('should reject invalid subscription tier string', async () => {
      const res = await request(app)
        .post('/api/v1/billing/upgrade')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({ tier: 'ULTRA_PLATINUM_INVALID' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('BAD_REQUEST');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'tier' })])
      );
    });

    it('should reject invalid billingCycle option', async () => {
      const res = await request(app)
        .post('/api/v1/billing/upgrade')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({ tier: 'STARTER', billingCycle: 'bi-weekly' });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'billingCycle' })])
      );
    });

    it('should reject invalid URL format for portal returnUrl', async () => {
      const res = await request(app)
        .post('/api/v1/billing/portal')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({ returnUrl: 'not-a-valid-url' });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'returnUrl' })])
      );
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 4: Stripe Webhook Processing
  // ─────────────────────────────────────────────────────────────────
  describe('Stripe Webhook Receiver', () => {
    it('should accept valid webhook payload without requiring authorization header', async () => {
      const res = await request(app)
        .post('/api/v1/billing/webhook')
        .send({
          type: 'checkout.session.completed',
          data: {
            object: {
              client_reference_id: tenantAId,
              customer: 'cus_mock123',
              subscription: 'sub_mock123'
            }
          }
        });

      expect(res.status).toBe(200);
      expect(res.body.received).toBe(true);
      expect(res.body.event).toBe('checkout.session.completed');
    });

    it('should process customer.subscription.updated webhook event', async () => {
      const res = await request(app)
        .post('/api/v1/billing/webhook')
        .send({
          type: 'customer.subscription.updated',
          data: {
            object: {
              id: 'sub_mock123',
              status: 'active'
            }
          }
        });

      expect(res.status).toBe(200);
      expect(res.body.received).toBe(true);
    });

    it('should reject webhook payload with missing event type', async () => {
      const res = await request(app)
        .post('/api/v1/billing/webhook')
        .send({
          data: { object: {} }
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 5: Authentication Guards on Billing Endpoints
  // ─────────────────────────────────────────────────────────────────
  describe('Authentication Guard — Unauthenticated Requests', () => {
    it('should reject unauthenticated GET /api/v1/billing/subscription with 401', async () => {
      const res = await request(app).get('/api/v1/billing/subscription');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('should reject unauthenticated POST /api/v1/billing/upgrade with 401', async () => {
      const res = await request(app)
        .post('/api/v1/billing/upgrade')
        .send({ tier: 'STARTER' });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('should reject unauthenticated POST /api/v1/billing/portal with 401', async () => {
      const res = await request(app).post('/api/v1/billing/portal').send({});
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });
  });
});
