export const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'Nexus — Multi-Tenant SaaS Business Management Platform API',
    version: '1.0.0',
    description:
      'Production-grade RESTful API for multi-tenant business management: Auth, RBAC, Customer CRM, Product & Service Catalog, Orders, Invoicing, SaaS Subscriptions, Audit Logs, and Analytics.',
    contact: {
      name: 'Nexus Engineering Team',
      email: 'support@nexusapi.com'
    }
  },
  servers: [
    {
      url: '/api/v1',
      description: 'API v1'
    }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Enter your JWT access token'
      }
    },
    parameters: {
      TenantHeader: {
        name: 'X-Tenant-ID',
        in: 'header',
        required: false,
        schema: {
          type: 'string',
          format: 'uuid'
        },
        description: 'Target tenant organization UUID (optional if subdomain is resolved)'
      },
      IdParam: {
        name: 'id',
        in: 'path',
        required: true,
        schema: {
          type: 'string',
          format: 'uuid'
        },
        description: 'Resource UUID identifier'
      }
    },
    schemas: {
      StandardResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Operation completed successfully' },
          data: { type: 'object' }
        }
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'BAD_REQUEST' },
              message: { type: 'string', example: 'Validation failed' },
              details: { type: 'array', items: { type: 'object' } },
              timestamp: { type: 'string', format: 'date-time' },
              path: { type: 'string', example: '/api/v1/customers' }
            }
          }
        }
      }
    }
  },
  security: [
    {
      bearerAuth: []
    }
  ],
  tags: [
    { name: 'Authentication', description: 'User registration, login, and refresh token rotation' },
    { name: 'Members', description: 'Team member invitations, roles, and directory' },
    { name: 'Customers', description: 'Multi-tenant CRM for individual & enterprise clients' },
    { name: 'Catalog', description: 'Products, services, categories & inventory levels' },
    { name: 'Orders & Transactions', description: 'Order lifecycle state machine and payments' },
    { name: 'Billing & Subscriptions', description: 'Subscription plans, customer portal & Stripe webhooks' },
    { name: 'Audit Logs', description: 'Immutable activity tracking and compliance logs' },
    { name: 'Analytics', description: 'Tenant executive KPI aggregations and dashboard' }
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Public health check',
        security: [],
        servers: [{ url: '/' }],
        responses: {
          200: { description: 'API is healthy and operational' }
        }
      }
    },
    '/auth/register': {
      post: {
        tags: ['Authentication'],
        summary: 'Register new user and provision organization',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'firstName', 'lastName', 'organizationName', 'organizationSlug'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8 },
                  firstName: { type: 'string' },
                  lastName: { type: 'string' },
                  organizationName: { type: 'string' },
                  organizationSlug: { type: 'string' }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Organization and account created' },
          400: { description: 'Validation error' },
          409: { description: 'Email or slug conflict' }
        }
      }
    },
    '/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Authenticate and receive JWT pair',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string' },
                  tenantSlug: { type: 'string' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Login successful' },
          401: { description: 'Invalid credentials' }
        }
      }
    },
    '/auth/refresh': {
      post: {
        tags: ['Authentication'],
        summary: 'Rotate refresh token and issue new token pair',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: {
                  refreshToken: { type: 'string' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Token rotated' },
          401: { description: 'Invalid, expired, or reused refresh token' }
        }
      }
    },
    '/auth/logout': {
      post: {
        tags: ['Authentication'],
        summary: 'Revoke refresh token and log out',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: {
                  refreshToken: { type: 'string' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Logged out successfully' }
        }
      }
    },
    '/auth/me': {
      get: {
        tags: ['Authentication'],
        summary: 'Get current authenticated user and tenant context',
        responses: {
          200: { description: 'Active user context' },
          401: { description: 'Unauthorized' }
        }
      }
    },
    '/members': {
      get: {
        tags: ['Members'],
        summary: 'List organization team members',
        responses: {
          200: { description: 'Paginated member directory' },
          403: { description: 'Forbidden - requires members:read' }
        }
      }
    },
    '/members/invite': {
      post: {
        tags: ['Members'],
        summary: 'Invite a new team member (quota enforced)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'teammate@example.com' },
                  roleType: {
                    type: 'string',
                    enum: ['OWNER', 'ADMIN', 'MANAGER', 'STAFF', 'CUSTOM'],
                    default: 'STAFF'
                  },
                  // customRoleId: { type: 'string', format: 'uuid' },
                  jobTitle: { type: 'string', maxLength: 100, example: 'Account Manager' },
                  department: { type: 'string', maxLength: 100, example: 'Sales' }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Invitation created and queued' },
          400: { description: 'Validation error' },
          402: { description: 'Plan employee quota exceeded' },
          403: { description: 'Forbidden - requires members:invite or Owner role' },
          409: { description: 'Member or pending invitation already exists' }
        }
      }
    },
    '/members/accept-invite': {
      post: {
        tags: ['Members'],
        summary: 'Accept invitation token and join organization',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['token', 'password', 'firstName', 'lastName'],
                properties: {
                  token: { type: 'string', format: 'uuid' },
                  password: { type: 'string', minLength: 8, example: 'StrongPass123!' },
                  firstName: { type: 'string', example: 'Alex' },
                  lastName: { type: 'string', example: 'Rivera' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Membership activated' },
          400: { description: 'Invalid, expired, or already accepted invitation' },
          404: { description: 'Invitation token not found' },
          409: { description: 'User is already a member of this organization' }
        }
      }
    },
    '/members/{id}': {
      patch: {
        tags: ['Members'],
        summary: 'Update team member role or profile details',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  roleType: {
                    type: 'string',
                    enum: ['OWNER', 'ADMIN', 'MANAGER', 'STAFF', 'CUSTOM']
                  },
                  customRoleId: { type: 'string', format: 'uuid', nullable: true },
                  jobTitle: { type: 'string', maxLength: 100, example: 'Senior Engineer' },
                  department: { type: 'string', maxLength: 100, example: 'Engineering' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Member updated successfully' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden - requires members:update or Owner protection triggered' },
          404: { description: 'Member or custom role not found' }
        }
      },
      delete: {
        tags: ['Members'],
        summary: 'Remove a member from the organization (OWNER protected)',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        responses: {
          200: { description: 'Member removed successfully' },
          400: { description: 'Invalid member UUID' },
          403: { description: 'Forbidden - requires members:remove or cannot remove Owner' },
          404: { description: 'Member not found' }
        }
      }
    },
    '/customers': {
      get: {
        tags: ['Customers'],
        summary: 'List customers with pagination and search',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'search', in: 'query', schema: { type: 'string' } }
        ],
        responses: {
          200: { description: 'Customer list' },
          403: { description: 'Forbidden - missing customers:read' }
        }
      },
      post: {
        tags: ['Customers'],
        summary: 'Create customer (quota enforced)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email'],
                properties: {
                  name: { type: 'string' },
                  email: { type: 'string', format: 'email' },
                  type: { type: 'string', enum: ['INDIVIDUAL', 'ENTERPRISE'] },
                  phone: { type: 'string' },
                  companyName: { type: 'string' }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Customer created' },
          402: { description: 'Payment Required - Plan quota exceeded' },
          409: { description: 'Email conflict' }
        }
      }
    },
    '/customers/{id}': {
      get: {
        tags: ['Customers'],
        summary: 'Get customer details and recent orders',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        responses: {
          200: { description: 'Customer details' },
          400: { description: 'Invalid customer UUID' },
          403: { description: 'Forbidden - requires customers:read' },
          404: { description: 'Customer not found' }
        }
      },
      patch: {
        tags: ['Customers'],
        summary: 'Partially update customer details',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', maxLength: 100 },
                  email: { type: 'string', format: 'email', maxLength: 255 },
                  type: { type: 'string', enum: ['INDIVIDUAL', 'ENTERPRISE'] },
                  phone: { type: 'string', maxLength: 25 },
                  companyName: { type: 'string', maxLength: 100 },
                  taxId: { type: 'string', maxLength: 50 },
                  addressLine1: { type: 'string' },
                  addressLine2: { type: 'string' },
                  city: { type: 'string', maxLength: 50 },
                  state: { type: 'string', maxLength: 50 },
                  postalCode: { type: 'string', maxLength: 20 },
                  country: { type: 'string', minLength: 2, maxLength: 2, example: 'US' },
                  notes: { type: 'string' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Customer updated successfully' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden - requires customers:update' },
          404: { description: 'Customer not found' },
          409: { description: 'Email conflict' }
        }
      },
      delete: {
        tags: ['Customers'],
        summary: 'Delete a customer',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        responses: {
          200: { description: 'Customer deleted successfully' },
          400: { description: 'Invalid customer UUID' },
          403: { description: 'Forbidden - requires customers:delete' },
          404: { description: 'Customer not found' }
        }
      }
    },
    '/catalog/categories': {
      get: {
        tags: ['Catalog'],
        summary: 'List product categories',
        responses: {
          200: { description: 'Category list' },
          403: { description: 'Forbidden - requires catalog:read' }
        }
      },
      post: {
        tags: ['Catalog'],
        summary: 'Create product category',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'slug'],
                properties: {
                  name: { type: 'string', maxLength: 100, example: 'Hardware' },
                  slug: {
                    type: 'string',
                    maxLength: 100,
                    pattern: '^[a-z0-9-]+$',
                    example: 'hardware'
                  },
                  description: { type: 'string', example: 'Physical devices and peripherals' }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Category created' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden - requires catalog:create' },
          409: { description: 'Category slug already exists' }
        }
      }
    },
    '/catalog/items': {
      get: {
        tags: ['Catalog'],
        summary: 'List products and services',
        responses: {
          200: { description: 'Catalog items' },
          403: { description: 'Forbidden - requires catalog:read' }
        }
      },
      post: {
        tags: ['Catalog'],
        summary: 'Create catalog item (quota enforced)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'sku', 'unitPriceCents'],
                properties: {
                  name: { type: 'string', maxLength: 150, example: 'Enterprise Router X1' },
                  sku: { type: 'string', maxLength: 50, example: 'RTR-X1-001' },
                  type: {
                    type: 'string',
                    enum: ['PHYSICAL_PRODUCT', 'DIGITAL_SERVICE', 'SUBSCRIPTION_SERVICE'],
                    default: 'PHYSICAL_PRODUCT'
                  },
                  unitPriceCents: { type: 'integer', minimum: 0, example: 29900 },
                  costPriceCents: { type: 'integer', minimum: 0, example: 18000 },
                  stockQuantity: { type: 'integer', minimum: 0, default: 0, example: 50 },
                  categoryId: { type: 'string', format: 'uuid' },
                  description: { type: 'string', example: 'High-throughput managed router' },
                  isActive: { type: 'boolean', default: true }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Item created' },
          400: { description: 'Validation error' },
          402: { description: 'Plan quota exceeded' },
          403: { description: 'Forbidden - requires catalog:create' },
          404: { description: 'Referenced category not found' },
          409: { description: 'SKU already exists in catalog' }
        }
      }
    },
    '/catalog/items/{id}': {
      get: {
        tags: ['Catalog'],
        summary: 'Get catalog item details',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        responses: {
          200: { description: 'Catalog item details' },
          400: { description: 'Invalid item UUID' },
          403: { description: 'Forbidden - requires catalog:read' },
          404: { description: 'Catalog item not found' }
        }
      },
      patch: {
        tags: ['Catalog'],
        summary: 'Partially update catalog item fields',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', maxLength: 150 },
                  sku: { type: 'string', maxLength: 50 },
                  type: {
                    type: 'string',
                    enum: ['PHYSICAL_PRODUCT', 'DIGITAL_SERVICE', 'SUBSCRIPTION_SERVICE']
                  },
                  unitPriceCents: { type: 'integer', minimum: 0 },
                  costPriceCents: { type: 'integer', minimum: 0 },
                  stockQuantity: { type: 'integer', minimum: 0 },
                  categoryId: { type: 'string', format: 'uuid', nullable: true },
                  description: { type: 'string' },
                  isActive: { type: 'boolean' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Catalog item updated successfully' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden - requires catalog:update' },
          404: { description: 'Catalog item or category not found' },
          409: { description: 'SKU conflict' }
        }
      },
      delete: {
        tags: ['Catalog'],
        summary: 'Delete catalog item',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        responses: {
          200: { description: 'Catalog item deleted successfully' },
          400: { description: 'Invalid item UUID' },
          403: { description: 'Forbidden - requires catalog:delete' },
          404: { description: 'Catalog item not found' }
        }
      }
    },
    '/catalog/items/{id}/stock': {
      post: {
        tags: ['Catalog'],
        summary: 'Atomically adjust physical product inventory level',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['adjustment'],
                properties: {
                  adjustment: {
                    type: 'integer',
                    example: 25,
                    description: 'Non-zero integer delta (positive to restock, negative to deduct)'
                  },
                  reason: { type: 'string', maxLength: 255, example: 'Warehouse restock shipment #42' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Stock adjusted successfully' },
          400: { description: 'Zero adjustment, non-physical product, or insufficient stock' },
          403: { description: 'Forbidden - requires catalog:update' },
          404: { description: 'Catalog item not found' }
        }
      }
    },
    '/orders': {
      get: {
        tags: ['Orders & Transactions'],
        summary: 'List orders with status filters',
        responses: {
          200: { description: 'Orders list' },
          403: { description: 'Forbidden - requires orders:read' }
        }
      },
      post: {
        tags: ['Orders & Transactions'],
        summary: 'Create atomic order with line items & stock deduction',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['customerId', 'items'],
                properties: {
                  customerId: { type: 'string', format: 'uuid' },
                  items: {
                    type: 'array',
                    minItems: 1,
                    items: {
                      type: 'object',
                      required: ['itemName', 'unitPriceCents', 'quantity'],
                      properties: {
                        itemId: { type: 'string', format: 'uuid' },
                        itemName: { type: 'string', maxLength: 150, example: 'Enterprise Router X1' },
                        unitPriceCents: { type: 'integer', minimum: 0, example: 29900 },
                        quantity: { type: 'integer', minimum: 1, example: 2 }
                      }
                    }
                  },
                  taxCents: { type: 'integer', minimum: 0, default: 0, example: 500 },
                  discountCents: { type: 'integer', minimum: 0, default: 0, example: 0 },
                  notes: { type: 'string', maxLength: 1000, example: 'Priority delivery requested' },
                  dueDate: { type: 'string', format: 'date-time' }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Order created' },
          400: { description: 'Validation error or insufficient stock' },
          403: { description: 'Forbidden - requires orders:create' },
          404: { description: 'Customer or catalog item not found' }
        }
      }
    },
    '/orders/{id}': {
      get: {
        tags: ['Orders & Transactions'],
        summary: 'Get order details with line items and transactions',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        responses: {
          200: { description: 'Order details' },
          400: { description: 'Invalid order UUID' },
          403: { description: 'Forbidden - requires orders:read' },
          404: { description: 'Order not found' }
        }
      }
    },
    '/orders/{id}/status': {
      patch: {
        tags: ['Orders & Transactions'],
        summary: 'Advance order status through state machine',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: {
                    type: 'string',
                    enum: ['DRAFT', 'PENDING_PAYMENT', 'PAID', 'PROCESSING', 'COMPLETED', 'CANCELLED', 'REFUNDED'],
                    example: 'PENDING_PAYMENT'
                  }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Order status updated' },
          400: { description: 'Invalid order UUID or illegal state transition' },
          403: { description: 'Forbidden - requires orders:update' },
          404: { description: 'Order not found' }
        }
      }
    },
    '/orders/{id}/cancel': {
      post: {
        tags: ['Orders & Transactions'],
        summary: 'Cancel order and restore reserved physical inventory',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        responses: {
          200: { description: 'Order cancelled and inventory restored' },
          400: { description: 'Invalid order UUID or order cannot be cancelled in current state' },
          403: { description: 'Forbidden - requires orders:cancel' },
          404: { description: 'Order not found' }
        }
      }
    },
    '/orders/transactions': {
      get: {
        tags: ['Orders & Transactions'],
        summary: 'List payment transactions',
        responses: {
          200: { description: 'Transactions list' },
          403: { description: 'Forbidden - requires orders:read' }
        }
      },
      post: {
        tags: ['Orders & Transactions'],
        summary: 'Record idempotent payment transaction',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['orderId', 'amountCents'],
                properties: {
                  orderId: { type: 'string', format: 'uuid' },
                  method: {
                    type: 'string',
                    enum: ['STRIPE_CREDIT_CARD', 'BANK_TRANSFER', 'CASH', 'MANUAL_ENTRY'],
                    default: 'MANUAL_ENTRY'
                  },
                  amountCents: { type: 'integer', minimum: 1, example: 60300 },
                  currency: { type: 'string', minLength: 3, maxLength: 3, default: 'USD', example: 'USD' },
                  externalTxId: { type: 'string', maxLength: 100, example: 'pi_3Qmock123' },
                  paidAt: { type: 'string', format: 'date-time' }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Transaction recorded' },
          400: { description: 'Validation error or order already paid/cancelled' },
          403: { description: 'Forbidden - requires orders:update' },
          404: { description: 'Order not found' }
        }
      }
    },
    '/orders/transactions/{id}': {
      get: {
        tags: ['Orders & Transactions'],
        summary: 'Get payment transaction details',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        responses: {
          200: { description: 'Transaction details' },
          400: { description: 'Invalid transaction UUID' },
          403: { description: 'Forbidden - requires orders:read' },
          404: { description: 'Transaction not found' }
        }
      }
    },
    '/orders/transactions/{id}/status': {
      patch: {
        tags: ['Orders & Transactions'],
        summary: 'Update payment transaction status',
        parameters: [{ $ref: '#/components/parameters/IdParam' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: {
                    type: 'string',
                    enum: ['PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED'],
                    example: 'SUCCEEDED'
                  },
                  externalTxId: { type: 'string', example: 'ch_3Qmock123' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Transaction status updated' },
          400: { description: 'Validation error or invalid status transition' },
          403: { description: 'Forbidden - requires orders:update' },
          404: { description: 'Transaction not found' }
        }
      }
    },
    '/billing/plans': {
      get: {
        tags: ['Billing & Subscriptions'],
        summary: 'List available SaaS subscription tiers',
        security: [],
        responses: {
          200: { description: 'Subscription plans' }
        }
      }
    },
    '/billing/subscription': {
      get: {
        tags: ['Billing & Subscriptions'],
        summary: 'Get active subscription and real-time usage percentages',
        responses: {
          200: { description: 'Subscription details and capacity metrics' },
          403: { description: 'Forbidden - requires billing:read' }
        }
      }
    },
    '/billing/upgrade': {
      post: {
        tags: ['Billing & Subscriptions'],
        summary: 'Upgrade or downgrade subscription tier',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['tier'],
                properties: {
                  tier: {
                    type: 'string',
                    enum: ['FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE'],
                    example: 'PROFESSIONAL'
                  },
                  billingCycle: {
                    type: 'string',
                    enum: ['monthly', 'annual'],
                    default: 'monthly'
                  },
                  successUrl: { type: 'string', format: 'uri' },
                  cancelUrl: { type: 'string', format: 'uri' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Plan updated' },
          400: { description: 'Validation error, already on tier, or downgrade below current usage' },
          403: { description: 'Forbidden - requires billing:manage' },
          404: { description: 'Plan or subscription not found' }
        }
      }
    },
    '/billing/portal': {
      post: {
        tags: ['Billing & Subscriptions'],
        summary: 'Create Stripe customer billing portal session',
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  returnUrl: {
                    type: 'string',
                    format: 'uri',
                    example: 'https://nexusapi.local/billing'
                  }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Portal session URL' },
          400: { description: 'Invalid returnUrl format' },
          403: { description: 'Forbidden - requires billing:manage' },
          404: { description: 'Subscription not found' }
        }
      }
    },
    '/billing/webhook': {
      post: {
        tags: ['Billing & Subscriptions'],
        summary: 'Receive Stripe subscription & invoice webhook events',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['type', 'data'],
                properties: {
                  type: { type: 'string', example: 'checkout.session.completed' },
                  data: {
                    type: 'object',
                    example: {
                      object: {
                        client_reference_id: '00000000-0000-0000-0000-000000000000',
                        customer: 'cus_mock123',
                        subscription: 'sub_mock123'
                      }
                    }
                  }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Webhook received and processed' },
          400: { description: 'Invalid webhook payload' }
        }
      }
    },
    '/audit': {
      get: {
        tags: ['Audit Logs'],
        summary: 'Query immutable tenant audit trails',
        parameters: [
          { name: 'action', in: 'query', schema: { type: 'string', enum: ['CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT'] } },
          { name: 'entityName', in: 'query', schema: { type: 'string' } }
        ],
        responses: {
          200: { description: 'Audit trail records' },
          403: { description: 'Forbidden - requires audit:read' }
        }
      }
    },
    '/analytics/overview': {
      get: {
        tags: ['Analytics'],
        summary: 'Get executive dashboard overview metrics',
        responses: {
          200: { description: 'Aggregated revenue, orders, customers & inventory KPIs' },
          403: { description: 'Forbidden - requires orders:read' }
        }
      }
    }
  }
};
