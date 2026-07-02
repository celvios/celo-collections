-- tracks which reminders have been sent per invoice
CREATE TABLE IF NOT EXISTS reminder_logs (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id    UUID NOT NULL,
    reminder_type VARCHAR(50) NOT NULL,
    sent_at       TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(invoice_id, reminder_type)
);

CREATE INDEX IF NOT EXISTS idx_reminder_logs_invoice ON reminder_logs(invoice_id);
