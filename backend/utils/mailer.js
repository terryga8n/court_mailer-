const nodemailer = require('nodemailer');


const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE || 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

function sendCaseUpdateEmail(to, caseNumber, updateDetails, subject) {
  if (!to) return Promise.resolve(); 
  const mailOptions = {
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to,
    subject: subject || `Update on Case ${caseNumber}`,
    text: updateDetails
  };
  return transporter.sendMail(mailOptions);
}

module.exports = { sendCaseUpdateEmail };