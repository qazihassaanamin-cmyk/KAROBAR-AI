import { describe, expect, it } from "vitest";
import { createDemoBusinessData } from "../data/demoData";
import {
  EXPORT_REPORTS,
  buildExportTable,
  protectFormulaValue,
  tableToCsv,
  tableToXlsx,
} from "../services/exportService";


describe("export formula injection protection", () => {
  it("prefixes dangerous leading characters with an apostrophe", () => {
    expect(protectFormulaValue("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(protectFormulaValue("+1")).toBe("'+1");
    expect(protectFormulaValue("-1")).toBe("'-1");
    expect(protectFormulaValue("@cmd")).toBe("'@cmd");
    expect(protectFormulaValue(" \t=HYPERLINK(\"x\")")).toBe("' \t=HYPERLINK(\"x\")");
    expect(protectFormulaValue("normal text")).toBe("normal text");
    expect(protectFormulaValue(123)).toBe("123");
    expect(protectFormulaValue(null)).toBe("");
  });

  it("neutralises formula cells in CSV and XLSX output", async () => {
    const data = createDemoBusinessData();
    data.customers[0].displayName = '=HYPERLINK("http://evil")';
    data.customers[0].openingBalanceMinor = 10000;
    const table = buildExportTable(data, "customers");
    const csv = tableToCsv(table);
    expect(csv).not.toContain(",=HYPERLINK");
    expect(csv).toContain("'=HYPERLINK");
    const xlsx = tableToXlsx(table);
    expect(xlsx.byteLength).toBeGreaterThan(0);
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(xlsx, { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 });
    expect(rows[1]?.[1]).toBe("'=HYPERLINK(\"http://evil\")");
  });
});

describe("export reports build from real records", () => {
  const data = createDemoBusinessData();

  it("exports orders with totals and matches interface calculations", () => {
    const table = buildExportTable(data, "orders");
    expect(table.rowCount).toBe(data.orders.length);
    expect(table.columns).toContain("order_id");
    expect(table.columns).toContain("expected_net_settlement");
    const first = table.rows[0];
    expect(first.order_id).toBe("O-101");
    expect(first.gross_total).toBe("5000.00");
    expect(table.summary).toContain("PKR 15500.00");
  });

  it("exports invoices, aging, discrepancies, expenses, profitability, inventory, stock, fx, audit and backup", () => {
    expect(buildExportTable(data, "invoices").rowCount).toBe(
      data.invoices.length,
    );
    expect(buildExportTable(data, "settlement_discrepancies").rowCount).toBe(
      data.reconciliationIssues.length,
    );
    expect(buildExportTable(data, "expenses").rowCount).toBe(
      data.expenses.length,
    );
    expect(buildExportTable(data, "inventory").rowCount).toBe(
      data.products.length,
    );
    expect(buildExportTable(data, "stock_movements").rowCount).toBe(
      data.stockMovements.length,
    );
    expect(buildExportTable(data, "fx").rowCount).toBe(
      data.exportInvoices.length,
    );
    expect(buildExportTable(data, "product_profitability").rowCount).toBe(
      data.products.length,
    );
    const backup = buildExportTable(data, "workspace_backup");
    expect(backup.rowCount).toBeGreaterThan(20);
    expect(
      backup.rows.find((row) => row.store === "businessProfiles")?.record_count,
    ).toBe(1);
    // Receivables/payables aging exist and return column shapes even when empty.
    expect(buildExportTable(data, "receivables_aging").columns).toEqual([
      "bucket",
      "target_id",
      "party_id",
      "label",
      "due_date",
      "outstanding",
      "currency",
      "overdue_days",
    ]);
    expect(buildExportTable(data, "payables_aging").rowCount).toBe(0);
  });

  it("handles every report id without throwing", () => {
    for (const report of EXPORT_REPORTS) {
      const table = buildExportTable(data, report.id);
      expect(Array.isArray(table.columns)).toBe(true);
      expect(table.columns.length).toBeGreaterThan(0);
      expect(table.rowCount).toBe(table.rows.length);
    }
  });
});

describe("export filters", () => {
  const data = createDemoBusinessData();

  it("filters orders by status, date range, currency and customer", () => {
    expect(
      buildExportTable(data, "orders", { status: "dispatched" }).rowCount,
    ).toBe(3);
    expect(buildExportTable(data, "orders", { status: "draft" }).rowCount).toBe(
      0,
    );
    expect(
      buildExportTable(data, "orders", { fromDate: "2026-12-18" }).rowCount,
    ).toBe(0);
    expect(
      buildExportTable(data, "orders", { toDate: "2026-12-17" }).rowCount,
    ).toBe(3);
    expect(buildExportTable(data, "orders", { currency: "USD" }).rowCount).toBe(
      0,
    );
    expect(buildExportTable(data, "orders", { currency: "USD" }).summary).toContain("PKR 0.00");
    expect(buildExportTable(data, "orders", { currency: "PKR" }).rowCount).toBe(
      3,
    );
    expect(
      buildExportTable(data, "orders", { customerId: "customer-ahsan-demo" })
        .rowCount,
    ).toBe(3);
    expect(
      buildExportTable(data, "orders", { customerId: "missing" }).rowCount,
    ).toBe(0);
    expect(buildExportTable(data, "orders", { status: "draft" }).summary).toContain("PKR 0.00");
  });

  it("filters expenses and discrepancies by status and date", () => {
    expect(
      buildExportTable(data, "expenses", { status: "planned" }).rowCount,
    ).toBe(data.expenses.length);
    expect(
      buildExportTable(data, "settlement_discrepancies", { status: "open" })
        .rowCount,
    ).toBe(data.reconciliationIssues.length);
    expect(
      buildExportTable(data, "settlement_discrepancies", { status: "resolved" })
        .rowCount,
    ).toBe(0);
  });

  it("filters courier fee variance by courier and date", () => {
    const all = buildExportTable(data, "courier_fee_variance");
    expect(all.rowCount).toBe(3);
    expect(
      buildExportTable(data, "courier_fee_variance", {
        courierName: "Demo Courier",
      }).rowCount,
    ).toBe(3);
    expect(
      buildExportTable(data, "courier_fee_variance", { courierName: "Other" })
        .rowCount,
    ).toBe(0);
    expect(
      buildExportTable(data, "courier_fee_variance", { fromDate: "2026-12-18" })
        .rowCount,
    ).toBe(0);
  });
});

describe("export data quality", () => {
  it("preserves special characters and requests text identifiers", () => {
    const data = createDemoBusinessData();
    data.customers[0].displayName = 'Ali & Sons, "Best" Traders';
    data.customers[0].openingBalanceMinor = 5000;
    const table = buildExportTable(data, "customers");
    const csv = tableToCsv(table);
    expect(csv).toContain('"Ali & Sons, ""Best"" Traders"');
    const order = buildExportTable(data, "orders").rows[0];
    expect(typeof order.order_id).toBe("string");
  });

  it("handles empty reports with headers only", () => {
    const data = createDemoBusinessData();
    data.orders = [];
    const table = buildExportTable(data, "orders");
    expect(table.rowCount).toBe(0);
    expect(tableToCsv(table)).toBe(
      "order_id,order_date,customer_id,status,payment_method,channel,currency,gross_total,discount,shipping,expected_courier_fee,expected_net_settlement,tracking_number,courier_partner,dispatch_date,location\r\n",
    );
  });

  it("does not modify the original records during export", () => {
    const data = createDemoBusinessData();
    const snapshot = JSON.stringify(data);
    buildExportTable(data, "orders");
    buildExportTable(data, "customers");
    buildExportTable(data, "product_profitability");
    buildExportTable(data, "fx");
    tableToCsv(buildExportTable(data, "settlement_discrepancies"));
    tableToXlsx(buildExportTable(data, "inventory"));
    expect(JSON.stringify(data)).toBe(snapshot);
  });

  it("writes XLSX bytes that parse back to the same columns", async () => {
    const table = buildExportTable(createDemoBusinessData(), "inventory");
    const buffer = tableToXlsx(table);
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(buffer, { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 });
    expect(rows[0]).toEqual(table.columns);
    expect(rows.length).toBe(table.rows.length + 1);
  });
});

;
