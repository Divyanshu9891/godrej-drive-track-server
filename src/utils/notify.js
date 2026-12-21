const nodemailer = require('nodemailer');

let transporter;
const getTransporter = () => {
  if (!process.env.SMTP_USER) return null;
  if (!transporter)
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port: +process.env.SMTP_PORT || 587,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  return transporter;
};

exports.sendOtp = async ({ email, phone, otp }) => {
  const text = `Your Godrej Drive Track OTP is ${otp}. It is valid for ${process.env.OTP_EXPIRES_MIN || 5} minutes. Do not share it.`;
  if (email) {
    const t = getTransporter();
    if (t) return t.sendMail({ from: process.env.MAIL_FROM, to: email, subject: 'Your Godrej Drive Track OTP', text });
  }
  if (phone && process.env.TWILIO_SID) {
    const twilio = require('twilio')(process.env.TWILIO_SID, process.env.TWILIO_TOKEN); // npm i twilio
    const to = phone.startsWith('+') ? phone : `+91${phone}`;
    return twilio.messages.create({ body: text, from: process.env.TWILIO_FROM, to });
  }
  if (process.env.NODE_ENV === 'production') throw new Error('No OTP delivery channel configured');
  console.log(`📨 [DEV] OTP for ${email || phone}: ${otp}`);
};
