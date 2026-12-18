import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createDemoBusinessData } from "../data/demoData";
import {
  getAllBusinessData,
  replaceAllBusinessData,
} from "../services/database";
import {
  calculateSkuProfitability,
  allocateOrderFee,
} from "../domain/skuProfitability";
import {
  calculateFxBreakdown,
  allocatePooledPayout,
  validatePartialPayout,
} from "../domain/fxtrace";
import {
  recordPartialPayout,
  recordPooledPayout,
  saveFxRecord,
} from "../services/fxRepository";
import type { FxRecordDraft } from "../services/fxRepository";
import type { Product } from "../types/data";

const r = (amount: number) => Math.round(amount * 100);

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p-1",
    sku: "SKU-1",
    name: "Shirt",
    currency: "PKR",
    sellingPriceMinor: r(1000),
    purchaseCostMinor: r(400),
    packagingCostMinor: r(50),
    deliveryCostMinor: r(100),
    otherVariableCostMinor: r(50),
    totalVariableCostMinor: r(600),
    openingStock: 10,
    physicalStock: 10,
    reservedStock: 0,
    reorderLevel: 2,
    active: true,
    provenance: "manual",
    updatedAt: "2026-12-01",
    ...overrides,
  };
}

function withProducts(products: Product[]) {
  const data = createDemoBusinessData();
  data.products = products;
  data.orders = [];
  data.orderItems = [];
  data.stockMovements = [];
  data.courierSettlementLines = [];
  return data;
}

describe("SKU profitability", () => {
  it("computes landed cost, contribution, margin and return rate", () => {
    const data = withProducts([
      product({
        landedCost: {
          importCostMinor: r(50),
          inboundTransportMinor: r(20),
          storageCostMinor: r(10),
          codFeeMinor: r(30),
          paymentProcessingFeeMinor: r(20),
          promotionCostMinor: r(15),
          damagedStockLossMinor: r(5),
        },
        returnCostMinor: r(100),
        estimatedReturnRatePercent: 10,
      }),
    ]);
    const result = calculateSkuProfitability(data);
    const row = result.rows[0];
    // landed = 400 purchase + 50 import + 20 inbound + 10 storage + 50 packaging + 100 delivery = 630
    expect(row.landedCostMinor).toBe(r(630));
    // fees = COD 30 + payment 20 = 50
    expect(row.courierAndPaymentFeesMinor).toBe(r(50));
    // return cost allocated = 100 × 10% = 10
    expect(row.returnCostAllocatedMinor).toBe(r(10));
    // total = 630 + 50 + 10 + promotion 15 + damaged 5 + other variable 50 = 760
    expect(row.totalUnitCostMinor).toBe(r(760));
    expect(row.netContributionMinor).toBe(r(240));
    expect(row.contributionMarginPercent).toBeCloseTo(24, 5);
    expect(row.grossMarginPercent).toBeCloseTo(
      ((r(1000) - r(630)) / r(1000)) * 100,
      5,
    );
    expect(result.inventoryCostMethod).toBe("moving_weighted_average");
  });

  it("does not double count courier fees when delivery already includes courier", () => {
    const data = withProducts([
      product({
        deliveryIncludesCourier: true,
        landedCost: { codFeeMinor: r(30) },
      }),
    ]);
    const result = calculateSkuProfitability(data, {
      useActualCourierFees: true,
    });
    const row = result.rows[0];
    expect(
      row.notes.some((note) => note.includes("already includes courier")),
    ).toBe(true);
    // Without recorded actual courier fees, delivery remains as configured.
    expect(row.netContributionMinor).toBe(
      r(1000) - r(400) - r(50) - r(100) - r(50) - r(30),
    );
  });

  it("uses actual recorded courier fees when requested (replacing delivery)", () => {
    const data = withProducts([
      product({
        deliveryIncludesCourier: true,
        landedCost: { codFeeMinor: 0 },
      }),
    ]);
    data.orders.push({
      id: "O-1",
      orderDate: "2026-12-01",
      status: "confirmed",
      fulfilmentStatus: "dispatched",
      channel: "cod",
      staffId: undefined,
      paymentMethod: "cod",
      currency: "PKR",
      discountMinor: 0,
      shippingMinor: 0,
      grossTotalMinor: r(1000),
      tenderTotalMinor: r(1000),
      changeDueMinor: 0,
      expectedCourierFeeMinor: 0,
      expectedNetSettlementMinor: r(1000),
      provenance: "manual",
      createdAt: "",
      updatedAt: "",
    });
    data.orderItems.push({
      id: "oi-1",
      orderId: "O-1",
      productId: "p-1",
      quantity: 1,
      unitPriceMinor: r(1000),
      discountMinor: 0,
      lineTotalMinor: r(1000),
    });
    data.courierSettlementLines.push({
      id: "cs-1",
      courierName: "C",
      orderId: "O-1",
      expectedNetMinor: r(1000),
      reportedNetMinor: r(1000),
      actualCourierFeeMinor: r(150),
      currency: "PKR",
      status: "matched",
    });
    const result = calculateSkuProfitability(data, {
      useActualCourierFees: true,
    });
    const row = result.rows[0];
    expect(row.courierSource).toBe("actual_recorded");
    expect(row.courierAndPaymentFeesMinor).toBe(r(150));
    expect(row.salesQuantity).toBe(1);
    expect(row.totalContributionMinor).toBe(row.netContributionMinor);
  });

  it("calculates return rate from recorded return movements and identifies loss-making SKUs", () => {
    const data = withProducts([
      product({ sellingPriceMinor: r(300), purchaseCostMinor: r(350) }),
    ]);
    data.orders.push({
      id: "O-2",
      orderDate: "2026-12-01",
      status: "confirmed",
      fulfilmentStatus: "dispatched",
      channel: "cod",
      staffId: undefined,
      paymentMethod: "cod",
      currency: "PKR",
      discountMinor: 0,
      shippingMinor: 0,
      grossTotalMinor: r(600),
      tenderTotalMinor: r(600),
      changeDueMinor: 0,
      expectedCourierFeeMinor: 0,
      expectedNetSettlementMinor: r(600),
      provenance: "manual",
      createdAt: "",
      updatedAt: "",
    });
    data.orderItems.push({
      id: "oi-2",
      orderId: "O-2",
      productId: "p-1",
      quantity: 2,
      unitPriceMinor: r(300),
      discountMinor: 0,
      lineTotalMinor: r(600),
    });
    data.stockMovements.push({
      id: "sm-1",
      productId: "p-1",
      quantity: 1,
      kind: "sellable_return",
      sourceKey: "ret",
      occurredAt: "",
      note: "",
      provenance: "manual",
    });
    const result = calculateSkuProfitability(data);
    const row = result.rows[0];
    expect(row.actualReturnRatePercent).toBeCloseTo(50, 5);
    expect(result.lossMakingSkus.map((item) => item.sku)).toContain("SKU-1");
    expect(row.netContributionMinor).toBeLessThan(0);
    expect(result.lowestMarginSku?.sku).toBe("SKU-1");
  });

  it("allocates order-level fees by quantity, revenue or equally without losing minor units", () => {
    const lines = [
      { productId: "a", quantity: 2, revenueMinor: r(200) },
      { productId: "b", quantity: 1, revenueMinor: r(800) },
    ];
    expect(allocateOrderFee(100, lines, "by_quantity")).toEqual({
      a: 66,
      b: 34,
    });
    expect(allocateOrderFee(100, lines, "by_revenue")).toEqual({
      a: 20,
      b: 80,
    });
    expect(allocateOrderFee(101, lines, "equal")).toEqual({ a: 51, b: 50 });
    expect(allocateOrderFee(100, lines, "none")).toEqual({});
  });
});

describe("FXTRACE advanced fees and spread", () => {
  it("keeps foreign fees separate from the FX-rate effect", () => {
    const result = calculateFxBreakdown({
      invoiceCurrency: "USD",
      invoiceAmountMinor: 100000,
      providerFeeMinor: 2500,
      platformFeeMinor: 500,
      transferFeeMinor: 300,
      conversionFeeMinor: 200,
      otherFeeMinor: 100,
      bankCreditMinor: 27000000,
      benchmarkRateMinorPerUnit: 28000,
    });
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    const calc = result.calculation;
    expect(calc.totalForeignFeesMinor).toBe(3600);
    expect(calc.netForeignPayoutMinor).toBe(96400);
    // realised rate = 27,000,000 × 100 / 96,400 ≈ 28008 minor per unit
    expect(calc.realisedRateMinorPerUnit).toBe(
      Math.round((27000000 * 100) / 96400),
    );
    // benchmark value = 96400 × 28000 / 100 = 26,992,000
    expect(calc.expectedPkrAtBenchmarkMinor).toBe(
      Math.round((96400 * 28000) / 100),
    );
    expect(calc.fxDifferenceVsBenchmarkMinor).toBe(
      Math.round((96400 * 28000) / 100) - 27000000,
    );
    expect(calc.totalSpreadVsBenchmarkMinor).toBe(
      calc.fxDifferenceVsBenchmarkMinor,
    );
    expect(calc.fxRateEffectMinor).not.toBeNull();
  });

  it("rejects invalid currency, fees and oversized payouts", () => {
    expect(
      calculateFxBreakdown({
        invoiceCurrency: "JPY",
        invoiceAmountMinor: 100,
        providerFeeMinor: 0,
      }).valid,
    ).toBe(false);
    expect(
      calculateFxBreakdown({
        invoiceCurrency: "USD",
        invoiceAmountMinor: 100,
        providerFeeMinor: 100,
      }).valid,
    ).toBe(false);
    expect(
      calculateFxBreakdown({
        invoiceCurrency: "USD",
        invoiceAmountMinor: 100,
        providerFeeMinor: 0,
        transferFeeMinor: -1,
      }).valid,
    ).toBe(false);
    expect(validatePartialPayout(r(800), r(1000), r(201))).toEqual({
      valid: false,
      error: "Partial payouts cannot exceed the invoice net payout amount.",
    });
    expect(validatePartialPayout(r(800), r(1000), r(200)).valid).toBe(true);
  });

  it("splits a pooled bank credit proportionally to foreign amounts", () => {
    const shares = allocatePooledPayout(r(1000), [
      { exportInvoiceId: "a", foreignAmountMinor: 600 },
      { exportInvoiceId: "b", foreignAmountMinor: 400 },
    ]);
    expect(shares).toEqual([
      {
        exportInvoiceId: "a",
        foreignAmountMinor: 600,
        bankCreditMinor: r(600),
      },
      {
        exportInvoiceId: "b",
        foreignAmountMinor: 400,
        bankCreditMinor: r(400),
      },
    ]);
  });

  it("records partial payouts without exceeding the invoice net payout", async () => {
    await replaceAllBusinessData(createDemoBusinessData());
    await saveFxRecord({
      invoiceNumber: "FX-PARTIAL",
      invoiceDate: "2026-12-18",
      clientName: "",
      invoiceCurrency: "USD",
      invoiceAmountMinor: 100000,
      provider: "Provider",
      providerFeeMinor: 2500,
      payoutDate: "",
      bankCreditMinor: null,
      bankCreditDate: "",
      benchmarkRateMinorPerUnit: null,
      benchmarkRateDate: "",
      benchmarkRateSource: "",
      providerReference: "",
      bankReference: "",
      eprcReference: "",
      eprcStatus: "missing",
      eprcNote: "",
      notes: "",
      supportingDocumentReferences: [],
    } as FxRecordDraft);
    const data = await getAllBusinessData();
    const invoice = data.exportInvoices.find(
      (item) => item.reference === "FX-PARTIAL",
    )!;
    const first = await recordPartialPayout({
      exportInvoiceId: invoice.id,
      payoutAmountMinor: 50000,
      bankCreditMinor: r(14000),
      receivedAt: "2026-12-19",
    });
    expect(first.payoutAmountMinor).toBe(50000);
    await recordPartialPayout({
      exportInvoiceId: invoice.id,
      payoutAmountMinor: 40000,
    });
    await expect(
      recordPartialPayout({
        exportInvoiceId: invoice.id,
        payoutAmountMinor: 20000,
      }),
    ).rejects.toThrow(/exceed/);
  });

  it("records a pooled payout allocated to multiple invoices", async () => {
    await replaceAllBusinessData(createDemoBusinessData());
    const data = await getAllBusinessData();
    const base = { ...data.exportInvoices[0] };
    data.exportInvoices.push({ ...base, id: "invoice-2", reference: "FX-2" });
    await replaceAllBusinessData(data);
    const { payout, allocations } = await recordPooledPayout({
      totalBankCreditMinor: r(5000),
      receivedAt: "2026-12-20",
      invoices: [
        { exportInvoiceId: "export-demo-001", foreignAmountMinor: 60000 },
        { exportInvoiceId: "invoice-2", foreignAmountMinor: 40000 },
      ],
    });
    expect(payout.isPooledPayout).toBe(true);
    expect(
      allocations.reduce((sum, item) => sum + item.bankCreditMinor, 0),
    ).toBe(r(5000));
    expect(allocations.map((item) => item.currency)).toEqual(["USD", "USD"]);
  });
});
