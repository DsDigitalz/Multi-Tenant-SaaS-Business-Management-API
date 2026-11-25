import request from 'supertest';
import { createApp } from '../../src/app';
import { tenantContextStorage, getTenantContext } from '../../src/database/tenant-context';

describe('Phase 1: Multi-Tenancy Resolution & Core Engine', () => {
  const app = createApp();

  describe('Health Check Endpoint', () => {
    it('should return 200 healthy status without requiring tenant headers', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('healthy');
    });
  });

  describe('Tenant Resolution Middleware', () => {
    it('should resolve tenant via X-Tenant-ID header', async () => {
      const testTenantId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
      const res = await request(app)
        .get('/api/v1/tenant/current')
        .set('X-Tenant-ID', testTenantId);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.tenantId).toBe(testTenantId);
    });

    it('should resolve tenant via Host subdomain', async () => {
      const res = await request(app)
        .get('/api/v1/tenant/current')
        .set('Host', 'acme-corp.nexusapi.local');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.tenantId).toBe('acme-corp');
    });

    it('should fallback to DEFAULT_TENANT_ID when no header or subdomain is given', async () => {
      const res = await request(app).get('/api/v1/tenant/current');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.tenantId).toBeDefined();
    });
  });

  describe('AsyncLocalStorage Context Isolation', () => {
    it('should throw an error when getTenantContext() is accessed without store', () => {
      expect(() => getTenantContext()).toThrow(
        /FATAL: Tenant context missing from current execution stack/
      );
    });

    it('should correctly isolate concurrent tenant contexts', async () => {
      const tenant1Promise = new Promise<string | undefined>((resolve) => {
        tenantContextStorage.run({ tenantId: 'tenant-alpha' }, () => {
          setTimeout(() => {
            resolve(tenantContextStorage.getStore()?.tenantId);
          }, 50);
        });
      });

      const tenant2Promise = new Promise<string | undefined>((resolve) => {
        tenantContextStorage.run({ tenantId: 'tenant-beta' }, () => {
          setTimeout(() => {
            resolve(tenantContextStorage.getStore()?.tenantId);
          }, 20);
        });
      });

      const [res1, res2] = await Promise.all([tenant1Promise, tenant2Promise]);
      expect(res1).toBe('tenant-alpha');
      expect(res2).toBe('tenant-beta');
    });
  });
});
