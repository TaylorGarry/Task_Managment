import nodemailer from "nodemailer";

// 1. Your existing function for Step 1 (Sending the upload link)
export const sendOnboardingLinkEmail = async ({ to, name, designation, location, uploadLink }) => {
  const port = Number(process.env.HR_SMTP_PORT || 587);
  const secure = port === 465;

  const transporter = nodemailer.createTransport({
    host: process.env.HR_SMTP_HOST,
    port,
    secure,
    auth: {
      user: process.env.HR_SMTP_USER,
      pass: process.env.HR_SMTP_PASS,
    },
    tls: { rejectUnauthorized: false },
  });

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 640px; margin: auto; padding: 24px; border: 1px solid #eee; border-radius: 8px; color: #1e293b;">
      <h2 style="color: #0891b2; margin-bottom: 4px;">Documents Required</h2>
      <p style="font-size: 14px; color: #64748b; margin-top: 0;">${name} &nbsp;||&nbsp; ${designation} &nbsp;||&nbsp; ${location}</p>
      <p>Dear <strong>${name}</strong>,</p>
      <p>As discussed, you are requested to share the following documents:</p>
      <ul style="line-height: 1.9; padding-left: 20px; margin: 16px 0;">
        <li>10th &amp; 12th Marksheet</li>
        <li>Graduation and Post-graduation Marksheet</li>
        <li>3 Months Previous Salary Slips / Bank Statement</li>
        <li>PAN Card and Aadhaar Card</li>
        <li>1 Passport size photo</li>
        <li>Appointment Letter / Offer Letter (Previous Organisation)</li>
        <li>Resignation Acceptance Letter / Email (Previous Organisation)</li>
        <li>Relieving Letter (Previous Organisation)</li>
        <li>A copy of the blank cheque or front page of the passbook (For Bank Details)</li>
      </ul>
      <p>Please click the button below to securely upload all your documents:</p>
      <div style="text-align: center; margin: 32px 0;">
        <a href="${uploadLink}" style="background-color: #0891b2; color: #ffffff; padding: 14px 28px; border-radius: 6px; font-weight: bold; text-decoration: none; display: inline-block;">
          Upload Documents
        </a>
      </div>
      <p style="font-size: 12px; color: #64748b;">This link is unique to you and will expire in 7 days. Do not share it with anyone.</p>
      <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
      <p style="margin-bottom: 0;">Best Regards,<br/><strong>Divya Dua</strong><br/>HR | Manager - Human Resources<br/>Email: <a href="mailto:divya@fdbs.in" style="color: #0891b2;">divya@fdbs.in</a><br/>Contact No: 9220190744</p>
    </div>
  `;

  await transporter.sendMail({
    from: `"FDBS HR" <${process.env.HR_SMTP_USER}>`,
    to,
    subject: `Documents Required || ${name} || ${designation} || ${location}`,
    html,
  });
};

// 2. NEW function for Step 4 (Sending the Offer Letter PDF)
export const sendOfferLetterEmail = async ({ to, name, designation, offerLetterPath }) => {
  const port = Number(process.env.HR_SMTP_PORT || 587);
  const secure = port === 465;

  const transporter = nodemailer.createTransport({
    host: process.env.HR_SMTP_HOST,
    port,
    secure,
    auth: {
      user: process.env.HR_SMTP_USER,
      pass: process.env.HR_SMTP_PASS,
    },
    tls: { rejectUnauthorized: false },
  });

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 640px; margin: auto; padding: 24px; border: 1px solid #eee; border-radius: 8px; color: #1e293b;">
      <h2 style="color: #0891b2; margin-bottom: 4px;">Letter of Intent</h2>
      <p style="font-size: 14px; color: #64748b; margin-top: 0;">${designation}</p>

      <p>Dear <strong>${name}</strong>,</p>
      <p>We are thrilled to extend an offer of employment to you for the position of <strong>${designation}</strong> at FDBS.</p>
      <p>Please find your official Letter of Intent attached to this email. Kindly review it carefully and let us know if you have any questions.</p>
      

      <p>We look forward to welcoming you to the team!</p>
      <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
      <p style="margin-bottom: 0;">Best Regards,<br/><strong>Divya Dua</strong><br/>HR | Manager - Human Resources<br/>Email: <a href="mailto:divya@fdbs.in" style="color: #0891b2;">divya@fdbs.in</a></p>
    </div>
  `;

  const mailOptions = {
    from: `"FDBS HR" <${process.env.HR_SMTP_USER}>`,
    to,
    subject: `Offer Letter || ${name} || ${designation}`,
    html,
  };

  // Attach the PDF if it exists
  if (offerLetterPath) {
    mailOptions.attachments = [
      {
        filename: `Offer_Letter_${name.replace(/\s+/g, '_')}.pdf`,
        path: offerLetterPath,
      }
    ];
  }

  await transporter.sendMail(mailOptions);
};