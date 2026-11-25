import request from 'supertest';
import { createApp } from '../../src/app';
import { TokenService, JwtUserPayload } from '../../src/services/token/token.service';
import { DEFAULT_ROLE_PERMISSIONS, Permissions } from '../../src/constants/permissions';
import { isValidTransition } from '../../src/modules/orders/order-state-machine';

describe('Phase 4: Orders & Financial Transactions Engine', () => {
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
    permissions: DEFAULT_ROLE_PERMISSIONS.STAFF // has orders:read and orders:create, lacks orders:update and orders:cancel
  };

  const tokenOwnerA = TokenService.generateAccessToken(tenantAOwner);
  const tokenOwnerB = TokenService.generateAccessToken(tenantBOwner);
  const tokenStaffA = TokenService.generateAccessToken(tenantAStaff);

  // ─────────────────────────────────────────────────────────────────
  // SECTION 1: Order State Machine Unit Tests
  // ─────────────────────────────────────────────────────────────────
  describe('Order State Machine — State Transitions', () => {
    it('should allow valid transitions according to state machine definition', () => {
      expect(isValidTransition('DRAFT', 'PENDING_PAYMENT')).toBe(true);
      expect(isValidTransition('DRAFT', 'CANCELLED')).toBe(true);
      expect(isValidTransition('PENDING_PAYMENT', 'PAID')).toBe(true);
      expect(isValidTransition('PENDING_PAYMENT', 'CANCELLED')).toBe(true);
      expect(isValidTransition('PAID', 'PROCESSING')).toBe(true);
      expect(isValidTransition('PAID', 'REFUNDED')).toBe(true);
      expect(isValidTransition('PROCESSING', 'COMPLETED')).toBe(true);
      expect(isValidTransition('COMPLETED', 'REFUNDED')).toBe(true);
    });

    it('should reject invalid and illegal state transitions', () => {
      expect(isValidTransition('DRAFT', 'COMPLETED')).toBe(false);
      expect(isValidTransition('DRAFT', 'PAID')).toBe(false);
      expect(isValidTransition('CANCELLED', 'PAID')).toBe(false);
      expect(isValidTransition('CANCELLED', 'DRAFT')).toBe(false);
      expect(isValidTransition('COMPLETED', 'DRAFT')).toBe(false);
      expect(isValidTransition('REFUNDED', 'PAID')).toBe(false);
      expect(isValidTransition('UNKNOWN_STATE', 'PAID')).toBe(false);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 2: Input Validation — Orders & Transactions
  // ─────────────────────────────────────────────────────────────────
  describe('Input Validation — Orders & Transactions', () => {
    it('should reject order creation with empty line items list', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({
          customerId: '00000000-0000-0000-0000-000000000001',
          items: []
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('BAD_REQUEST');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'items' })])
      );
    });

    it('should reject order creation with invalid customer UUID', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({
          customerId: 'not-a-valid-uuid',
          items: [{ itemName: 'Test Item', unitPriceCents: 1000, quantity: 1 }]
        });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'customerId' })])
      );
    });

    it('should reject order line item with negative price or zero quantity', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({
          customerId: '00000000-0000-0000-0000-000000000001',
          items: [{ itemName: 'Bad Item', unitPriceCents: -100, quantity: 0 }]
        });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'items.0.unitPriceCents' }),
          expect.objectContaining({ path: 'items.0.quantity' })
        ])
      );
    });

    it('should reject transaction with zero or negative amount', async () => {
      const res = await request(app)
        .post('/api/v1/orders/transactions')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({
          orderId: '00000000-0000-0000-0000-000000000001',
          amountCents: 0,
          currency: 'USD'
        });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'amountCents' })])
      );
    });

    it('should reject transaction with invalid currency format', async () => {
      const res = await request(app)
        .post('/api/v1/orders/transactions')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({
          orderId: '00000000-0000-0000-0000-000000000001',
          amountCents: 5000,
          currency: 'US_DOLLAR' // Must be 3 chars
        });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'currency' })])
      );
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 3: RBAC Permission Enforcement — Orders & Transactions
  // ─────────────────────────────────────────────────────────────────
  describe('RBAC Enforcement — Orders & Transactions', () => {
    it('should allow STAFF to attempt order creation (has orders:create)', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${tokenStaffA}`)
        .send({
          customerId: '00000000-0000-0000-0000-000000000001',
          items: [{ itemName: 'Book', unitPriceCents: 2000, quantity: 1 }]
        });

      // Passes the RBAC gate (so not 403)
      expect(res.status).not.toBe(403);
    });

    it('should deny STAFF from updating order status (missing orders:update)', async () => {
      const res = await request(app)
        .patch('/api/v1/orders/00000000-0000-0000-0000-000000000001/status')
        .set('Authorization', `Bearer ${tokenStaffA}`)
        .send({ status: 'PAID' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('orders:update');
    });

    it('should deny STAFF from cancelling an order (missing orders:cancel)', async () => {
      const res = await request(app)
        .post('/api/v1/orders/00000000-0000-0000-0000-000000000001/cancel')
        .set('Authorization', `Bearer ${tokenStaffA}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('orders:cancel');
    });

    it('should deny STAFF from creating payment transactions (missing orders:update)', async () => {
      const res = await request(app)
        .post('/api/v1/orders/transactions')
        .set('Authorization', `Bearer ${tokenStaffA}`)
        .send({
          orderId: '00000000-0000-0000-0000-000000000001',
          amountCents: 5000
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('orders:update');
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 4: Tenant Isolation — Cross-Tenant IDOR Attacks
  // ─────────────────────────────────────────────────────────────────
  describe('Tenant Isolation — Cross-Tenant Order Attacks', () => {
    it('should prevent Tenant B from reading Tenant A order', async () => {
      const tenantAOrderId = '11111111-1111-1111-1111-111111111111';

      const res = await request(app)
        .get(`/api/v1/orders/${tenantAOrderId}`)
        .set('Authorization', `Bearer ${tokenOwnerB}`);

      expect(res.status).not.toBe(200);
      expect(res.body.data?.tenantId).not.toBe(tenantAId);
    });

    it('should prevent Tenant B from updating Tenant A order status', async () => {
      const tenantAOrderId = '11111111-1111-1111-1111-111111111111';

      const res = await request(app)
        .patch(`/api/v1/orders/${tenantAOrderId}/status`)
        .set('Authorization', `Bearer ${tokenOwnerB}`)
        .send({ status: 'CANCELLED' });

      expect(res.status).not.toBe(200);
    });

    it('should prevent Tenant B from reading Tenant A transaction', async () => {
      const tenantATxnId = '22222222-2222-2222-2222-222222222222';

      const res = await request(app)
        .get(`/api/v1/orders/transactions/${tenantATxnId}`)
        .set('Authorization', `Bearer ${tokenOwnerB}`);

      expect(res.status).not.toBe(200);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 5: Authentication Guard — Unauthenticated Requests
  // ─────────────────────────────────────────────────────────────────
  describe('Authentication Guard — Unauthenticated Requests', () => {
    const endpoints = [
      { method: 'get', path: '/api/v1/orders' },
      { method: 'post', path: '/api/v1/orders' },
      { method: 'get', path: '/api/v1/orders/transactions' },
      { method: 'post', path: '/api/v1/orders/transactions' }
    ];

    endpoints.forEach(({ method, path }) => {
      it(`should reject unauthenticated ${method.toUpperCase()} ${path} with 401`, async () => {
        const res = await (request(app) as any)[method](path);
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe('UNAUTHORIZED');
      });
    });
  });
});
