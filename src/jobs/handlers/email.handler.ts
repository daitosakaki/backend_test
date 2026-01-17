// backend/src/jobs/handlers/email.handler.ts

/**
 * Email Worker
 * Handles sending various types of emails
 */

import { Worker, Job, WorkerOptions } from 'bullmq';
import {
  QUEUE_NAMES,
  JOB_NAMES,
  SendEmailJob,
  SendVerificationEmailJob,
  SendPasswordResetEmailJob,
  SendWelcomeEmailJob,
} from '../queues.js';

// ==================== TYPES ====================

type EmailJobData =
  | SendEmailJob
  | SendVerificationEmailJob
  | SendPasswordResetEmailJob
  | SendWelcomeEmailJob;

// ==================== EMAIL TEMPLATES ====================

const EMAIL_TEMPLATES = {
  verification: {
    subject: 'Verify your email address',
    template: 'verification',
  },
  passwordReset: {
    subject: 'Reset your password',
    template: 'password-reset',
  },
  welcome: {
    subject: 'Welcome to SuperApp!',
    template: 'welcome',
  },
  followNotification: {
    subject: '{displayName} started following you',
    template: 'follow-notification',
  },
  weeklyDigest: {
    subject: 'Your weekly digest',
    template: 'weekly-digest',
  },
  accountSuspended: {
    subject: 'Your account has been suspended',
    template: 'account-suspended',
  },
  dataExportReady: {
    subject: 'Your data export is ready',
    template: 'data-export-ready',
  },
};

// ==================== WORKER CREATION ====================

export function createEmailWorker(
  redisUrl: string,
  options?: Partial<WorkerOptions>
): Worker {
  const worker = new Worker<EmailJobData>(
    QUEUE_NAMES.EMAIL,
    async (job: Job<EmailJobData>) => {
      console.log(`[Email Worker] Processing job: ${job.name} (${job.id})`);

      switch (job.name) {
        case JOB_NAMES.SEND_EMAIL:
          return handleSendEmail(job as Job<SendEmailJob>);

        case JOB_NAMES.SEND_VERIFICATION_EMAIL:
          return handleSendVerificationEmail(job as Job<SendVerificationEmailJob>);

        case JOB_NAMES.SEND_PASSWORD_RESET_EMAIL:
          return handleSendPasswordResetEmail(job as Job<SendPasswordResetEmailJob>);

        case JOB_NAMES.SEND_WELCOME_EMAIL:
          return handleSendWelcomeEmail(job as Job<SendWelcomeEmailJob>);

        default:
          throw new Error(`Unknown job name: ${job.name}`);
      }
    },
    {
      connection: { url: redisUrl },
      ...options,
    }
  );

  return worker;
}

// ==================== JOB HANDLERS ====================

/**
 * Send generic email
 */
async function handleSendEmail(job: Job<SendEmailJob>): Promise<void> {
  const { to, subject, template, data } = job.data;

  try {
    console.log(`[Email Worker] Sending email to: ${to}`);

    // 1. Load template
    const htmlContent = await renderTemplate(template, data);

    // 2. Send email using provider (e.g., SendGrid, AWS SES, Resend)
    await sendEmailViaProvider({
      to,
      subject,
      html: htmlContent,
    });

    console.log(`[Email Worker] Email sent successfully to: ${to}`);
  } catch (error) {
    console.error(`[Email Worker] Failed to send email:`, error);
    throw error;
  }
}

/**
 * Send verification email
 */
async function handleSendVerificationEmail(
  job: Job<SendVerificationEmailJob>
): Promise<void> {
  const { userId: _userId, email, token } = job.data;

  try {
    console.log(`[Email Worker] Sending verification email to: ${email}`);

    const verificationUrl = `${getAppUrl()}/verify-email?token=${token}`;

    const htmlContent = await renderTemplate('verification', {
      verificationUrl,
      expiresIn: '24 hours',
    });

    await sendEmailViaProvider({
      to: email,
      subject: EMAIL_TEMPLATES.verification.subject,
      html: htmlContent,
    });

    console.log(`[Email Worker] Verification email sent to: ${email}`);
  } catch (error) {
    console.error(`[Email Worker] Failed to send verification email:`, error);
    throw error;
  }
}

/**
 * Send password reset email
 */
async function handleSendPasswordResetEmail(
  job: Job<SendPasswordResetEmailJob>
): Promise<void> {
  const { userId: _userId, email, token } = job.data;

  try {
    console.log(`[Email Worker] Sending password reset email to: ${email}`);

    const resetUrl = `${getAppUrl()}/reset-password?token=${token}`;

    const htmlContent = await renderTemplate('password-reset', {
      resetUrl,
      expiresIn: '1 hour',
    });

    await sendEmailViaProvider({
      to: email,
      subject: EMAIL_TEMPLATES.passwordReset.subject,
      html: htmlContent,
    });

    console.log(`[Email Worker] Password reset email sent to: ${email}`);
  } catch (error) {
    console.error(`[Email Worker] Failed to send password reset email:`, error);
    throw error;
  }
}

/**
 * Send welcome email
 */
async function handleSendWelcomeEmail(job: Job<SendWelcomeEmailJob>): Promise<void> {
  const { userId: _userId, email, displayName } = job.data;

  try {
    console.log(`[Email Worker] Sending welcome email to: ${email}`);

    const htmlContent = await renderTemplate('welcome', {
      displayName,
      appUrl: getAppUrl(),
      supportEmail: 'support@superapp.com',
    });

    await sendEmailViaProvider({
      to: email,
      subject: EMAIL_TEMPLATES.welcome.subject,
      html: htmlContent,
    });

    console.log(`[Email Worker] Welcome email sent to: ${email}`);
  } catch (error) {
    console.error(`[Email Worker] Failed to send welcome email:`, error);
    throw error;
  }
}

// ==================== EMAIL PROVIDER ====================

interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  from?: string;
  replyTo?: string;
}

/**
 * Send email via configured provider
 * Replace with actual implementation (SendGrid, AWS SES, Resend, etc.)
 */
async function sendEmailViaProvider(payload: EmailPayload): Promise<void> {
  const { to, subject, html, from = getDefaultSender() } = payload;

  // Example: SendGrid implementation
  /*
  const sgMail = require('@sendgrid/mail');
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);

  await sgMail.send({
    to,
    from,
    subject,
    html,
  });
  */

  // Example: AWS SES implementation
  /*
  const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');
  const ses = new SESClient({ region: 'us-east-1' });

  await ses.send(new SendEmailCommand({
    Source: from,
    Destination: { ToAddresses: [to] },
    Message: {
      Subject: { Data: subject },
      Body: { Html: { Data: html } },
    },
  }));
  */

  // Example: Resend implementation
  /*
  const { Resend } = require('resend');
  const resend = new Resend(process.env.RESEND_API_KEY);

  await resend.emails.send({
    from,
    to,
    subject,
    html,
  });
  */

  // Placeholder - log email in development
  console.log(`[Email Provider] Would send email:`, {
    to,
    from,
    subject,
    htmlLength: html.length,
  });

  // Simulate network delay
  await new Promise((resolve) => setTimeout(resolve, 100));
}

// ==================== TEMPLATE RENDERING ====================

/**
 * Render email template with data
 * Replace with actual template engine (handlebars, ejs, etc.)
 */
async function renderTemplate(
  template: string,
  data: Record<string, unknown>
): Promise<string> {
  // Example: Handlebars implementation
  /*
  const fs = require('fs');
  const path = require('path');
  const Handlebars = require('handlebars');

  const templatePath = path.join(__dirname, `../../templates/emails/${template}.hbs`);
  const templateContent = await fs.promises.readFile(templatePath, 'utf-8');
  const compiled = Handlebars.compile(templateContent);
  return compiled(data);
  */

  // Placeholder templates
  const templates: Record<string, (data: Record<string, unknown>) => string> = {
    verification: (data) => `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Verify Your Email</title>
      </head>
      <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #333;">Verify Your Email</h1>
        <p>Please click the button below to verify your email address:</p>
        <a href="${data.verificationUrl}" style="display: inline-block; background: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px;">Verify Email</a>
        <p style="color: #666; font-size: 14px; margin-top: 20px;">This link expires in ${data.expiresIn}.</p>
      </body>
      </html>
    `,

    'password-reset': (data) => `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Reset Your Password</title>
      </head>
      <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #333;">Reset Your Password</h1>
        <p>You requested a password reset. Click the button below to set a new password:</p>
        <a href="${data.resetUrl}" style="display: inline-block; background: #dc3545; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px;">Reset Password</a>
        <p style="color: #666; font-size: 14px; margin-top: 20px;">This link expires in ${data.expiresIn}. If you didn't request this, please ignore this email.</p>
      </body>
      </html>
    `,

    welcome: (data) => `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Welcome to SuperApp!</title>
      </head>
      <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #333;">Welcome, ${data.displayName}! 🎉</h1>
        <p>We're excited to have you on SuperApp!</p>
        <p>Here are a few things you can do to get started:</p>
        <ul>
          <li>Complete your profile</li>
          <li>Find and follow friends</li>
          <li>Create your first post</li>
        </ul>
        <a href="${data.appUrl}" style="display: inline-block; background: #28a745; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px;">Get Started</a>
        <p style="color: #666; font-size: 14px; margin-top: 20px;">Questions? Contact us at ${data.supportEmail}</p>
      </body>
      </html>
    `,
  };

  const templateFn = templates[template];
  if (!templateFn) {
    throw new Error(`Template not found: ${template}`);
  }

  return templateFn(data);
}

// ==================== HELPER FUNCTIONS ====================

function getAppUrl(): string {
  return process.env.APP_URL || 'https://superapp.com';
}

function getDefaultSender(): string {
  return process.env.EMAIL_FROM || 'noreply@superapp.com';
}
