import * as XLSX from "xlsx";
import type { Product, ProductVariant, SharedBusinessData } from "../types/data";
import { calculateReconciliationSummary } from "../domain/settlement";
import { calculateCourierFeeVariances } from "../domain/courierFees";
import {
  buildCustomerLedger,
  buildSupplierLedger,
  buildReceivablesAging,
  buildPayablesAging,
  AGING_BUCKETS,
  AGING_LABELS,
  supplierBillOutstanding,
  invoiceOutstanding,
} from "../domain/khata";
import { calculateSkuProfitability } from "../domain/skuProfitability";
import { buildCashFlowForecast } from "../domain/cashFlow";

/**
 * Professional CSV/XLSX export definitions for KAROBAR IQ.
 *
 * Exports are read-only projections of the shared snapshot. Column names follow
 * IMPORT_FORMATS.md and DATA_DICTIONARY.md. Every cell value is passed through
 * formula-injection protection before it is written to CSV/XLSX.
 */

export type ExportReportId =
  | "orders"
  | "invoices"
  | "customers"
  | "suppliers"
  | "receivables_aging"
  | "payables_aging"
  | "settlement_discrepancies"
  | "courier_fee_variance"
  | "expenses"
  | "product_profitability"
  | "inventory"
  | "stock_movements"
  | "purchase_orders"
  | "goods_receipts"
  | "landed_costs"
  | "purchase_returns"
  | "fx"
  | "audit_history"
  | "workspace_backup";

export interface ExportReportMeta {
  id: ExportReportId;
  label: string;
  description: string;
  /** True when the report supports date-range filtering. */
  supportsDate: boolean;
  supportsCurrency: boolean;
  supportsStatus: boolean;
  supportsCustomer: boolean;
  supportsSupplier: boolean;
  supportsProduct: boolean;
  supportsCourier: boolean;
}

export interface ExportFilters {
  fromDate?: string;
  toDate?: string;
  currency?: string;
  status?: string;
  customerId?: string;
  supplierId?: string;
  productId?: string;
  courierName?: string;
}

export const EXPORT_REPORTS: ExportReportMeta[] = [
  {
    id: "orders",
    label: "Orders",
    description: "Orders with status, totals and expected settlement.",
    supportsDate: true,
    supportsCurrency: true,
    supportsStatus: true,
    supportsCustomer: true,
    supportsSupplier: false,
    supportsProduct: true,
    supportsCourier: true,
  },
  {
    id: "invoices",
    label: "Invoices",
    description: "Invoices with totals and paid amounts.",
    supportsDate: true,
    supportsCurrency: true,
    supportsStatus: true,
    supportsCustomer: true,
    supportsSupplier: false,
    supportsProduct: false,
    supportsCourier: false,
  },
  {
    id: "customers",
    label: "Customer ledgers",
    description: "Customer Khata entries with running balance.",
    supportsDate: true,
    supportsCurrency: true,
    supportsStatus: false,
    supportsCustomer: true,
    supportsSupplier: false,
    supportsProduct: false,
    supportsCourier: false,
  },
  {
    id: "suppliers",
    label: "Supplier ledgers",
    description: "Supplier Khata entries with running balance.",
    supportsDate: true,
    supportsCurrency: true,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: true,
    supportsProduct: false,
    supportsCourier: false,
  },
  {
    id: "receivables_aging",
    label: "Receivables aging",
    description: "Outstanding customer balances by aging bucket.",
    supportsDate: false,
    supportsCurrency: true,
    supportsStatus: false,
    supportsCustomer: true,
    supportsSupplier: false,
    supportsProduct: false,
    supportsCourier: false,
  },
  {
    id: "payables_aging",
    label: "Payables aging",
    description: "Outstanding supplier balances by aging bucket.",
    supportsDate: false,
    supportsCurrency: true,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: true,
    supportsProduct: false,
    supportsCourier: false,
  },
  {
    id: "settlement_discrepancies",
    label: "Settlement discrepancies",
    description: "Open reconciliation issues.",
    supportsDate: false,
    supportsCurrency: true,
    supportsStatus: true,
    supportsCustomer: false,
    supportsSupplier: false,
    supportsProduct: false,
    supportsCourier: true,
  },
  {
    id: "courier_fee_variance",
    label: "Courier fee variance",
    description: "Expected vs actual courier fees per order.",
    supportsDate: true,
    supportsCurrency: true,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: false,
    supportsProduct: false,
    supportsCourier: true,
  },
  {
    id: "expenses",
    label: "Expenses",
    description: "Expense records.",
    supportsDate: true,
    supportsCurrency: true,
    supportsStatus: true,
    supportsCustomer: false,
    supportsSupplier: false,
    supportsProduct: false,
    supportsCourier: false,
  },
  {
    id: "product_profitability",
    label: "Product profitability",
    description: "SKU landed cost, contribution, margin and return rate.",
    supportsDate: false,
    supportsCurrency: true,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: false,
    supportsProduct: true,
    supportsCourier: false,
  },
  {
    id: "inventory",
    label: "Inventory",
    description: "Products with current stock levels and costs.",
    supportsDate: false,
    supportsCurrency: true,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: false,
    supportsProduct: true,
    supportsCourier: false,
  },
  {
    id: "stock_movements",
    label: "Stock movements",
    description: "Reservation, dispatch, return and adjustment movements.",
    supportsDate: true,
    supportsCurrency: false,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: false,
    supportsProduct: true,
    supportsCourier: false,
  },
  {
    id: "purchase_orders",
    label: "Purchase orders",
    description: "Purchase-order quantities, expected costs and receipt status.",
    supportsDate: true,
    supportsCurrency: true,
    supportsStatus: true,
    supportsCustomer: false,
    supportsSupplier: true,
    supportsProduct: true,
    supportsCourier: false,
  },
  {
    id: "goods_receipts",
    label: "Goods receipts",
    description: "Received sellable and damaged units by variant and location.",
    supportsDate: true,
    supportsCurrency: false,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: true,
    supportsProduct: true,
    supportsCourier: false,
  },
  {
    id: "landed_costs",
    label: "Landed-cost allocations",
    description: "Freight, customs and other costs allocated to received lines.",
    supportsDate: true,
    supportsCurrency: true,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: true,
    supportsProduct: true,
    supportsCourier: false,
  },
  {
    id: "purchase_returns",
    label: "Purchase returns",
    description: "Supplier return quantities, stock movements and payable credits.",
    supportsDate: true,
    supportsCurrency: true,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: true,
    supportsProduct: true,
    supportsCourier: false,
  },
  {
    id: "fx",
    label: "FXTRACE",
    description:
      "Foreign invoices, payouts, bank credits and benchmark comparison.",
    supportsDate: true,
    supportsCurrency: true,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: false,
    supportsProduct: false,
    supportsCourier: false,
  },
  {
    id: "audit_history",
    label: "Audit history",
    description: "Matching and correction audit trail.",
    supportsDate: true,
    supportsCurrency: false,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: false,
    supportsProduct: false,
    supportsCourier: false,
  },
  {
    id: "workspace_backup",
    label: "Workspace backup (JSON)",
    description: "Full validated JSON snapshot of the workspace.",
    supportsDate: false,
    supportsCurrency: false,
    supportsStatus: false,
    supportsCustomer: false,
    supportsSupplier: false,
    supportsProduct: false,
    supportsCourier: false,
  },
];

export interface ExportTable {
  columns: string[];
  rows: Array<Record<string, string | number | null>>;
  /** Report summary counts shown before download. */
  summary: string;
  rowCount: number;
}

// --- Formula injection protection --------------------------------------------

/** Characters that a spreadsheet may treat as the start of a formula. */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function protectFormulaValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (FORMULA_PREFIX.test(text)) return `'${text}`;
  return text;
}

function minorToAmount(minor: number | null | undefined): string | number {
  if (minor === null || minor === undefined || !Number.isFinite(minor))
    return "";
  return (minor / 100).toFixed(2);
}

function inDateRange(
  date: string | undefined,
  filters: ExportFilters,
): boolean {
  if (!date) return true;
  if (filters.fromDate && date < filters.fromDate) return false;
  if (filters.toDate && date > filters.toDate) return false;
  return true;
}

function matchesCurrency(
  currency: string | undefined,
  filters: ExportFilters,
): boolean {
  if (!filters.currency) return true;
  return (currency ?? "").toUpperCase() === filters.currency.toUpperCase();
}

export function buildExportTable(
  data: SharedBusinessData,
  reportId: ExportReportId,
  filters: ExportFilters = {},
): ExportTable {
  switch (reportId) {
    case "orders": {
      const columns = [
        "order_id",
        "order_date",
        "customer_id",
        "status",
        "payment_method",
        "currency",
        "gross_total",
        "discount",
        "shipping",
        "expected_courier_fee",
        "expected_net_settlement",
        "tracking_number",
        "courier_partner",
        "dispatch_date",
      ];
      const orderMatchesProduct = (orderId: string) =>
        !filters.productId ||
        data.orderItems.some(
          (item) =>
            item.orderId === orderId && item.productId === filters.productId,
        );
      const rows = data.orders
        .filter(
          (order) =>
            inDateRange(order.orderDate, filters) &&
            matchesCurrency(order.currency, filters) &&
            (!filters.status || order.status === filters.status || order.fulfilmentStatus === filters.status) &&
            (!filters.customerId || order.customerId === filters.customerId) &&
            (!filters.courierName ||
              order.courierPartner === filters.courierName) &&
            orderMatchesProduct(order.id),
        )
        .map((order) => ({
          order_id: protectFormulaValue(order.id),
          order_date: order.orderDate,
          customer_id: order.customerId ?? "",
          status: order.status,
          payment_method: order.paymentMethod,
          currency: order.currency,
          gross_total: minorToAmount(order.grossTotalMinor),
          discount: minorToAmount(order.discountMinor),
          shipping: minorToAmount(order.shippingMinor),
          expected_courier_fee: minorToAmount(order.expectedCourierFeeMinor),
          expected_net_settlement: minorToAmount(
            order.expectedNetSettlementMinor,
          ),
          tracking_number: protectFormulaValue(order.trackingNumber ?? ""),
          courier_partner: protectFormulaValue(order.courierPartner ?? ""),
          dispatch_date: order.dispatchDate ?? "",
        }));
      const total = data.orders
        .filter((order) => inDateRange(order.orderDate, filters))
        .reduce((sum, order) => sum + order.grossTotalMinor, 0);
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} orders · gross total PKR ${(total / 100).toFixed(2)}`,
      };
    }
    case "invoices": {
      const columns = [
        "invoice_id",
        "invoice_number",
        "order_id",
        "customer_id",
        "issue_date",
        "due_date",
        "status",
        "currency",
        "discount",
        "shipping",
        "manual_tax",
        "total",
        "paid",
        "outstanding",
      ];
      const rows = data.invoices
        .filter(
          (invoice) =>
            inDateRange(invoice.issueDate, filters) &&
            matchesCurrency(invoice.currency, filters) &&
            (!filters.status || invoice.status === filters.status) &&
            (!filters.customerId || invoice.customerId === filters.customerId),
        )
        .map((invoice) => ({
          invoice_id: protectFormulaValue(invoice.id),
          invoice_number: protectFormulaValue(invoice.invoiceNumber),
          order_id: protectFormulaValue(invoice.orderId ?? ""),
          customer_id: protectFormulaValue(invoice.customerId ?? ""),
          issue_date: invoice.issueDate,
          due_date: invoice.dueDate ?? "",
          status: invoice.status,
          currency: invoice.currency,
          discount: minorToAmount(invoice.discountMinor),
          shipping: minorToAmount(invoice.shippingMinor),
          manual_tax: minorToAmount(invoice.manualTaxMinor),
          total: minorToAmount(invoice.totalMinor),
          paid: minorToAmount(invoice.paidMinor),
          outstanding: minorToAmount(invoiceOutstanding(invoice)),
        }));
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} invoices`,
      };
    }
    case "customers": {
      const columns = [
        "customer_id",
        "customer_name",
        "date",
        "type",
        "description",
        "amount",
        "running_balance",
        "status",
      ];
      const customerIds = filters.customerId
        ? [filters.customerId]
        : data.customers.map((customer) => customer.id);
      const rows: Array<Record<string, string | number | null>> = [];
      for (const customerId of customerIds) {
        const ledger = buildCustomerLedger(data, customerId);
        if (!ledger) continue;
        for (const entry of ledger.entries) {
          if (!inDateRange(entry.date, filters)) continue;
          rows.push({
            customer_id: protectFormulaValue(ledger.customer.id),
            customer_name: protectFormulaValue(ledger.customer.displayName),
            date: entry.date,
            type: entry.type,
            description: protectFormulaValue(entry.description),
            amount: minorToAmount(entry.amountMinor),
            running_balance: minorToAmount(entry.runningBalanceMinor),
            status: entry.status ? AGING_LABELS[entry.status] : "",
          });
        }
      }
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} ledger entries across ${customerIds.length} customer(s)`,
      };
    }
    case "suppliers": {
      const columns = [
        "supplier_id",
        "supplier_name",
        "date",
        "type",
        "description",
        "amount",
        "running_balance",
        "status",
      ];
      const supplierIds = filters.supplierId
        ? [filters.supplierId]
        : data.suppliers.map((supplier) => supplier.id);
      const rows: Array<Record<string, string | number | null>> = [];
      for (const supplierId of supplierIds) {
        const ledger = buildSupplierLedger(data, supplierId);
        if (!ledger) continue;
        for (const entry of ledger.entries) {
          if (!inDateRange(entry.date, filters)) continue;
          rows.push({
            supplier_id: protectFormulaValue(ledger.supplier.id),
            supplier_name: protectFormulaValue(ledger.supplier.name),
            date: entry.date,
            type: entry.type,
            description: protectFormulaValue(entry.description),
            amount: minorToAmount(entry.amountMinor),
            running_balance: minorToAmount(entry.runningBalanceMinor),
            status: entry.status ? AGING_LABELS[entry.status] : "",
          });
        }
      }
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} ledger entries across ${supplierIds.length} supplier(s)`,
      };
    }
    case "receivables_aging":
    case "payables_aging": {
      const isReceivable = reportId === "receivables_aging";
      const report = isReceivable
        ? buildReceivablesAging(data)
        : buildPayablesAging(data);
      const columns = [
        "bucket",
        "target_id",
        "label",
        "due_date",
        "outstanding",
        "overdue_days",
      ];
      const rows = AGING_BUCKETS.flatMap((bucket) =>
        report.buckets[bucket].rows.map((row) => ({
          bucket: AGING_LABELS[bucket],
          target_id: protectFormulaValue(row.targetId),
          label: protectFormulaValue(row.label),
          due_date: row.dueDate ?? "",
          outstanding: minorToAmount(row.outstandingMinor),
          overdue_days: row.overdueDays,
        })),
      );
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${isReceivable ? "Receivables" : "Payables"} aging · ${rows.length} outstanding item(s)`,
      };
    }
    case "settlement_discrepancies": {
      const columns = [
        "issue_id",
        "type",
        "stage",
        "status",
        "order_id",
        "bank_transaction_id",
        "courier_settlement_line_id",
        "amount",
        "currency",
        "explanation",
      ];
      const rows = data.reconciliationIssues
        .filter(
          (issue) =>
            (!filters.status || issue.status === filters.status) &&
            matchesCurrency(issue.currency, filters),
        )
        .map((issue) => ({
          issue_id: protectFormulaValue(issue.id),
          type: issue.type,
          stage: issue.stage,
          status: issue.status,
          order_id: protectFormulaValue(issue.orderId ?? ""),
          bank_transaction_id: protectFormulaValue(
            issue.bankTransactionId ?? "",
          ),
          courier_settlement_line_id: protectFormulaValue(
            issue.courierSettlementLineId ?? "",
          ),
          amount: minorToAmount(issue.amountMinor),
          currency: issue.currency,
          explanation: protectFormulaValue(issue.explanation),
        }));
      const summary = calculateReconciliationSummary(data);
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} issue(s) · total difference PKR ${(summary.totalDifferenceMinor / 100).toFixed(2)}`,
      };
    }
    case "courier_fee_variance": {
      const columns = [
        "order_id",
        "courier_name",
        "order_date",
        "expected_fee",
        "actual_fee",
        "difference",
        "difference_percent",
        "return_fee_expected",
        "return_fee_actual",
        "return_variance",
        "explanation",
      ];
      const rows = calculateCourierFeeVariances(data)
        .filter(
          (entry) =>
            inDateRange(entry.orderDate, filters) &&
            (!filters.courierName || entry.courierName === filters.courierName),
        )
        .map((entry) => ({
          order_id: protectFormulaValue(entry.orderId),
          courier_name: protectFormulaValue(entry.courierName),
          order_date: entry.orderDate,
          expected_fee: minorToAmount(entry.expectedFeeMinor),
          actual_fee: minorToAmount(entry.actualFeeMinor),
          difference: minorToAmount(entry.differenceMinor),
          difference_percent:
            entry.differencePercent === null
              ? ""
              : entry.differencePercent.toFixed(2),
          return_fee_expected: minorToAmount(entry.returnFeeExpectedMinor),
          return_fee_actual: minorToAmount(entry.returnFeeActualMinor),
          return_variance: minorToAmount(entry.returnVarianceMinor),
          explanation: protectFormulaValue(entry.explanation),
        }));
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} order(s) with courier fee variance`,
      };
    }
    case "expenses": {
      const columns = [
        "expense_id",
        "date",
        "category",
        "description",
        "amount",
        "currency",
        "recurrence",
        "status",
        "provenance",
      ];
      const rows = data.expenses
        .filter(
          (expense) =>
            inDateRange(expense.date, filters) &&
            matchesCurrency(expense.currency, filters) &&
            (!filters.status || expense.status === filters.status),
        )
        .map((expense) => ({
          expense_id: protectFormulaValue(expense.id),
          date: expense.date,
          category: expense.category,
          description: protectFormulaValue(expense.description),
          amount: minorToAmount(expense.amountMinor),
          currency: expense.currency,
          recurrence: expense.recurrence ?? "",
          status: expense.status,
          provenance: expense.provenance,
        }));
      const total = data.expenses
        .filter((expense) => inDateRange(expense.date, filters))
        .reduce((sum, expense) => sum + expense.amountMinor, 0);
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} expenses · total PKR ${(total / 100).toFixed(2)}`,
      };
    }
    case "product_profitability": {
      const columns = [
        "sku",
        "product_name",
        "selling_price",
        "landed_cost",
        "fees",
        "return_cost",
        "net_contribution",
        "contribution_margin_percent",
        "gross_margin_percent",
        "sales_quantity",
        "return_rate_percent",
        "total_contribution",
        "cost_source",
      ];
      const result = calculateSkuProfitability(data);
      const rows = result.rows
        .filter(
          (row) => !filters.productId || row.productId === filters.productId,
        )
        .map((row) => ({
          sku: protectFormulaValue(row.sku),
          product_name: protectFormulaValue(row.name),
          selling_price: minorToAmount(row.effectiveSellingPriceMinor),
          landed_cost: minorToAmount(row.landedCostMinor),
          fees: minorToAmount(row.courierAndPaymentFeesMinor),
          return_cost: minorToAmount(row.returnCostAllocatedMinor),
          net_contribution: minorToAmount(row.netContributionMinor),
          contribution_margin_percent:
            row.contributionMarginPercent === null
              ? ""
              : row.contributionMarginPercent.toFixed(2),
          gross_margin_percent:
            row.grossMarginPercent === null
              ? ""
              : row.grossMarginPercent.toFixed(2),
          sales_quantity: row.salesQuantity,
          return_rate_percent:
            row.actualReturnRatePercent === null
              ? `${row.estimatedReturnRatePercent.toFixed(0)} (assumed)`
              : row.actualReturnRatePercent.toFixed(2),
          total_contribution: minorToAmount(row.totalContributionMinor),
          cost_source: row.costSource,
        }));
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} SKU(s) · cost method ${result.inventoryCostMethod}`,
      };
    }
    case "inventory": {
      const columns = [
        "product_id",
        "parent_product_name",
        "variant_name",
        "sku",
        "barcode",
        "category",
        "brand",
        "active",
        "selling_price",
        "purchase_cost",
        "packaging_cost",
        "delivery_cost",
        "other_variable_cost",
        "total_variable_cost",
        "opening_stock",
        "physical_stock",
        "reserved_stock",
        "reorder_level",
        "location_balances",
        "currency",
      ];
      const variantRows: Array<{ product: Product; variant: ProductVariant | null }> = data.products.flatMap<{ product: Product; variant: ProductVariant | null }>((product) => {
        const familyVariants = (data.productVariants ?? []).filter((variant) => variant.productId === product.id)
        return familyVariants.length
          ? familyVariants.map((variant) => ({ product, variant }))
          : [{ product, variant: null }]
      })
      const rows = variantRows
        .filter(({ product }) => !filters.productId || product.id === filters.productId)
        .map(({ product, variant }) => {
          const balances = variant
            ? (data.stockBalances ?? []).filter((balance) => balance.variantId === variant.id)
            : []
          const purchaseCost = variant?.purchaseCostMinor ?? product.purchaseCostMinor
          const packagingCost = variant?.packagingCostMinor ?? product.packagingCostMinor
          const deliveryCost = variant?.deliveryCostMinor ?? product.deliveryCostMinor
          const otherVariableCost = variant?.otherVariableCostMinor ?? product.otherVariableCostMinor
          return {
            product_id: protectFormulaValue(product.id),
            parent_product_name: protectFormulaValue(product.name),
            variant_name: protectFormulaValue(variant?.displayName ?? ""),
            sku: protectFormulaValue(variant?.sku ?? product.sku),
            barcode: protectFormulaValue(variant?.barcode ?? ""),
            category: protectFormulaValue(product.category ?? ""),
            brand: protectFormulaValue(product.brand ?? ""),
            active: (variant?.active ?? product.active) ? "yes" : "no",
            selling_price: minorToAmount(variant?.sellingPriceMinor ?? product.sellingPriceMinor),
            purchase_cost: minorToAmount(purchaseCost),
            packaging_cost: minorToAmount(packagingCost),
            delivery_cost: minorToAmount(deliveryCost),
            other_variable_cost: minorToAmount(otherVariableCost),
            total_variable_cost: minorToAmount(purchaseCost + packagingCost + deliveryCost + otherVariableCost),
            opening_stock: variant ? null : product.openingStock,
            physical_stock: variant?.physicalStock ?? product.physicalStock,
            reserved_stock: variant?.reservedStock ?? product.reservedStock,
            reorder_level: variant?.reorderLevel ?? product.reorderLevel,
            location_balances: balances.map((balance) => {
              const locationName = data.locations?.find((location) => location.id === balance.locationId)?.name ?? balance.locationId
              return `${protectFormulaValue(locationName)}: ${balance.onHand} on hand, ${balance.reserved} reserved, ${balance.incoming} incoming`
            }).join("; "),
            currency: variant?.currency ?? product.currency,
          }
        })
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} variant or legacy product row(s)`,
      };
    }
    case "stock_movements": {
      const columns = [
        "movement_id",
        "product_id",
        "sku",
        "kind",
        "quantity",
        "occurred_at",
        "source_key",
        "note",
      ];
      const productById = new Map(
        data.products.map((product) => [product.id, product]),
      );
      const variantById = new Map((data.productVariants ?? []).map((variant) => [variant.id, variant]));
      const rows = data.stockMovements
        .filter(
          (movement) =>
            (!filters.productId || movement.productId === filters.productId) &&
            inDateRange(movement.occurredAt.slice(0, 10), filters),
        )
        .map((movement) => ({
          movement_id: protectFormulaValue(movement.id),
          product_id: protectFormulaValue(movement.productId),
          sku: protectFormulaValue(
            variantById.get(movement.variantId ?? "")?.sku ?? productById.get(movement.productId)?.sku ?? "",
          ),
          kind: movement.kind,
          quantity: movement.quantity,
          occurred_at: movement.occurredAt.slice(0, 10),
          source_key: protectFormulaValue(movement.sourceKey),
          note: protectFormulaValue(movement.note),
        }));
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} stock movement(s)`,
      };
    }
    case "purchase_orders": {
      const columns = ["po_number", "supplier", "order_date", "expected_date", "status", "location", "sku", "variant", "ordered_qty", "received_qty", "unit_cost", "discount", "expected_shipping", "expected_other_cost", "currency"]
      const lineRecords = data.purchaseOrderLines ?? []
      const rows = (data.purchaseOrders ?? [])
        .filter((po) =>
          (!filters.supplierId || po.supplierId === filters.supplierId) &&
          (!filters.status || po.status === filters.status) &&
          inDateRange(po.orderDate, filters),
        )
        .flatMap((po) => lineRecords.filter((line) => line.purchaseOrderId === po.id && (!filters.productId || line.productId === filters.productId)).map((line) => {
          const variant = data.productVariants?.find((item) => item.id === line.variantId)
          return {
            po_number: protectFormulaValue(po.poNumber),
            supplier: protectFormulaValue(data.suppliers.find((supplier) => supplier.id === po.supplierId)?.name ?? ""),
            order_date: po.orderDate,
            expected_date: po.expectedDate ?? "",
            status: po.status,
            location: protectFormulaValue(data.locations?.find((location) => location.id === po.locationId)?.name ?? ""),
            sku: protectFormulaValue(variant?.sku ?? ""),
            variant: protectFormulaValue(variant?.displayName ?? ""),
            ordered_qty: line.orderedQty,
            received_qty: line.receivedQty,
            unit_cost: minorToAmount(line.unitCostMinor),
            discount: minorToAmount(line.discountMinor),
            expected_shipping: minorToAmount(po.expectedShippingMinor),
            expected_other_cost: minorToAmount(po.expectedOtherCostMinor),
            currency: po.currency,
          }
        }))
      return { columns, rows, rowCount: rows.length, summary: `${rows.length} purchase-order line(s)` }
    }
    case "goods_receipts": {
      const columns = ["grn_number", "po_number", "supplier", "received_date", "location", "sku", "variant", "received_qty", "damaged_qty", "unit_cost", "allocated_landed_cost", "landed_unit_cost", "discrepancy_note"]
      const rows = (data.goodsReceiptLines ?? [])
        .filter((line) => !filters.productId || line.productId === filters.productId)
        .flatMap((line) => {
          const receipt = data.goodsReceipts?.find((item) => item.id === line.goodsReceiptId)
          if (!receipt || (filters.supplierId && receipt.supplierId !== filters.supplierId) || !inDateRange(receipt.receivedDate, filters)) return []
          const variant = data.productVariants?.find((item) => item.id === line.variantId)
          return [{
            grn_number: protectFormulaValue(receipt.grnNumber),
            po_number: protectFormulaValue(data.purchaseOrders?.find((po) => po.id === receipt.purchaseOrderId)?.poNumber ?? ""),
            supplier: protectFormulaValue(data.suppliers.find((supplier) => supplier.id === receipt.supplierId)?.name ?? ""),
            received_date: receipt.receivedDate,
            location: protectFormulaValue(data.locations?.find((location) => location.id === receipt.locationId)?.name ?? ""),
            sku: protectFormulaValue(variant?.sku ?? ""),
            variant: protectFormulaValue(variant?.displayName ?? ""),
            received_qty: line.receivedQty,
            damaged_qty: line.damagedQty,
            unit_cost: minorToAmount(line.unitCostMinor),
            allocated_landed_cost: minorToAmount(line.allocatedLandedCostMinor),
            landed_unit_cost: minorToAmount(line.landedUnitCostMinor),
            discrepancy_note: protectFormulaValue(line.discrepancyNote ?? ""),
          }]
        })
      return { columns, rows, rowCount: rows.length, summary: `${rows.length} goods-receipt line(s)` }
    }
    case "landed_costs": {
      const columns = ["source_key", "grn_number", "supplier", "category", "description", "amount", "currency", "allocation_method", "created_at"]
      const rows = (data.landedCostAllocations ?? [])
        .filter((allocation) => (!filters.supplierId || data.goodsReceipts?.find((receipt) => receipt.id === allocation.goodsReceiptId)?.supplierId === filters.supplierId) && inDateRange(allocation.createdAt.slice(0, 10), filters))
        .map((allocation) => {
          const receipt = data.goodsReceipts?.find((item) => item.id === allocation.goodsReceiptId)
          return {
            source_key: protectFormulaValue(allocation.sourceKey ?? allocation.id),
            grn_number: protectFormulaValue(receipt?.grnNumber ?? ""),
            supplier: protectFormulaValue(data.suppliers.find((supplier) => supplier.id === receipt?.supplierId)?.name ?? ""),
            category: allocation.category,
            description: protectFormulaValue(allocation.description),
            amount: minorToAmount(allocation.amountMinor),
            currency: allocation.currency,
            allocation_method: allocation.method,
            created_at: allocation.createdAt,
          }
        })
      return { columns, rows, rowCount: rows.length, summary: `${rows.length} landed-cost allocation(s)` }
    }
    case "purchase_returns": {
      const columns = ["return_date", "supplier", "sku", "quantity", "unit_cost", "credit", "reason", "grn_number", "po_number"]
      const rows = (data.purchaseReturns ?? [])
        .filter((purchaseReturn) => (!filters.supplierId || purchaseReturn.supplierId === filters.supplierId) && (!filters.productId || purchaseReturn.productId === filters.productId) && inDateRange(purchaseReturn.returnDate, filters))
        .map((purchaseReturn) => ({
          return_date: purchaseReturn.returnDate,
          supplier: protectFormulaValue(data.suppliers.find((supplier) => supplier.id === purchaseReturn.supplierId)?.name ?? ""),
          sku: protectFormulaValue(data.productVariants?.find((variant) => variant.id === purchaseReturn.variantId)?.sku ?? ""),
          quantity: purchaseReturn.quantity,
          unit_cost: minorToAmount(purchaseReturn.unitCostMinor),
          credit: minorToAmount(purchaseReturn.totalCreditMinor),
          reason: protectFormulaValue(purchaseReturn.reason),
          grn_number: protectFormulaValue(data.goodsReceipts?.find((receipt) => receipt.id === purchaseReturn.goodsReceiptId)?.grnNumber ?? ""),
          po_number: protectFormulaValue(data.purchaseOrders?.find((po) => po.id === purchaseReturn.purchaseOrderId)?.poNumber ?? ""),
        }))
      return { columns, rows, rowCount: rows.length, summary: `${rows.length} purchase return(s)` }
    }
    case "fx": {
      const columns = [
        "invoice_id",
        "reference",
        "invoice_date",
        "invoice_currency",
        "invoice_amount",
        "provider",
        "provider_fee",
        "total_foreign_fees",
        "net_payout",
        "applied_exchange_rate",
        "bank_credit_pkr",
        "bank_credit_date",
        "realized_rate",
        "benchmark_rate",
        "benchmark_date",
        "benchmark_value_pkr",
        "difference_vs_benchmark_pkr",
        "eprc_status",
      ];
      const rows = data.exportInvoices
        .filter(
          (invoice) =>
            inDateRange(invoice.invoiceDate, filters) &&
            matchesCurrency(invoice.invoiceCurrency, filters),
        )
        .map((invoice) => {
          const payout = data.fxPayouts.find(
            (record) => record.exportInvoiceId === invoice.id,
          );
          const totalForeignFees =
            invoice.providerFeeMinor +
            (invoice.platformFeeMinor ?? 0) +
            (invoice.transferFeeMinor ?? 0) +
            (invoice.conversionFeeMinor ?? 0) +
            (invoice.otherFeeMinor ?? 0);
          const prc = data.prcRecords.find(
            (record) => record.exportInvoiceId === invoice.id,
          );
          return {
            invoice_id: protectFormulaValue(invoice.id),
            reference: protectFormulaValue(invoice.reference),
            invoice_date: invoice.invoiceDate,
            invoice_currency: invoice.invoiceCurrency,
            invoice_amount: minorToAmount(invoice.invoiceAmountMinor),
            provider: protectFormulaValue(invoice.provider),
            provider_fee: minorToAmount(invoice.providerFeeMinor),
            total_foreign_fees: minorToAmount(totalForeignFees),
            net_payout: minorToAmount(invoice.netPayoutMinor),
            applied_exchange_rate:
              invoice.appliedExchangeRateMinorPerUnit === undefined
                ? ""
                : (invoice.appliedExchangeRateMinorPerUnit / 100).toFixed(2),
            bank_credit_pkr: minorToAmount(payout?.bankCreditMinor),
            bank_credit_date: payout?.receivedAt ?? "",
            realized_rate:
              payout?.realizedRateMinorPerUnit === undefined
                ? ""
                : (payout.realizedRateMinorPerUnit / 100).toFixed(2),
            benchmark_rate:
              payout?.benchmarkRateMinorPerUnit === undefined
                ? ""
                : (payout.benchmarkRateMinorPerUnit / 100).toFixed(2),
            benchmark_date: payout?.benchmarkRateDate ?? "",
            benchmark_value_pkr: minorToAmount(payout?.benchmarkValueMinor),
            difference_vs_benchmark_pkr: minorToAmount(
              payout?.differenceAgainstBenchmarkMinor,
            ),
            eprc_status: prc?.status ?? "",
          };
        });
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} FX invoice(s)`,
      };
    }
    case "audit_history": {
      const columns = [
        "audit_id",
        "created_at",
        "actor",
        "action",
        "rule",
        "allocation_id",
        "order_id",
        "reason",
        "previous_value",
        "new_value",
      ];
      const rows = data.matchAuditLog
        .filter((entry) => inDateRange(entry.createdAt.slice(0, 10), filters))
        .map((entry) => ({
          audit_id: protectFormulaValue(entry.id),
          created_at: entry.createdAt.slice(0, 19).replace("T", " "),
          actor: entry.actor,
          action: entry.action,
          rule: entry.rule ?? "",
          allocation_id: protectFormulaValue(entry.allocationId ?? ""),
          order_id: protectFormulaValue(entry.orderId ?? ""),
          reason: protectFormulaValue(entry.reason ?? ""),
          previous_value: protectFormulaValue(
            entry.previousValue ? JSON.stringify(entry.previousValue) : "",
          ),
          new_value: protectFormulaValue(
            entry.newValue ? JSON.stringify(entry.newValue) : "",
          ),
        }));
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `${rows.length} audit entr${rows.length === 1 ? "y" : "ies"}`,
      };
    }
    case "workspace_backup": {
      const columns = ["store", "record_count"];
      const stores: Array<[string, unknown[]]> = [
        ["businessProfiles", data.businessProfiles],
        ["customers", data.customers],
        ["products", data.products],
        ["orders", data.orders],
        ["orderItems", data.orderItems],
        ["invoices", data.invoices],
        ["invoiceLines", data.invoiceLines],
        ["paymentRecords", data.paymentRecords],
        ["stockMovements", data.stockMovements],
        ["courierSettlementLines", data.courierSettlementLines],
        ["settlementBatches", data.settlementBatches],
        ["bankTransactions", data.bankTransactions],
        ["bankAllocations", data.bankAllocations],
        ["expenses", data.expenses],
        ["financialObligations", data.financialObligations],
        ["exportInvoices", data.exportInvoices],
        ["fxPayouts", data.fxPayouts],
        ["fxPayoutAllocations", data.fxPayoutAllocations],
        ["prcRecords", data.prcRecords],
        ["evidenceDocuments", data.evidenceDocuments],
        ["importBatches", data.importBatches],
        ["reconciliationIssues", data.reconciliationIssues],
        ["courierPartners", data.courierPartners],
        ["courierRateCards", data.courierRateCards],
        ["matchAuditLog", data.matchAuditLog],
        ["sourceDocuments", data.sourceDocuments],
        ["documentBlobs", data.documentBlobs],
        ["suppliers", data.suppliers],
        ["supplierBills", data.supplierBills],
        ["paymentAllocations", data.paymentAllocations],
        ["ledgerAdjustments", data.ledgerAdjustments],
        ["recurringObligations", data.recurringObligations],
        ["profitabilityPlans", data.profitabilityPlans],
        ["cashFlowScenarios", data.cashFlowScenarios],
      ];
      const rows = stores.map(([store, records]) => ({
        store,
        record_count: records.length,
      }));
      const totalRecords = stores.reduce(
        (sum, [, records]) => sum + records.length,
        0,
      );
      return {
        columns,
        rows,
        rowCount: rows.length,
        summary: `Backup summary · ${totalRecords} records across ${stores.length} stores`,
      };
    }
    default:
      return { columns: [], rows: [], rowCount: 0, summary: "Empty report" };
  }
}

/** Converts a table to CSV text with formula-injection protection applied to every cell. */
export function tableToCsv(table: ExportTable): string {
  const escapeCell = (value: string | number | null | undefined) => {
    const safe = protectFormulaValue(value);
    if (/[",\r\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
    return safe;
  };
  const header = table.columns.map(escapeCell).join(",");
  const body = table.rows.map((row) =>
    table.columns.map((column) => escapeCell(row[column])).join(","),
  );
  return `${header}\r\n${body.join("\r\n")}${body.length ? "\r\n" : ""}`;
}

/** Converts a table to an XLSX ArrayBuffer (using SheetJS), with formula-safe text cells. */
export function tableToXlsx(table: ExportTable): ArrayBuffer {
  const aoa: Array<Array<string | number>> = [
    table.columns.map((column) => protectFormulaValue(column)),
  ];
  for (const row of table.rows) {
    aoa.push(
      table.columns.map((column) => {
        const value = row[column];
        return typeof value === "number" ? value : protectFormulaValue(value);
      }),
    );
  }
  const worksheet = XLSX.utils.aoa_to_sheet(aoa);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Export");
  return XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  }) as ArrayBuffer;
}

export function exportFileName(
  reportId: ExportReportId,
  extension: "csv" | "xlsx",
): string {
  const date = new Date().toISOString().slice(0, 10);
  return `karobar-iq-${reportId.replace(/_/g, "-")}-${date}.${extension}`;
}

/** Triggers a browser download of the given bytes (does not touch stored records). */
export function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Exports a report to CSV or XLSX. Read-only. */
export function downloadReport(
  data: SharedBusinessData,
  reportId: ExportReportId,
  format: "csv" | "xlsx",
  filters: ExportFilters = {},
): { rowCount: number; fileName: string } {
  const table = buildExportTable(data, reportId, filters);
  if (format === "csv") {
    const csv = tableToCsv(table);
    triggerDownload(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      exportFileName(reportId, "csv"),
    );
  } else {
    const xlsx = tableToXlsx(table);
    triggerDownload(
      new Blob([xlsx], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      exportFileName(reportId, "xlsx"),
    );
  }
  return {
    rowCount: table.rowCount,
    fileName: exportFileName(reportId, format),
  };
}

export type { SharedBusinessData };
export { buildCashFlowForecast, supplierBillOutstanding };
