export const Permissions = {
  // Customers
  CUSTOMERS_READ: 'customers:read',
  CUSTOMERS_CREATE: 'customers:create',
  CUSTOMERS_UPDATE: 'customers:update',
  CUSTOMERS_DELETE: 'customers:delete',

  // Catalog (Products & Services)
  CATALOG_READ: 'catalog:read',
  CATALOG_CREATE: 'catalog:create',
  CATALOG_UPDATE: 'catalog:update',
  CATALOG_DELETE: 'catalog:delete',

  // Orders & Transactions
  ORDERS_READ: 'orders:read',
  ORDERS_CREATE: 'orders:create',
  ORDERS_UPDATE: 'orders:update',
  ORDERS_CANCEL: 'orders:cancel',

  // Billing & Subscriptions
  BILLING_READ: 'billing:read',
  BILLING_MANAGE: 'billing:manage',

  // Team Members & Invitations
  MEMBERS_READ: 'members:read',
  MEMBERS_INVITE: 'members:invite',
  MEMBERS_UPDATE: 'members:update',
  MEMBERS_REMOVE: 'members:remove',

  // Audit Logs
  AUDIT_READ: 'audit:read'
} as const;

export type PermissionSlug = (typeof Permissions)[keyof typeof Permissions];

export const DEFAULT_ROLE_PERMISSIONS: Record<string, PermissionSlug[]> = {
  OWNER: Object.values(Permissions),
  ADMIN: [
    Permissions.CUSTOMERS_READ,
    Permissions.CUSTOMERS_CREATE,
    Permissions.CUSTOMERS_UPDATE,
    Permissions.CUSTOMERS_DELETE,
    Permissions.CATALOG_READ,
    Permissions.CATALOG_CREATE,
    Permissions.CATALOG_UPDATE,
    Permissions.CATALOG_DELETE,
    Permissions.ORDERS_READ,
    Permissions.ORDERS_CREATE,
    Permissions.ORDERS_UPDATE,
    Permissions.ORDERS_CANCEL,
    Permissions.BILLING_READ,
    Permissions.BILLING_MANAGE,
    Permissions.MEMBERS_READ,
    Permissions.MEMBERS_INVITE,
    Permissions.MEMBERS_UPDATE,
    Permissions.AUDIT_READ
  ],
  MANAGER: [
    Permissions.CUSTOMERS_READ,
    Permissions.CUSTOMERS_CREATE,
    Permissions.CUSTOMERS_UPDATE,
    Permissions.CATALOG_READ,
    Permissions.CATALOG_CREATE,
    Permissions.CATALOG_UPDATE,
    Permissions.ORDERS_READ,
    Permissions.ORDERS_CREATE,
    Permissions.ORDERS_UPDATE,
    Permissions.MEMBERS_READ
  ],
  STAFF: [
    Permissions.CUSTOMERS_READ,
    Permissions.CUSTOMERS_CREATE,
    Permissions.CATALOG_READ,
    Permissions.ORDERS_READ,
    Permissions.ORDERS_CREATE
  ]
};
