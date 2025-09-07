const cron = require('node-cron');
const { sendCaseUpdateEmail } = require('./mailer');
const db = require('../db/database');


const thresholds = [
  { daysBefore: 7, col: 'reminder1SentAt', label: '7 days' },
  { daysBefore: 3, col: 'reminder2SentAt', label: '3 days' },
  { daysBefore: 1, col: 'reminder3SentAt', label: '1 day' }
];


const MAX_REMINDERS_PER_EMAIL = 20;

function ensureReminderColumns() {
  try {
    const cols = db.prepare("PRAGMA table_info('cases')").all();
    const names = cols.map(c => c.name);
    thresholds.forEach(t => {
      if (!names.includes(t.col)) {
        try {
          db.prepare(`ALTER TABLE cases ADD COLUMN ${t.col} TEXT`).run();
          console.log(`DB: added column ${t.col}`);
        } catch (err) {
          if (!/duplicate column/i.test(err.message)) {
            console.error('DB ALTER error:', err.message);
          }
        }
      }
    });
  } catch (err) {
    console.error('Failed to ensure reminder columns:', err.message);
  }
}

function dateOnlyMillis(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function collectPendingReminders() {
  const remindersByRecipient = new Map(); 
  const now = new Date();
  const todayMillis = dateOnlyMillis(now);

  const rows = db.prepare('SELECT * FROM cases WHERE nextHearingDate IS NOT NULL').all();
  rows.forEach(caseRow => {
    const hearing = new Date(caseRow.nextHearingDate);
    if (isNaN(hearing)) return;

    thresholds.forEach(t => {
    
      if (caseRow[t.col]) return;

      const target = new Date(hearing);
      target.setDate(target.getDate() - t.daysBefore);
      const targetMillis = dateOnlyMillis(target);

      
      if (todayMillis >= targetMillis) {
        
        ['magistrateEmail', 'accusedEmail', 'reporterEmail'].forEach(key => {
          const to = caseRow[key];
          if (to && typeof to === 'string' && to.trim()) {
            const list = remindersByRecipient.get(to) || [];
            list.push({ caseRow, threshold: t });
            remindersByRecipient.set(to, list);
          }
        });
      }
    });
  });

  return remindersByRecipient;
}

async function processReminders(remindersByRecipient) {
  const nowISO = new Date().toISOString();

  for (const [email, entries] of remindersByRecipient.entries()) {
    if (!entries || entries.length === 0) continue;

    const grouped = entries.slice(0, MAX_REMINDERS_PER_EMAIL);
    const subject = grouped.length === 1
      ? `Reminder: Case ${grouped[0].caseRow.caseNumber} — ${grouped[0].threshold.label} until hearing`
      : `Court Notify: ${grouped.length} upcoming hearing reminder(s)`;

    const lines = [];
    grouped.forEach(e => {
      const c = e.caseRow;
      lines.push(`Case: ${c.caseNumber}`);
      if (c.title) lines.push(`  Title: ${c.title}`);
      lines.push(`  Status: ${c.status || 'N/A'}`);
      lines.push(`  Next Hearing: ${c.nextHearingDate}`);
      lines.push(`  Reminder: ${e.threshold.label}`);
      if (c.notes) lines.push(`  Notes: ${c.notes}`);
      lines.push(''); 
    });

    const body = [
      `Dear user,`,
      '',
      `This is an automated reminder for upcoming hearing(s):`,
      '',
      ...lines,
      'Please log in to Court Notify for more details.',
      '',
      '— Court Notify'
    ].join('\n');

    try {
      await sendCaseUpdateEmail(email, 'multiple', body, subject);

      
      const updateStmt = db.prepare(`UPDATE cases SET ${grouped[0].threshold ? grouped[0].threshold.col : thresholds[0].col} = ? WHERE id = ?`);
   
      const perCaseStmt = db.prepare(`UPDATE cases SET %COL% = ? WHERE id = ?`);
      const run = db.transaction((casesToMark) => {
        casesToMark.forEach(item => {
          const col = item.col;
          const s = db.prepare(`UPDATE cases SET ${col} = ? WHERE id = ?`);
          s.run(nowISO, item.id);
        });
      });

      const toMark = grouped.map(g => ({ id: g.caseRow.id, col: g.threshold.col }));
      run(toMark);

      console.log(`Reminder email sent to ${email} for ${grouped.length} case(s)`);
    } catch (err) {
      console.error(`Failed to send reminder to ${email}:`, err && err.message ? err.message : err);
    }
  }
}

function runReminderCheck() {
  try {
    ensureReminderColumns();
    const remindersByRecipient = collectPendingReminders();
    processReminders(remindersByRecipient);
  } catch (err) {
    console.error('Reminder scheduler error:', err && err.message ? err.message : err);
  }
}


cron.schedule('0 8 * * *', () => {
  console.log('Reminder scheduler running at', new Date().toISOString());
  runReminderCheck();
});


module.exports = { runReminderCheck };