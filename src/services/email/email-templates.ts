export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export class EmailTemplates {
  /**
   * Welcome email for newly registered organization founders.
   */
  public static welcomeEmail(recipientName: string, organizationName: string): EmailContent {
    const subject = `Welcome to Nexus — ${organizationName}`;
    const text = `Welcome, ${recipientName}!\n\nWelcome to Nexus! Your organization '${organizationName}' is now set up and ready to use.\n\nLog in anytime to manage your employees, customers, products, and orders.\n\nBest regards,\nThe Nexus Team`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0; }
    .header { background: #0f172a; padding: 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0; font-size: 24px; font-weight: 700; }
    .content { padding: 32px 24px; }
    .footer { background: #f1f5f9; padding: 16px 24px; font-size: 12px; color: #64748b; text-align: center; }
    .button { display: inline-block; background: #2563eb; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Nexus Multi-Tenant SaaS</h1>
    </div>
    <div class="content">
      <h2>Welcome, ${recipientName}!</h2>
      <p>Your organization <strong>${organizationName}</strong> has been successfully provisioned on Nexus.</p>
      <p>You can now invite team members, register clients in your CRM, catalog products or services, and track end-to-end orders.</p>
      <a href="https://nexusapi.local/dashboard" class="button">Go to Dashboard</a>
    </div>
    <div class="footer">
      &copy; 2026 Nexus Business Management Platform. All rights reserved.
    </div>
  </div>
</body>
</html>`;

    return { subject, html, text };
  }

  /**
   * Team member invitation email.
   */
  public static invitationEmail(
    organizationName: string,
    invitationLink: string,
    roleType: string
  ): EmailContent {
    const subject = `You have been invited to join ${organizationName} on Nexus`;
    const text = `Hello,\n\nYou have been invited to join ${organizationName} as a ${roleType}.\n\nPlease accept your invitation using this link:\n${invitationLink}\n\nNote: This invitation link expires in 48 hours.`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0; }
    .header { background: #0f172a; padding: 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0; font-size: 24px; font-weight: 700; }
    .content { padding: 32px 24px; }
    .footer { background: #f1f5f9; padding: 16px 24px; font-size: 12px; color: #64748b; text-align: center; }
    .button { display: inline-block; background: #16a34a; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Nexus Team Invitation</h1>
    </div>
    <div class="content">
      <h2>Join ${organizationName}</h2>
      <p>You have been invited to collaborate with <strong>${organizationName}</strong> on the Nexus Business Platform as a <strong>${roleType}</strong>.</p>
      <p>Click the button below to set up your password and access your workspace:</p>
      <a href="${invitationLink}" class="button">Accept Invitation</a>
      <p style="margin-top: 24px; font-size: 13px; color: #64748b;">This link will expire in 48 hours.</p>
    </div>
    <div class="footer">
      &copy; 2026 Nexus Business Management Platform.
    </div>
  </div>
</body>
</html>`;

    return { subject, html, text };
  }

  /**
   * Order confirmation receipt email.
   */
  public static orderReceiptEmail(
    orderNumber: string,
    customerName: string,
    totalFormatted: string,
    itemCount: number
  ): EmailContent {
    const subject = `Order Confirmation — ${orderNumber}`;
    const text = `Hi ${customerName},\n\nThank you for your order! Your order ${orderNumber} containing ${itemCount} item(s) has been confirmed.\nTotal: ${totalFormatted}\n\nBest regards,\nThe Nexus Operations Team`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0; }
    .header { background: #0f172a; padding: 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0; font-size: 24px; font-weight: 700; }
    .content { padding: 32px 24px; }
    .badge { display: inline-block; background: #e0f2fe; color: #0369a1; padding: 4px 12px; border-radius: 9999px; font-weight: 600; font-size: 14px; }
    .total-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 20px 0; text-align: center; font-size: 20px; font-weight: 700; color: #0f172a; }
    .footer { background: #f1f5f9; padding: 16px 24px; font-size: 12px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Order Confirmed</h1>
    </div>
    <div class="content">
      <h2>Thank you, ${customerName}!</h2>
      <p>We've received your order <span class="badge">${orderNumber}</span>.</p>
      <div class="total-box">
        Total: ${totalFormatted} (${itemCount} item${itemCount > 1 ? 's' : ''})
      </div>
      <p>Your items are now being processed. You can review your transaction details in your client portal.</p>
    </div>
    <div class="footer">
      &copy; 2026 Nexus Business Management Platform.
    </div>
  </div>
</body>
</html>`;

    return { subject, html, text };
  }
}
