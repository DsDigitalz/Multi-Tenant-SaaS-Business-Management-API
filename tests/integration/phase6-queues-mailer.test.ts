import { EmailTemplates } from '../../src/services/email/email-templates';
import { MailerService } from '../../src/services/email/mailer.service';
import { EmailProducer } from '../../src/queues/producers/email.producer';
import { AuditProducer } from '../../src/queues/producers/audit.producer';
import { QueueNames, closeQueues } from '../../src/queues/queue.registry';
import { AuditAction } from '@prisma/client';

describe('Phase 6: Async Task Queues, Mailer & Notifications', () => {
  afterAll(async () => {
    await closeQueues();
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 1: Email Templates Generator Unit Tests
  // ─────────────────────────────────────────────────────────────────
  describe('Email Templates Engine', () => {
    it('should generate a responsive welcome email with recipient and org details', () => {
      const email = EmailTemplates.welcomeEmail('Sarah Connor', 'Cyberdyne Systems');

      expect(email.subject).toBe('Welcome to Nexus — Cyberdyne Systems');
      expect(email.html).toContain('Sarah Connor');
      expect(email.html).toContain('Cyberdyne Systems');
      expect(email.html).toContain('Nexus Multi-Tenant SaaS');
      expect(email.text).toContain('Welcome, Sarah Connor!');
    });

    it('should generate an invitation email with role, link and expiration note', () => {
      const inviteUrl = 'https://nexusapi.local/invite/accept?token=sample-uuid-token';
      const email = EmailTemplates.invitationEmail('Acme Corp', inviteUrl, 'ADMIN');

      expect(email.subject).toContain('Acme Corp');
      expect(email.html).toContain('Acme Corp');
      expect(email.html).toContain('ADMIN');
      expect(email.html).toContain(inviteUrl);
      expect(email.html).toContain('48 hours');
      expect(email.text).toContain(inviteUrl);
    });

    it('should generate an order confirmation receipt email with items and totals', () => {
      const email = EmailTemplates.orderReceiptEmail('ORD-2026-0042', 'John Wick', '$1,250.00', 3);

      expect(email.subject).toContain('ORD-2026-0042');
      expect(email.html).toContain('John Wick');
      expect(email.html).toContain('ORD-2026-0042');
      expect(email.html).toContain('$1,250.00');
      expect(email.html).toContain('3 items');
      expect(email.text).toContain('$1,250.00');
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 2: Mailer Service
  // ─────────────────────────────────────────────────────────────────
  describe('Mailer Service Transport', () => {
    it('should dispatch emails via the configured transporter', async () => {
      const result = await MailerService.sendEmail({
        to: 'user@example.com',
        subject: 'Test Subject',
        text: 'Hello world',
        html: '<p>Hello world</p>'
      });

      expect(result.messageId).toBeDefined();
      expect(result.accepted).toContain('user@example.com');
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 3: Queue Producers
  // ─────────────────────────────────────────────────────────────────
  describe('Queue Producers & Asynchronous Task Dispatch', () => {
    it('should dispatch welcome email job via EmailProducer', async () => {
      const jobId = await EmailProducer.dispatchWelcomeEmail(
        'founder@acme.com',
        'Alice',
        'Acme Global'
      );
      expect(jobId).toBeDefined();
      expect(typeof jobId).toBe('string');
    });

    it('should dispatch team invitation job via EmailProducer', async () => {
      const jobId = await EmailProducer.dispatchInvitationEmail(
        'invitee@acme.com',
        'Acme Global',
        'https://nexusapi.local/invite?token=123',
        'STAFF'
      );
      expect(jobId).toBeDefined();
    });

    it('should dispatch order confirmation receipt job via EmailProducer', async () => {
      const jobId = await EmailProducer.dispatchOrderReceiptEmail(
        'customer@acme.com',
        'ORD-2026-0001',
        'Customer Name',
        '$99.00',
        2
      );
      expect(jobId).toBeDefined();
    });

    it('should enqueue audit trail log event via AuditProducer', async () => {
      const auditId = await AuditProducer.logEvent({
        tenantId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        userId: 'user-123',
        action: AuditAction.CREATE,
        entityName: 'Customer',
        entityId: 'cust-456',
        newValues: { name: 'New Client' }
      });
      expect(auditId).toBeDefined();
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // SECTION 4: Queue Names & Lifecycle
  // ─────────────────────────────────────────────────────────────────
  describe('Queue Registry & Lifecycle', () => {
    it('should define distinct queue names for email, audit, and order-timeout', () => {
      expect(QueueNames.EMAIL).toBe('email-queue');
      expect(QueueNames.AUDIT).toBe('audit-queue');
      expect(QueueNames.ORDER_TIMEOUT).toBe('order-timeout-queue');
    });
  });
});
