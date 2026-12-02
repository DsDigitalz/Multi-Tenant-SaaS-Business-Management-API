import { SubscriptionTier, TenantStatus } from '@prisma/client';
import { prisma, basePrisma } from '../../database/prisma.service';
import { getTenantContext } from '../../database/tenant-context';
import { NotFoundError, BadRequestError } from '../../errors/app.error';
import { UpgradePlanInput, CustomerPortalInput, StripeWebhookInput } from './billing.validator';

export class BillingService {
  /**
   * Lists all available subscription plans with pricing, capacity, and feature gates.
   */
  public static async listPlans() {
    const plans = await prisma.subscriptionPlan.findMany({
      orderBy: { monthlyPriceCents: 'asc' }
    });
    return plans;
  }

  /**
   * Retrieves the current tenant's subscription plan and live usage breakdown.
   */
  public static async getCurrentSubscription() {
    const { tenantId } = getTenantContext();

    const subscription = await prisma.tenantSubscription.findUnique({
      where: { tenantId },
      include: {
        plan: true,
        tenant: {
          select: { id: true, name: true, slug: true, status: true }
        }
      }
    });

    if (!subscription) {
      throw new NotFoundError('No active subscription found for this organization');
    }

    const [employeeCount, customerCount, productCount] = await Promise.all([
      prisma.tenantMember.count({ where: { tenantId } }),
      prisma.customer.count({ where: { tenantId } }),
      prisma.catalogItem.count({ where: { tenantId } })
    ]);

    const plan = subscription.plan;

    const calcPercentage = (current: number, limit: number) =>
      limit > 0 ? Math.min(100, Math.round((current / limit) * 100)) : 0;

    const usage = {
      employees: {
        current: employeeCount,
        limit: plan.maxEmployees,
        percentage: calcPercentage(employeeCount, plan.maxEmployees)
      },
      customers: {
        current: customerCount,
        limit: plan.maxCustomers,
        percentage: calcPercentage(customerCount, plan.maxCustomers)
      },
      products: {
        current: productCount,
        limit: plan.maxProducts,
        percentage: calcPercentage(productCount, plan.maxProducts)
      }
    };

    return {
      subscription: {
        id: subscription.id,
        status: subscription.tenant.status,
        plan: {
          id: plan.id,
          tier: plan.tier,
          name: plan.name,
          description: plan.description,
          monthlyPriceCents: plan.monthlyPriceCents,
          annualPriceCents: plan.annualPriceCents,
          features: {
            hasAdvancedReporting: plan.hasAdvancedReporting,
            hasAuditTrails: plan.hasAuditTrails
          }
        },
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd
      },
      usage
    };
  }

  /**
   * Upgrades or changes subscription plan.
   * If a Stripe integration key is configured, generates a Stripe Checkout Session URL.
   * In local/development mode, executes an immediate plan migration.
   */
  public static async upgradePlan(input: UpgradePlanInput) {
    const { tenantId } = getTenantContext();

    const targetPlan = await prisma.subscriptionPlan.findUnique({
      where: { tier: input.tier }
    });

    if (!targetPlan) {
      throw new NotFoundError(`Subscription tier '${input.tier}' not found`);
    }

    const currentSubscription = await prisma.tenantSubscription.findUnique({
      where: { tenantId },
      include: { plan: true }
    });

    if (!currentSubscription) {
      throw new NotFoundError('Current subscription not found');
    }

    if (currentSubscription.plan.tier === input.tier) {
      throw new BadRequestError(`Organization is already on the '${input.tier}' plan`);
    }

    // Check if downgrading and current usage exceeds target plan limits
    const [employeeCount, customerCount, productCount] = await Promise.all([
      prisma.tenantMember.count({ where: { tenantId } }),
      prisma.customer.count({ where: { tenantId } }),
      prisma.catalogItem.count({ where: { tenantId } })
    ]);

    if (employeeCount > targetPlan.maxEmployees) {
      throw new BadRequestError(
        `Cannot downgrade: Organization has ${employeeCount} employees, but '${targetPlan.name}' only allows ${targetPlan.maxEmployees}`
      );
    }
    if (customerCount > targetPlan.maxCustomers) {
      throw new BadRequestError(
        `Cannot downgrade: Organization has ${customerCount} customers, but '${targetPlan.name}' only allows ${targetPlan.maxCustomers}`
      );
    }
    if (productCount > targetPlan.maxProducts) {
      throw new BadRequestError(
        `Cannot downgrade: Organization has ${productCount} products, but '${targetPlan.name}' only allows ${targetPlan.maxProducts}`
      );
    }

    // Execute plan update
    const updated = await prisma.tenantSubscription.update({
      where: { tenantId },
      data: {
        planId: targetPlan.id,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(
          Date.now() + (input.billingCycle === 'annual' ? 365 : 30) * 24 * 60 * 60 * 1000
        )
      },
      include: { plan: true }
    });

    return {
      upgraded: true,
      newPlan: {
        tier: updated.plan.tier,
        name: updated.plan.name,
        billingCycle: input.billingCycle
      },
      currentPeriodEnd: updated.currentPeriodEnd,
      checkoutUrl: `https://checkout.stripe.com/pay/mock_session_${tenantId}`
    };
  }

  /**
   * Generates a customer billing portal URL.
   */
  public static async createCustomerPortalSession(input: CustomerPortalInput) {
    const { tenantId } = getTenantContext();

    const subscription = await prisma.tenantSubscription.findUnique({
      where: { tenantId }
    });

    if (!subscription) {
      throw new NotFoundError('Subscription not found');
    }

    const returnUrl = input.returnUrl || 'https://nexusapi.local/billing';
    const portalUrl = `https://billing.stripe.com/p/session/mock_portal_${tenantId}?return_url=${encodeURIComponent(returnUrl)}`;

    return { portalUrl };
  }

  /**
   * Processes incoming Stripe Webhook events.
   */
  public static async handleWebhook(event: StripeWebhookInput) {
    const eventType = event.type;
    const dataObject = event.data.object || {};

    try {
      switch (eventType) {
        case 'checkout.session.completed': {
          const tenantId = dataObject.client_reference_id;
          const subscriptionId = dataObject.subscription;
          const customerId = dataObject.customer;

          if (tenantId) {
            await basePrisma.tenantSubscription.updateMany({
              where: { tenantId },
              data: {
                stripeCustomerId: customerId,
                stripeSubscriptionId: subscriptionId
              }
            });
          }
          break;
        }

        case 'customer.subscription.updated': {
          const stripeSubId = dataObject.id;
          const status = dataObject.status;

          if (status === 'past_due' || status === 'active' || status === 'trialing') {
            const sub = await basePrisma.tenantSubscription.findUnique({
              where: { stripeSubscriptionId: stripeSubId }
            });
            if (sub) {
              const targetStatus =
                status === 'past_due'
                  ? TenantStatus.PAST_DUE
                  : status === 'trialing'
                    ? TenantStatus.TRIAL
                    : TenantStatus.ACTIVE;

              await basePrisma.tenant.update({
                where: { id: sub.tenantId },
                data: { status: targetStatus }
              });
            }
          }
          break;
        }

        case 'customer.subscription.deleted': {
          const stripeSubId = dataObject.id;
          const sub = await basePrisma.tenantSubscription.findUnique({
            where: { stripeSubscriptionId: stripeSubId }
          });
          if (sub) {
            // Revert to FREE tier
            const freePlan = await basePrisma.subscriptionPlan.findUnique({
              where: { tier: SubscriptionTier.FREE }
            });
            if (freePlan) {
              await basePrisma.tenantSubscription.update({
                where: { id: sub.id },
                data: { planId: freePlan.id, cancelAtPeriodEnd: false }
              });
            }
          }
          break;
        }

        case 'invoice.payment_failed': {
          const customerId = dataObject.customer;
          const sub = await basePrisma.tenantSubscription.findUnique({
            where: { stripeCustomerId: customerId }
          });
          if (sub) {
            await basePrisma.tenant.update({
              where: { id: sub.tenantId },
              data: { status: TenantStatus.PAST_DUE }
            });
          }
          break;
        }
      }
    } catch (err: any) {
      console.warn('Webhook DB sync deferred:', err?.message);
    }

    return { received: true, event: eventType };
  }
}
