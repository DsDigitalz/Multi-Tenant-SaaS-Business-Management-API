import { z } from 'zod';
import { SubscriptionTier } from '@prisma/client';

export const upgradePlanSchema = z.object({
  tier: z.nativeEnum(SubscriptionTier),
  billingCycle: z.enum(['monthly', 'annual']).default('monthly'),
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional()
});

export const customerPortalSchema = z.object({
  returnUrl: z.string().url().optional()
});

export const stripeWebhookSchema = z.object({
  type: z.string().min(1),
  data: z.record(z.any())
});

export type UpgradePlanInput = z.infer<typeof upgradePlanSchema>;
export type CustomerPortalInput = z.infer<typeof customerPortalSchema>;
export type StripeWebhookInput = z.infer<typeof stripeWebhookSchema>;
