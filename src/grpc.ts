import path from 'path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import * as CollectionsService from './services/collections';
import logger from './utils/logger';

const packageDef = protoLoader.loadSync(
  path.join(__dirname, '../proto/collections.proto'),
  { keepCase: true, longs: String, enums: String, defaults: true, oneofs: true }
);

const proto = grpc.loadPackageDefinition(packageDef) as any;

const handlers = {
  GetAgingReport: async (call: any, callback: any) => {
    try {
      const { business_id, currency } = call.request;
      const report = await CollectionsService.getAgingReport(business_id, currency);
      callback(null, {
        business_id,
        buckets:           report.buckets,
        total_outstanding: report.totalOutstanding,
        currency:          report.currency,
        generated_at:      new Date().toISOString(),
      });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  GetReceivablesDashboard: async (call: any, callback: any) => {
    try {
      const { business_id, currency } = call.request;
      const d = await CollectionsService.getReceivablesDashboard(business_id, currency);
      callback(null, {
        total_invoiced:    d.totalInvoiced,
        total_collected:   d.totalCollected,
        total_outstanding: d.totalOutstanding,
        total_overdue:     d.totalOverdue,
        collection_rate:   d.collectionRate,
        invoices_sent:     d.invoicesSent,
        invoices_paid:     d.invoicesPaid,
        invoices_overdue:  d.invoicesOverdue,
        currency:          d.currency,
      });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  GetCashFlowForecast: async (call: any, callback: any) => {
    try {
      const { business_id, days, currency } = call.request;
      const forecast = await CollectionsService.getCashFlowForecast(business_id, days || 30, currency);
      callback(null, {
        days: forecast.days.map((d: any) => ({
          date:            d.date,
          expected_amount: d.expectedAmount,
          invoice_count:   d.invoiceCount,
        })),
        total_expected: forecast.totalExpected,
        currency:       forecast.currency,
      });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  SendManualReminder: async (call: any, callback: any) => {
    try {
      const { invoice_id } = call.request;
      await CollectionsService.recordReminder(invoice_id, 'manual');
      callback(null, { success: true, message: 'Reminder queued' });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  GetOverdueInvoices: async (call: any, callback: any) => {
    try {
      const { business_id, limit, offset } = call.request;
      const result = await CollectionsService.getOverdueInvoices(business_id, limit || 20, offset || 0);
      callback(null, {
        invoices: result.invoices.map((inv: any) => ({
          id:             inv.id,
          invoice_number: inv.invoiceNumber,
          contact_name:   inv.contactName,
          amount:         inv.amount,
          currency:       inv.currency,
          due_date:       inv.dueDate?.toISOString?.() || inv.dueDate,
          days_overdue:   inv.daysOverdue,
        })),
        total: result.total,
      });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },
};

export const startGRPCServer = (port: string) => {
  const server = new grpc.Server();
  server.addService(proto.collections.CollectionsService.service, handlers);
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err, boundPort) => {
    if (err) { logger.error('Failed to start:', err); process.exit(1); }
    logger.info(`Collections gRPC server running on port ${boundPort}`);
  });
};
