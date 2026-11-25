import { getEmailQueue } from '../queue.registry';
import { EmailTemplates } from '../../services/email/email-templates';
import { MailerService } from '../../services/email/mailer.service';

export interface EmailJobData {
  type: 'welcome' | 'invitation' | 'order-receipt' | 'custom';
  to: string;
  subject: string;
  html: string;
  text: string;
  metadata?: Record<string, any>;
}

export class EmailProducer {
  /**
   * Dispatches an email job to the BullMQ queue.
   * If Redis is unavailable, falls back to direct mailer invocation to prevent request failure.
   */
  public static async dispatchEmail(data: EmailJobData): Promise<string> {
    try {
      const queue = getEmailQueue();
      const job = await queue.add('send-email', data, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 }
      });
      return job.id ? String(job.id) : `job_${Date.now()}`;
    } catch (err: any) {
      // In offline / test mode without Redis, dispatch directly
      if (process.env.NODE_ENV !== 'test') {
        console.warn('[EmailProducer] Redis queue unavailable, executing directly:', err.message);
      }
      const result = await MailerService.sendEmail({
        to: data.to,
        subject: data.subject,
        html: data.html,
        text: data.text
      });
      return result.messageId;
    }
  }

  public static async dispatchWelcomeEmail(
    to: string,
    recipientName: string,
    organizationName: string
  ): Promise<string> {
    const { subject, html, text } = EmailTemplates.welcomeEmail(recipientName, organizationName);
    return this.dispatchEmail({
      type: 'welcome',
      to,
      subject,
      html,
      text,
      metadata: { recipientName, organizationName }
    });
  }

  public static async dispatchInvitationEmail(
    to: string,
    organizationName: string,
    invitationLink: string,
    roleType: string
  ): Promise<string> {
    const { subject, html, text } = EmailTemplates.invitationEmail(
      organizationName,
      invitationLink,
      roleType
    );
    return this.dispatchEmail({
      type: 'invitation',
      to,
      subject,
      html,
      text,
      metadata: { organizationName, roleType }
    });
  }

  public static async dispatchOrderReceiptEmail(
    to: string,
    orderNumber: string,
    customerName: string,
    totalFormatted: string,
    itemCount: number
  ): Promise<string> {
    const { subject, html, text } = EmailTemplates.orderReceiptEmail(
      orderNumber,
      customerName,
      totalFormatted,
      itemCount
    );
    return this.dispatchEmail({
      type: 'order-receipt',
      to,
      subject,
      html,
      text,
      metadata: { orderNumber, customerName, itemCount }
    });
  }
}
