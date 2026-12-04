import nodemailer, { type Transporter } from 'nodemailer';

interface SendResetEmailOptions {
  to: string;
  resetUrl: string;
  fullName?: string | null;
}

let transporterInstance: Transporter | null = null;

async function getTransporter(): Promise<Transporter> {
  if (transporterInstance) {
    return transporterInstance;
  }

  const rawUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const rawPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;

  const gmailUser = rawUser ? rawUser.trim() : '';
  const gmailPass = rawPass ? rawPass.replace(/\s+/g, '') : '';

  if (gmailUser && gmailPass) {
    // Gmail or custom SMTP credentials supplied
    if (process.env.SMTP_HOST) {
      transporterInstance = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: {
          user: gmailUser,
          pass: gmailPass,
        },
      });
    } else {
      transporterInstance = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: gmailUser,
          pass: gmailPass,
        },
      });
    }
    return transporterInstance;
  }

  // Fail closed in production: Never use mock/Ethereal transports in production
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SMTP credentials are required in production. Configure GMAIL_USER/GMAIL_APP_PASSWORD or SMTP_USER/SMTP_PASS.');
  }

  // Development fallback: Use an Ethereal test account or local mock
  try {
    const testAccount = await nodemailer.createTestAccount();
    transporterInstance = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    console.log('[Mailer] Initialized Ethereal test mail transport for development.');
  } catch {
    // If external network is unreachable, fallback to JSON transport
    transporterInstance = nodemailer.createTransport({
      jsonTransport: true,
    });
    console.log('[Mailer] Using JSON mail transport (offline development mode).');
  }

  return transporterInstance;
}

export async function sendPasswordResetEmail({
  to,
  resetUrl,
  fullName,
}: SendResetEmailOptions): Promise<{ success: boolean; previewUrl?: string | false }> {
  try {
    const transporter = await getTransporter();
    const rawUser = process.env.GMAIL_USER || process.env.SMTP_USER;
    const fromAddress = process.env.MAIL_FROM || (rawUser ? `"Get Hired Support" <${rawUser.trim()}>` : '"Get Hired Support" <support@gethired.io>');
    const recipientName = fullName ? fullName.split(' ')[0] : 'there';

    const mailOptions = {
      from: fromAddress,
      to,
      subject: 'Reset Your Get Hired Password',
      text: `Hi ${recipientName},\n\nYou requested a password reset for your Get Hired account.\n\nPlease click the following link to choose a new password:\n${resetUrl}\n\nThis link is valid for 1 hour. If you did not request this, please ignore this email.\n\nBest regards,\nThe Get Hired Team`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #0f172a; }
            .container { max-width: 540px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px 32px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
            .brand { font-size: 20px; font-weight: 800; color: #0284c7; margin-bottom: 24px; letter-spacing: -0.02em; }
            h1 { font-size: 20px; font-weight: 700; color: #0f172a; margin-top: 0; margin-bottom: 12px; }
            p { font-size: 14px; line-height: 1.6; color: #475569; margin: 12px 0; }
            .btn-wrapper { margin: 28px 0; text-align: center; }
            .btn { display: inline-block; background-color: #0284c7; color: #ffffff !important; font-size: 14px; font-weight: 600; text-decoration: none; padding: 12px 28px; border-radius: 10px; box-shadow: 0 2px 4px rgba(2, 132, 199, 0.25); }
            .footer { font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 18px; margin-top: 24px; text-align: center; }
            .fallback-url { font-size: 12px; color: #64748b; word-break: break-all; margin-top: 16px; background: #f8fafc; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="brand">Get Hired</div>
            <h1>Password Reset Request</h1>
            <p>Hi ${recipientName},</p>
            <p>We received a request to reset your password for your Get Hired account. Click the button below to create a new password:</p>
            <div class="btn-wrapper">
              <a href="${resetUrl}" class="btn" target="_blank">Reset Password</a>
            </div>
            <p><strong>Note:</strong> This link will expire in <strong>1 hour</strong>. If you did not request a password reset, you can safely ignore this email — your account remains completely secure.</p>
            <div class="fallback-url">
              If the button above does not work, copy and paste this URL into your browser:<br/>
              <a href="${resetUrl}" style="color: #0284c7;">${resetUrl}</a>
            </div>
            <div class="footer">
              &copy; ${new Date().getFullYear()} Get Hired. All rights reserved.
            </div>
          </div>
        </body>
        </html>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    const previewUrl = nodemailer.getTestMessageUrl(info);

    console.log(`[Mailer] Password reset email dispatched to ${to}. MessageId: ${info.messageId}`);
    if (previewUrl && process.env.NODE_ENV === 'development') {
      console.log(`[Mailer] Ethereal Preview URL: ${previewUrl}`);
    }

    const isDev = process.env.NODE_ENV === 'development';
    return { success: true, previewUrl: (isDev && previewUrl) ? previewUrl : false };
  } catch (error) {
    console.error('[Mailer] Failed to send password reset email:', error);
    throw error;
  }
}
