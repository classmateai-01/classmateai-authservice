const nodemailer = require('nodemailer');

// FRONTEND_URL may be a comma-separated list (for CORS) — a link in an email
// can only point at one place, so use the first entry.
const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').split(',')[0].trim();

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER, // Your email
    pass: process.env.SMTP_PASS, // Your app password
  },
});

/**
 * Send welcome email to a new user
 */
const sendWelcomeEmail = async (email, name) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn('SMTP credentials not configured. Skipping welcome email.');
    return;
  }

  const mailOptions = {
    from: `"Classmate AI" <${process.env.SMTP_USER}>`,
    to: email,
    subject: 'Welcome to Classmate AI! 🚀',
    html: `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 12px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 20px;">
          <h1 style="color: #059669; margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.5px;">Classmate AI</h1>
          <p style="color: #6b7280; margin: 5px 0 0 0; font-size: 14px;">Your AI-Powered Study Partner</p>
        </div>
        <div style="background-color: #f0fdf4; border-left: 4px solid #10b981; padding: 15px; border-radius: 0 8px 8px 0; margin-bottom: 20px;">
          <p style="margin: 0; font-size: 16px; color: #065f46; font-weight: 600;">Hello ${name || 'there'},</p>
          <p style="margin: 5px 0 0 0; font-size: 15px; color: #047857; line-height: 1.5;">Congratulations on joining Classmate AI! We're excited to have you on board.</p>
        </div>
        <div style="color: #374151; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
          <p>Classmate AI helps you master your studies by providing:</p>
          <ul style="padding-left: 20px; color: #4b5563;">
            <li style="margin-bottom: 8px;"><strong>Instant AI Answers:</strong> Explanations for any academic topic in seconds.</li>
            <li style="margin-bottom: 8px;"><strong>Personalized Learning:</strong> Material adapted to your pace and learning style.</li>
            <li style="margin-bottom: 8px;"><strong>Interactive Tutors:</strong> Active learning tools at your fingertips.</li>
          </ul>
        </div>
        <div style="text-align: center; margin-bottom: 25px;">
          <a href="${frontendUrl}" style="background-color: #10b981; color: #ffffff; padding: 12px 30px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 15px; display: inline-block; transition: background-color 0.2s;">Get Started Now</a>
        </div>
        <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 25px 0;" />
        <div style="text-align: center; color: #9ca3af; font-size: 12px;">
          <p style="margin: 0;">&copy; ${new Date().getFullYear()} Classmate AI. All rights reserved.</p>
          <p style="margin: 5px 0 0 0;">If you did not sign up for this account, please ignore this email.</p>
        </div>
      </div>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`Welcome email sent to ${email}: ${info.messageId}`);
  } catch (error) {
    console.error(`Failed to send welcome email to ${email}:`, error.message);
  }
};

/**
 * Send OTP email for login verification
 */
const sendOtpEmail = async (email, otp) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn('SMTP credentials not configured. Skipping OTP email.');
    return;
  }

  const mailOptions = {
    from: `"Classmate AI" <${process.env.SMTP_USER}>`,
    to: email,
    subject: 'Your Classmate AI Verification Code 🔑',
    html: `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 12px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 20px;">
          <h1 style="color: #059669; margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.5px;">Classmate AI</h1>
          <p style="color: #6b7280; margin: 5px 0 0 0; font-size: 14px;">Verify Your Identity</p>
        </div>
        <div style="color: #374151; font-size: 15px; line-height: 1.6; margin-bottom: 25px; text-align: center;">
          <p>Please use the following verification code to complete your login process. This code is valid for 10 minutes.</p>
          <div style="background-color: #f3f4f6; border: 1px dashed #d1d5db; padding: 15px; border-radius: 8px; display: inline-block; margin: 15px 0;">
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 5px; color: #111827; font-family: monospace;">${otp}</span>
          </div>
        </div>
        <p style="color: #4b5563; font-size: 14px; text-align: center; margin-bottom: 25px;">For security, please do not share this code with anyone.</p>
        <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 25px 0;" />
        <div style="text-align: center; color: #9ca3af; font-size: 12px;">
          <p style="margin: 0;">&copy; ${new Date().getFullYear()} Classmate AI. All rights reserved.</p>
          <p style="margin: 5px 0 0 0;">If you did not request this code, please check your account security settings.</p>
        </div>
      </div>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`OTP email sent to ${email}: ${info.messageId}`);
  } catch (error) {
    console.error(`Failed to send OTP email to ${email}:`, error.message);
  }
};

/**
 * Invite email for a newly created institute member (HOD / faculty / etc.)
 * Includes temporary login credentials.
 */
const sendMemberInviteEmail = async ({
  email,
  name,
  role,
  instituteName,
  departmentName,
  tempPassword,
}) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn('SMTP credentials not configured. Skipping member invite email.');
    return;
  }

  const roleLabel = String(role || 'member').replace(/_/g, ' ').toUpperCase();
  const loginUrl = `${frontendUrl}`;

  const mailOptions = {
    from: process.env.SMTP_FROM || `"Classmate AI" <${process.env.SMTP_USER}>`,
    to: email,
    subject: `You're invited as ${roleLabel} — ${instituteName || 'Classmate AI'}`,
    html: `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 12px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 20px;">
          <h1 style="color: #059669; margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.5px;">Classmate AI</h1>
          <p style="color: #6b7280; margin: 5px 0 0 0; font-size: 14px;">Institute Portal Invite</p>
        </div>
        <div style="background-color: #f0fdf4; border-left: 4px solid #10b981; padding: 15px; border-radius: 0 8px 8px 0; margin-bottom: 20px;">
          <p style="margin: 0; font-size: 16px; color: #065f46; font-weight: 600;">Hello ${name || 'there'},</p>
          <p style="margin: 8px 0 0 0; font-size: 15px; color: #047857; line-height: 1.5;">
            You have been added as <strong>${roleLabel}</strong>
            ${instituteName ? ` at <strong>${instituteName}</strong>` : ''}
            ${departmentName ? ` (${departmentName})` : ''}.
          </p>
        </div>
        <div style="color: #374151; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
          <p style="margin: 0 0 12px 0;">Use these credentials to sign in via the Institute portal:</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;">
            <p style="margin:0 0 8px 0;"><strong>Email:</strong> ${email}</p>
            <p style="margin:0;"><strong>Temporary password:</strong> <code style="font-size:15px;background:#ecfdf5;padding:2px 8px;border-radius:6px;color:#065f46;">${tempPassword}</code></p>
          </div>
          <p style="margin:14px 0 0 0;font-size:13px;color:#64748b;">You will receive an OTP on this email after login. Please change your password after first sign-in if prompted.</p>
        </div>
        <div style="text-align: center; margin-bottom: 25px;">
          <a href="${loginUrl}" style="background-color: #10b981; color: #ffffff; padding: 12px 30px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 15px; display: inline-block;">Open Institute Login</a>
        </div>
        <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 25px 0;" />
        <div style="text-align: center; color: #9ca3af; font-size: 12px;">
          <p style="margin: 0;">&copy; ${new Date().getFullYear()} Classmate AI. All rights reserved.</p>
          <p style="margin: 5px 0 0 0;">If you were not expecting this invite, please ignore this email.</p>
        </div>
      </div>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`Member invite email sent to ${email}: ${info.messageId}`);
  } catch (error) {
    console.error(`Failed to send member invite email to ${email}:`, error.message);
    throw error;
  }
};

module.exports = {
  sendWelcomeEmail,
  sendOtpEmail,
  sendMemberInviteEmail,
};
