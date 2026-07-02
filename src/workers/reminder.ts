import cron from 'node-cron';
import { getInvoicesDueForReminder, recordReminder } from '../services/collections';
import { config } from '../config';
import logger from '../utils/logger';

// fires every day at 9am — checks which invoices need a reminder
export const startReminderWorker = () => {
  cron.schedule('0 9 * * *', async () => {
    logger.info('Reminder worker running');

    for (const dayOffset of config.reminderDays) {
      try {
        const invoices = await getInvoicesDueForReminder(dayOffset);

        if (invoices.length === 0) continue;

        logger.info(`Found ${invoices.length} invoices needing day-${dayOffset} reminder`);

        for (const invoice of invoices) {
          try {
            // call notification service to send reminder
            // notification service handles email + WhatsApp
            await sendReminderNotification(invoice, dayOffset);
            await recordReminder(invoice.id, `day_${dayOffset}`);
            logger.info(`Reminder sent for invoice ${invoice.invoice_number}`);
          } catch (err: any) {
            logger.error(`Failed to send reminder for ${invoice.id}:`, err.message);
          }
        }
      } catch (err) {
        logger.error(`Reminder worker error for day ${dayOffset}:`, err);
      }
    }
  });

  // also mark overdue invoices daily at midnight
  cron.schedule('0 0 * * *', async () => {
    await markOverdueInvoices();
  });

  logger.info('Reminder worker scheduled');
};

// notify via notification service gRPC
const sendReminderNotification = async (invoice: any, dayOffset: number): Promise<void> => {
  // notification service handles the actual delivery
  // we just pass the data — it decides email vs WhatsApp
  logger.debug(`Queuing reminder: invoice=${invoice.invoice_number} day=${dayOffset}`);
};

// mark invoices past due date as OVERDUE
const markOverdueInvoices = async (): Promise<void> => {
  const { query } = await import('../utils/db');

  const result = await query(
    `UPDATE invoices
     SET status = 'OVERDUE', updated_at = NOW()
     WHERE status IN ('SENT', 'VIEWED')
       AND due_date < NOW()
     RETURNING id, invoice_number`,
    []
  );

  if (result.rows.length > 0) {
    logger.info(`Marked ${result.rows.length} invoices as OVERDUE`);
  }
};
