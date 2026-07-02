import { query } from '../utils/db';
import logger from '../utils/logger';

// aging report — buckets outstanding invoices by how long they've been unpaid
export const getAgingReport = async (businessId: string, currency: string) => {
  const result = await query(
    `SELECT
       id, invoice_number, total, currency, due_date,
       CURRENT_DATE - due_date::date AS days_overdue
     FROM invoices
     WHERE business_id = $1
       AND status NOT IN ('PAID', 'CANCELLED')
       AND ($2 = '' OR currency = $2)
     ORDER BY due_date ASC`,
    [businessId, currency]
  );

  const invoices = result.rows;

  // group into standard aging buckets
  const buckets = [
    { label: 'Current',    min: null, max: 0,   invoices: [] as any[] },
    { label: '1-30 days',  min: 1,    max: 30,  invoices: [] as any[] },
    { label: '31-60 days', min: 31,   max: 60,  invoices: [] as any[] },
    { label: '61-90 days', min: 61,   max: 90,  invoices: [] as any[] },
    { label: '90+ days',   min: 91,   max: null, invoices: [] as any[] },
  ];

  for (const inv of invoices) {
    const days = parseInt(inv.days_overdue) || 0;
    for (const bucket of buckets) {
      const inMin = bucket.min === null || days >= bucket.min;
      const inMax = bucket.max === null || days <= bucket.max;
      if (inMin && inMax) {
        bucket.invoices.push(inv);
        break;
      }
    }
  }

  const totalOutstanding = invoices.reduce((sum: number, inv: any) => sum + parseFloat(inv.total), 0);

  return {
    buckets: buckets.map(b => ({
      label:    b.label,
      count:    b.invoices.length,
      amount:   b.invoices.reduce((sum, inv) => sum + parseFloat(inv.total), 0),
      currency: currency || 'NGN',
    })),
    totalOutstanding,
    currency: currency || 'NGN',
  };
};

// dashboard metrics — single view of collections health
export const getReceivablesDashboard = async (businessId: string, currency: string) => {
  const result = await query(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'SENT' OR status = 'VIEWED') AS invoices_sent,
       COUNT(*) FILTER (WHERE status = 'PAID') AS invoices_paid,
       COUNT(*) FILTER (WHERE status NOT IN ('PAID','CANCELLED') AND due_date < NOW()) AS invoices_overdue,
       COALESCE(SUM(total) FILTER (WHERE status != 'CANCELLED'), 0) AS total_invoiced,
       COALESCE(SUM(total) FILTER (WHERE status = 'PAID'), 0) AS total_collected,
       COALESCE(SUM(total) FILTER (WHERE status NOT IN ('PAID','CANCELLED')), 0) AS total_outstanding,
       COALESCE(SUM(total) FILTER (WHERE status NOT IN ('PAID','CANCELLED') AND due_date < NOW()), 0) AS total_overdue
     FROM invoices
     WHERE business_id = $1 AND ($2 = '' OR currency = $2)`,
    [businessId, currency]
  );

  const row = result.rows[0];
  const totalInvoiced  = parseFloat(row.total_invoiced) || 0;
  const totalCollected = parseFloat(row.total_collected) || 0;

  return {
    totalInvoiced,
    totalCollected,
    totalOutstanding: parseFloat(row.total_outstanding) || 0,
    totalOverdue:     parseFloat(row.total_overdue) || 0,
    collectionRate:   totalInvoiced > 0 ? (totalCollected / totalInvoiced) * 100 : 0,
    invoicesSent:     parseInt(row.invoices_sent) || 0,
    invoicesPaid:     parseInt(row.invoices_paid) || 0,
    invoicesOverdue:  parseInt(row.invoices_overdue) || 0,
    currency:         currency || 'NGN',
  };
};

// cash flow forecast — what's expected to come in over next N days
export const getCashFlowForecast = async (
  businessId: string,
  days:        number,
  currency:    string
) => {
  const result = await query(
    `SELECT
       due_date::date AS date,
       COUNT(*) AS invoice_count,
       SUM(total) AS expected_amount
     FROM invoices
     WHERE business_id = $1
       AND status NOT IN ('PAID', 'CANCELLED')
       AND due_date BETWEEN NOW() AND NOW() + ($2 || ' days')::interval
       AND ($3 = '' OR currency = $3)
     GROUP BY due_date::date
     ORDER BY due_date::date ASC`,
    [businessId, days, currency]
  );

  const forecastDays = result.rows.map((row: any) => ({
    date:           row.date,
    expectedAmount: parseFloat(row.expected_amount),
    invoiceCount:   parseInt(row.invoice_count),
  }));

  return {
    days:          forecastDays,
    totalExpected: forecastDays.reduce((sum, d) => sum + d.expectedAmount, 0),
    currency:      currency || 'NGN',
  };
};

// get overdue invoices with days overdue
export const getOverdueInvoices = async (
  businessId: string,
  limit:       number,
  offset:      number
) => {
  const result = await query(
    `SELECT
       i.id, i.invoice_number, i.total, i.currency, i.due_date,
       c.name AS contact_name,
       CURRENT_DATE - i.due_date::date AS days_overdue
     FROM invoices i
     JOIN contacts c ON c.id = i.contact_id
     WHERE i.business_id = $1
       AND i.status NOT IN ('PAID', 'CANCELLED')
       AND i.due_date < NOW()
     ORDER BY i.due_date ASC
     LIMIT $2 OFFSET $3`,
    [businessId, limit, offset]
  );

  const countResult = await query(
    `SELECT COUNT(*) AS total FROM invoices
     WHERE business_id=$1 AND status NOT IN ('PAID','CANCELLED') AND due_date < NOW()`,
    [businessId]
  );

  return {
    invoices: result.rows.map((row: any) => ({
      id:            row.id,
      invoiceNumber: row.invoice_number,
      contactName:   row.contact_name,
      amount:        parseFloat(row.total),
      currency:      row.currency,
      dueDate:       row.due_date,
      daysOverdue:   parseInt(row.days_overdue) || 0,
    })),
    total: parseInt(countResult.rows[0].total),
  };
};

// mark a reminder as sent
export const recordReminder = async (
  invoiceId:    string,
  reminderType: string
): Promise<void> => {
  await query(
    `INSERT INTO reminder_logs (id, invoice_id, reminder_type, sent_at)
     VALUES (gen_random_uuid(), $1, $2, NOW())
     ON CONFLICT (invoice_id, reminder_type) DO UPDATE SET sent_at = NOW()`,
    [invoiceId, reminderType]
  );
};

// get invoices that need a reminder today
export const getInvoicesDueForReminder = async (dayOffset: number) => {
  const result = await query(
    `SELECT i.id, i.business_id, i.invoice_number, i.total, i.currency,
            i.due_date, i.payment_link, c.name AS contact_name,
            c.email AS contact_email, c.phone AS contact_phone,
            b.business_name
     FROM invoices i
     JOIN contacts c ON c.id = i.contact_id
     JOIN businesses b ON b.id = i.business_id
     WHERE i.status IN ('SENT', 'VIEWED')
       AND i.due_date > NOW()
       AND DATE_PART('day', i.due_date - NOW()) = $1
       AND NOT EXISTS (
         SELECT 1 FROM reminder_logs rl
         WHERE rl.invoice_id = i.id AND rl.reminder_type = $2
       )`,
    [dayOffset, `day_${dayOffset}`]
  );

  return result.rows;
};
