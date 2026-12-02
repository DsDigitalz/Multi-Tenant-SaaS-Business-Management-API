
export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export class EmailTemplates {
  /**
   * Welcome email for newly registered organization founders.
   */
  public static welcomeEmail(
    recipientName: string,
    organizationName: string
  ): EmailContent {
    const subject = `Welcome to Nexus — ${organizationName}`;

    const text = `Welcome, ${recipientName}!

Welcome to Nexus! Your organization '${organizationName}' is now set up and ready to use.

Log in anytime to manage your employees, customers, products, and orders.

Best regards,
The Nexus Team`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to Nexus</title>
  <style>
    body {
      font-family: Arial, Helvetica, sans-serif;
      background-color: #f8fafc;
      margin: 0;
      padding: 20px;
      color: #1e293b;
    }

    .container {
      max-width: 600px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid #e2e8f0;
    }

    .header {
      background: #0f172a;
      padding: 24px;
      text-align: center;
      color: #ffffff;
    }

    .header h1 {
      margin: 0;
      font-size: 24px;
      font-weight: 700;
      color: #ffffff;
    }

    .content {
      padding: 32px 24px;
    }

    .footer {
      background: #f1f5f9;
      padding: 16px 24px;
      font-size: 12px;
      color: #64748b;
      text-align: center;
    }
  </style>
</head>

<body style="font-family: Arial, Helvetica, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b;">

  <div class="container" style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0;">

    <div class="header" style="background-color: #0f172a; padding: 24px; text-align: center; color: #ffffff;">
      <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #ffffff;">
        Nexus Multi-Tenant SaaS
      </h1>
    </div>

    <div class="content" style="padding: 32px 24px;">

      <h2 style="color: #1e293b; font-size: 23px;">
        Welcome, ${recipientName}!
      </h2>

      <p style="color: #334155; font-size: 15px; line-height: 1.6;">
        Your organization <strong>${organizationName}</strong> has been successfully provisioned on Nexus.
      </p>

      <p style="color: #334155; font-size: 15px; line-height: 1.6;">
        You can now invite team members, register clients in your CRM,
        catalog products or services, and track end-to-end orders.
      </p>

      <div style="margin-top: 28px; margin-bottom: 12px;">

        <a
          href="https://nexusapi.local/dashboard"
          target="_blank"
          style="
            display: inline-block;
            background-color: #2563eb;
            color: #ffffff !important;
            -webkit-text-fill-color: #ffffff;
            text-decoration: none !important;
            padding: 14px 32px;
            border-radius: 8px;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 15px;
            font-weight: 600;
            text-align: center;
          "
        ><span style="color: #ffffff !important; -webkit-text-fill-color: #ffffff;">
          Go to Dashboard
        </span></a>

      </div>

    </div>

    <div class="footer" style="background-color: #f1f5f9; padding: 16px 24px; font-size: 12px; color: #64748b; text-align: center;">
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

    const text = `Hello,

You have been invited to join ${organizationName} as a ${roleType}.

Please accept your invitation using this link:
${invitationLink}

Note: This invitation link expires in 48 hours.`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Nexus Team Invitation</title>
  <style>
    body {
      font-family: Arial, Helvetica, sans-serif;
      background-color: #f8fafc;
      margin: 0;
      padding: 20px;
      color: #1e293b;
    }

    .container {
      max-width: 600px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid #e2e8f0;
    }

    .header {
      background: #0f172a;
      padding: 24px;
      text-align: center;
      color: #ffffff;
    }

    .content {
      padding: 32px 24px;
    }

    .footer {
      background: #f1f5f9;
      padding: 16px 24px;
      font-size: 12px;
      color: #64748b;
      text-align: center;
    }
  </style>
</head>

<body style="font-family: Arial, Helvetica, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b;">

  <div class="container" style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0;">

    <div class="header" style="background-color: #0f172a; padding: 24px; text-align: center; color: #ffffff;">
      <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #ffffff;">
        Nexus Team Invitation
      </h1>
    </div>

    <div class="content" style="padding: 32px 24px;">

      <h2 style="color: #1e293b; font-size: 23px;">
        Join ${organizationName}
      </h2>

      <p style="color: #334155; font-size: 15px; line-height: 1.6;">
        You have been invited to collaborate with
        <strong>${organizationName}</strong> on the Nexus Business Platform
        as a <strong>${roleType}</strong>.
      </p>

      <p style="color: #334155; font-size: 15px; line-height: 1.6;">
        Click the button below to set up your password and access your workspace:
      </p>

      <div style="margin-top: 28px; margin-bottom: 12px;">

        <a
          href="${invitationLink}"
          target="_blank"
          style="
            display: inline-block;
            background-color: #16a34a;
            color: #ffffff !important;
            -webkit-text-fill-color: #ffffff;
            text-decoration: none !important;
            padding: 14px 32px;
            border-radius: 8px;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 15px;
            font-weight: 600;
            text-align: center;
          "
        ><span style="color: #ffffff !important; -webkit-text-fill-color: #ffffff;">
          Accept Invitation
        </span></a>

      </div>

      <p style="margin-top: 24px; font-size: 13px; color: #64748b;">
        This link will expire in 48 hours.
      </p>

    </div>

    <div class="footer" style="background-color: #f1f5f9; padding: 16px 24px; font-size: 12px; color: #64748b; text-align: center;">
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

    const text = `Hi ${customerName},

Thank you for your order! Your order ${orderNumber} containing ${itemCount} item(s) has been confirmed.

Total: ${totalFormatted}

Best regards,
The Nexus Operations Team`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Order Confirmation</title>
  <style>
    body {
      font-family: Arial, Helvetica, sans-serif;
      background-color: #f8fafc;
      margin: 0;
      padding: 20px;
      color: #1e293b;
    }

    .container {
      max-width: 600px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid #e2e8f0;
    }

    .header {
      background: #0f172a;
      padding: 24px;
      text-align: center;
      color: #ffffff;
    }

    .content {
      padding: 32px 24px;
    }

    .badge {
      display: inline-block;
      background: #e0f2fe;
      color: #0369a1;
      padding: 4px 12px;
      border-radius: 9999px;
      font-weight: 600;
      font-size: 14px;
    }

    .total-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 16px;
      margin: 20px 0;
      text-align: center;
      font-size: 20px;
      font-weight: 700;
      color: #0f172a;
    }

    .footer {
      background: #f1f5f9;
      padding: 16px 24px;
      font-size: 12px;
      color: #64748b;
      text-align: center;
    }
  </style>
</head>

<body style="font-family: Arial, Helvetica, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b;">

  <div class="container" style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0;">

    <div class="header" style="background-color: #0f172a; padding: 24px; text-align: center; color: #ffffff;">
      <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #ffffff;">
        Order Confirmed
      </h1>
    </div>

    <div class="content" style="padding: 32px 24px;">

      <h2 style="color: #1e293b; font-size: 23px;">
        Thank you, ${customerName}!
      </h2>

      <p style="color: #334155; font-size: 15px; line-height: 1.6;">
        We've received your order
        <span class="badge" style="display: inline-block; background-color: #e0f2fe; color: #0369a1; padding: 4px 12px; border-radius: 9999px; font-weight: 600; font-size: 14px;">
          ${orderNumber}
        </span>.
      </p>

      <div class="total-box" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 20px 0; text-align: center; font-size: 20px; font-weight: 700; color: #0f172a;">
        Total: ${totalFormatted} (${itemCount} item${itemCount > 1 ? 's' : ''})
      </div>

      <p style="color: #334155; font-size: 15px; line-height: 1.6;">
        Your items are now being processed. You can review your transaction details in your client portal.
      </p>

    </div>

    <div class="footer" style="background-color: #f1f5f9; padding: 16px 24px; font-size: 12px; color: #64748b; text-align: center;">
      &copy; 2026 Nexus Business Management Platform.
    </div>

  </div>

</body>
</html>`;

    return { subject, html, text };
  }
}
