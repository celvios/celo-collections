# celo-collections

Collections Service for Celo — automated payment reminders, aging reports, receivables dashboard, cash flow forecasting, and overdue escalation.

## Stack

Node.js · TypeScript · PostgreSQL · gRPC · node-cron

## What It Does

| RPC | Description |
|---|---|
| GetAgingReport | Outstanding invoices bucketed by 0-30, 31-60, 61-90, 90+ days |
| GetReceivablesDashboard | Total invoiced, collected, outstanding, overdue, collection rate |
| GetCashFlowForecast | Expected payments over next N days based on due dates |
| SendManualReminder | Trigger an ad-hoc reminder for a specific invoice |
| GetOverdueInvoices | Paginated list of overdue invoices with days overdue |

## Automated Reminders

Runs daily at 9am via cron:
- Day 3 before due date → first reminder
- Day 7 before due date → second reminder  
- Day 14 before due date → final reminder

Overdue marking runs at midnight — any unpaid invoice past due date moves to OVERDUE.

## Run

```bash
docker-compose up --build
```

## Author

Tolu King · Systems Architect & Blockchain Engineer
[LinkedIn](https://linkedin.com/in/toluking) · [Celvios Systems](https://github.com/celvios)
