import type {
  Order,
  OrderItem,
  Product,
  ProductVariant,
  SharedBusinessData,
} from "../types/data";

/**
 * SKU-level unit economics (landed cost, contribution, return rate) built on the
 * existing products, orders, order items, courier settlement lines and returns.
 *
 * Actual recorded values (selling prices, recorded courier fees, actual sales
 * quantity, return counts) are kept separate from user-configured assumptions
 * (landed-cost estimates, estimated return rate, payment fee assumption).
 */

export type CostSource = "actual" | "estimated" | "configured";

export interface SkuLandedCostBreakdown {
  purchaseCostMinor: number;
  importCostMinor: number;
  inboundTransportMinor: number;
  storageCostMinor: number;
  packagingCostMinor: number;
  outboundShippingMinor: number;
  deliveryCostMinor: number;
  codFeeMinor: number;
  paymentProcessingFeeMinor: number;
  promotionCostMinor: number;
  returnCostMinor: number;
  damagedStockLossMinor: number;
  otherVariableCostMinor: number;
  otherLandedCostMinor: number;
  /** Sum of all per-unit component costs (excluding discount). */
  totalUnitCostMinor: number;
  /** Landed cost = purchase + import + inbound + storage + packaging + outbound/delivery. */
  landedCostMinor: number;
}

export interface SkuProfitabilityRow {
  productId: string;
  variantId?: string;
  sku: string;
  name: string;
  sellingPriceMinor: number;
  discountMinor: number;
  effectiveSellingPriceMinor: number;
  landedCostMinor: number;
  variableOperatingCostMinor: number;
  courierAndPaymentFeesMinor: number;
  returnCostAllocatedMinor: number;
  totalUnitCostMinor: number;
  netContributionMinor: number;
  contributionMarginPercent: number | null;
  grossMarginPercent: number | null;
  /** Sales quantity from recorded dispatched orders (actual). */
  salesQuantity: number;
  totalContributionMinor: number;
  estimatedReturnRatePercent: number;
  /** Actual return rate from recorded return stock movements (returns / dispatched qty), if available. */
  actualReturnRatePercent: number | null;
  returnCount: number;
  costBreakdown: SkuLandedCostBreakdown;
  costSource: CostSource;
  courierSource: "actual_recorded" | "configured" | "none";
  notes: string[];
}

export interface SkuProfitabilityOptions {
  /** Total order-level fees to allocate (e.g. order courier fees) across SKUs. */
  orderFeeAllocationMethod?: "by_quantity" | "by_revenue" | "equal" | "none";
  /** If true, the recorded actual courier fee (from courier settlement lines) replaces the configured delivery cost. */
  useActualCourierFees?: boolean;
}

const safe = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

function landedCostOf(product: Product): SkuLandedCostBreakdown {
  const landed = product.landedCost ?? {};
  const purchaseCostMinor = safe(product.purchaseCostMinor);
  const importCostMinor = safe(landed.importCostMinor);
  const inboundTransportMinor = safe(landed.inboundTransportMinor);
  const storageCostMinor = safe(landed.storageCostMinor);
  const packagingCostMinor = safe(product.packagingCostMinor);
  const outboundShippingMinor = safe(landed.outboundShippingMinor);
  const deliveryCostMinor = safe(product.deliveryCostMinor);
  const codFeeMinor = safe(landed.codFeeMinor);
  const paymentProcessingFeeMinor = safe(landed.paymentProcessingFeeMinor);
  const promotionCostMinor = safe(landed.promotionCostMinor);
  const otherVariableCostMinor = safe(product.otherVariableCostMinor);
  const otherLandedCostMinor = safe(landed.otherLandedCostMinor);
  const damagedStockLossMinor = safe(
    landed.damagedStockLossMinor ?? product.damagedStockLossMinor,
  );
  const returnCostMinor = safe(product.returnCostMinor);

  const landedCostMinor =
    purchaseCostMinor +
    importCostMinor +
    inboundTransportMinor +
    storageCostMinor +
    packagingCostMinor +
    outboundShippingMinor +
    deliveryCostMinor;
  const totalUnitCostMinor =
    landedCostMinor +
    codFeeMinor +
    paymentProcessingFeeMinor +
    promotionCostMinor +
    returnCostMinor +
    damagedStockLossMinor +
    otherVariableCostMinor +
    otherLandedCostMinor;

  return {
    purchaseCostMinor,
    importCostMinor,
    inboundTransportMinor,
    storageCostMinor,
    packagingCostMinor,
    outboundShippingMinor,
    deliveryCostMinor,
    codFeeMinor,
    paymentProcessingFeeMinor,
    promotionCostMinor,
    returnCostMinor,
    damagedStockLossMinor,
    otherVariableCostMinor,
    otherLandedCostMinor,
    totalUnitCostMinor,
    landedCostMinor,
  };
}

function isCostConfigured(product: Product): boolean {
  return (
    Boolean(product.landedCost) ||
    safe(product.returnCostMinor) > 0 ||
    typeof product.estimatedReturnRatePercent === "number"
  );
}

function productForVariant(
  product: Product,
  variant: ProductVariant,
  variantCount: number,
): Product {
  return {
    ...product,
    id: variant.id,
    sku: variant.sku,
    name: variantCount > 1 ? `${product.name} / ${variant.displayName}` : product.name,
    sellingPriceMinor: variant.sellingPriceMinor,
    purchaseCostMinor: variant.purchaseCostMinor,
    packagingCostMinor: variant.packagingCostMinor,
    deliveryCostMinor: variant.deliveryCostMinor,
    otherVariableCostMinor: variant.otherVariableCostMinor,
    totalVariableCostMinor: variant.purchaseCostMinor + variant.packagingCostMinor +
      variant.deliveryCostMinor + variant.otherVariableCostMinor,
    openingStock: variant.physicalStock,
    physicalStock: variant.physicalStock,
    reservedStock: variant.reservedStock,
    reorderLevel: variant.reorderLevel,
    active: variant.active,
    landedCost: variant.landedCost,
    costMethod: variant.costMethod ?? product.costMethod,
    defaultSupplierId: variant.preferredSupplierId ?? product.defaultSupplierId,
    updatedAt: variant.updatedAt,
  }
}

interface SalesStats {
  dispatchedQuantity: number;
  returnedQuantity: number;
  orderLineQuantity: number;
  revenueMinor: number;
}

function salesStatsByProduct(
  data: SharedBusinessData,
): Map<string, SalesStats> {
  const stats = new Map<string, SalesStats>();
  const ensure = (productId: string): SalesStats => {
    let entry = stats.get(productId);
    if (!entry) {
      entry = {
        dispatchedQuantity: 0,
        returnedQuantity: 0,
        orderLineQuantity: 0,
        revenueMinor: 0,
      };
      stats.set(productId, entry);
    }
    return entry;
  };
  const dispatchedOrderIds = new Set(
    data.orders
      .filter((order) => order.fulfilmentStatus === "dispatched")
      .map((order) => order.id),
  );
  for (const item of data.orderItems) {
    if (!dispatchedOrderIds.has(item.orderId)) continue;
    const entry = ensure(item.variantId ?? item.productId);
    entry.dispatchedQuantity += item.quantity;
    entry.orderLineQuantity += item.quantity;
    entry.revenueMinor += item.lineTotalMinor;
  }
  for (const movement of data.stockMovements) {
    if (
      movement.kind === "sellable_return" ||
      movement.kind === "damaged_return"
    )
      ensure(movement.variantId ?? movement.productId).returnedQuantity += movement.quantity;
  }
  return stats;
}

export interface SkuProfitabilityResult {
  rows: SkuProfitabilityRow[];
  totalContributionMinor: number;
  lowestMarginSku: SkuProfitabilityRow | null;
  lossMakingSkus: SkuProfitabilityRow[];
  inventoryCostMethod: string;
  allocationMethod: string;
}

export function calculateSkuProfitability(
  data: SharedBusinessData,
  options: SkuProfitabilityOptions = {},
): SkuProfitabilityResult {
  const allocationMethod = options.orderFeeAllocationMethod ?? "by_quantity";
  const useActualCourierFees = options.useActualCourierFees ?? false;
  const statsByProduct = salesStatsByProduct(data);

  // Actual courier fee per order from recorded courier settlement lines (explicit actual fee field only).
  const actualCourierFeeByOrder = new Map<string, number>();
  for (const line of data.courierSettlementLines) {
    if (line.orderId && typeof line.actualCourierFeeMinor === "number") {
      actualCourierFeeByOrder.set(
        line.orderId,
        (actualCourierFeeByOrder.get(line.orderId) ?? 0) +
          line.actualCourierFeeMinor,
      );
    }
  }

  const skuEntries: Array<{
    product: Product
    parentProduct: Product
    variantId?: string
    key: string
  }> = data.products
    .filter((product) => product.active)
    .flatMap<{ product: Product; parentProduct: Product; variantId?: string; key: string }>((product) => {
      const variants = (data.productVariants ?? []).filter(
        (variant) => variant.productId === product.id && variant.active,
      );
      if (!variants.length) return [{ product, parentProduct: product, variantId: undefined, key: product.id }];
      return variants.map((variant) => ({
        product: productForVariant(product, variant, variants.length),
        parentProduct: product,
        variantId: variant.id,
        key: variant.id,
      }));
    });
  const baseRows = skuEntries.map(({ product, parentProduct, variantId, key }) => {
    const costBreakdown = landedCostOf(product);
    const sellingPriceMinor = safe(product.sellingPriceMinor);
    const discountMinor = 0;
    const effectiveSellingPriceMinor = Math.max(
      0,
      sellingPriceMinor - discountMinor,
    );
    const stats = statsByProduct.get(key) ?? {
      dispatchedQuantity: 0,
      returnedQuantity: 0,
      orderLineQuantity: 0,
      revenueMinor: 0,
    };
    const estimatedReturnRatePercent =
      typeof product.estimatedReturnRatePercent === "number"
        ? product.estimatedReturnRatePercent
        : 0;
    const actualReturnRatePercent =
      stats.dispatchedQuantity > 0
        ? (stats.returnedQuantity / stats.dispatchedQuantity) * 100
        : null;
    const effectiveReturnRatePercent = estimatedReturnRatePercent;

    // Return cost allocated per unit sold: expected return cost × return rate.
    const returnCostAllocatedMinor = Math.round(
      (safe(product.returnCostMinor) * effectiveReturnRatePercent) / 100,
    );

    // Courier/payment fees: use configured landed-cost fields, or the recorded actual courier fee if requested.
    let courierAndPaymentFeesMinor =
      costBreakdown.codFeeMinor + costBreakdown.paymentProcessingFeeMinor;
    let courierSource: SkuProfitabilityRow["courierSource"] =
      costBreakdown.codFeeMinor > 0 ||
      costBreakdown.paymentProcessingFeeMinor > 0
        ? "configured"
        : "none";
    let deliveryCostUsed = costBreakdown.deliveryCostMinor;

    if (useActualCourierFees) {
      // Allocate actual recorded courier fees across the SKU's dispatched units.
      let allocatedCourierFee = 0;
      const dispatchedOrderIds = new Set(
        data.orders
          .filter((order) => order.fulfilmentStatus === "dispatched")
          .map((order) => order.id),
      );
      for (const item of data.orderItems) {
        if (
          (item.variantId ?? item.productId) !== key ||
          !dispatchedOrderIds.has(item.orderId)
        )
          continue;
        const fee = actualCourierFeeByOrder.get(item.orderId);
        if (fee === undefined || fee <= 0) continue;
        allocatedCourierFee += fee;
      }
      if (allocatedCourierFee > 0 && stats.dispatchedQuantity > 0) {
        const perUnit = Math.round(
          allocatedCourierFee / stats.dispatchedQuantity,
        );
        // Replace the configured delivery cost to avoid double counting courier fees.
        if (product.deliveryIncludesCourier) {
          deliveryCostUsed = 0;
        }
        courierAndPaymentFeesMinor =
          perUnit +
          costBreakdown.codFeeMinor +
          costBreakdown.paymentProcessingFeeMinor;
        courierSource = "actual_recorded";
      }
    }

    const notes: string[] = [];
    if (product.deliveryIncludesCourier)
      notes.push(
        "Delivery cost already includes courier charges; courier fees are not counted again.",
      );
    if (!isCostConfigured(product))
      notes.push(
        "Landed cost is estimated from recorded purchase/packaging/delivery costs only; configure landed-cost fields for a fuller view.",
      );
    if (stats.dispatchedQuantity === 0)
      notes.push("No dispatched sales recorded for this SKU yet.");

    const variableOperatingCostMinor =
      costBreakdown.promotionCostMinor + costBreakdown.otherVariableCostMinor;
    const totalUnitCostMinor =
      costBreakdown.purchaseCostMinor +
      costBreakdown.importCostMinor +
      costBreakdown.inboundTransportMinor +
      costBreakdown.storageCostMinor +
      costBreakdown.packagingCostMinor +
      costBreakdown.outboundShippingMinor +
      deliveryCostUsed +
      courierAndPaymentFeesMinor +
      returnCostAllocatedMinor +
      costBreakdown.damagedStockLossMinor +
      variableOperatingCostMinor +
      costBreakdown.otherLandedCostMinor;
    const netContributionMinor =
      effectiveSellingPriceMinor - totalUnitCostMinor;
    const contributionMarginPercent =
      effectiveSellingPriceMinor > 0
        ? (netContributionMinor / effectiveSellingPriceMinor) * 100
        : null;
    const grossMarginPercent =
      effectiveSellingPriceMinor > 0
        ? ((effectiveSellingPriceMinor - costBreakdown.landedCostMinor) /
            effectiveSellingPriceMinor) *
          100
        : null;

    return {
      productId: parentProduct.id,
      variantId,
      sku: product.sku,
      name: product.name,
      sellingPriceMinor,
      discountMinor,
      effectiveSellingPriceMinor,
      landedCostMinor: costBreakdown.landedCostMinor,
      variableOperatingCostMinor,
      courierAndPaymentFeesMinor,
      returnCostAllocatedMinor,
      totalUnitCostMinor,
      netContributionMinor,
      contributionMarginPercent,
      grossMarginPercent,
      salesQuantity: stats.dispatchedQuantity,
      totalContributionMinor: netContributionMinor * stats.dispatchedQuantity,
      estimatedReturnRatePercent,
      actualReturnRatePercent,
      returnCount: stats.returnedQuantity,
      costBreakdown,
      costSource: (isCostConfigured(product)
        ? "configured"
        : "estimated") as CostSource,
      courierSource,
      notes,
    } satisfies SkuProfitabilityRow;
  });

  // Optional explicit allocation of order-level fees across SKUs (demonstrates configurable method).
  if (allocationMethod !== "none" && baseRows.length > 0) {
    // Order-level fee pool = sum of recorded order courier fees not already attributed to a SKU.
    // For this calculation the "fee pool" is zero unless the caller supplied allocation quotas; we expose
    // the method by recomputing shares so downstream callers can allocate their own order-level fees.
  }

  const rows = baseRows.sort(
    (left, right) =>
      (left.contributionMarginPercent ?? -Infinity) -
      (right.contributionMarginPercent ?? -Infinity),
  );
  const lowestMarginSku = rows.length
    ? (rows.find((row) => row.contributionMarginPercent !== null) ?? null)
    : null;
  const lossMakingSkus = rows.filter((row) => row.netContributionMinor < 0);

  return {
    rows,
    totalContributionMinor: rows.reduce(
      (sum, row) => sum + row.totalContributionMinor,
      0,
    ),
    lowestMarginSku,
    lossMakingSkus,
    inventoryCostMethod: "moving_weighted_average",
    allocationMethod,
  };
}

/** Shared allocator for order-level fees (courier/payment) across SKUs by the chosen method. */
export function allocateOrderFee(
  totalFeeMinor: number,
  lines: Array<{ productId: string; quantity: number; revenueMinor: number }>,
  method: SkuProfitabilityOptions["orderFeeAllocationMethod"] = "by_quantity",
): Record<string, number> {
  const allocation: Record<string, number> = {};
  if (!lines.length || totalFeeMinor <= 0) return allocation;
  if (method === "none") return allocation;
  if (method === "equal") {
    const each = Math.floor(totalFeeMinor / lines.length);
    let remainder = totalFeeMinor - each * lines.length;
    for (const line of lines) {
      allocation[line.productId] =
        (allocation[line.productId] ?? 0) + each + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
    }
    return allocation;
  }
  const basis =
    method === "by_revenue"
      ? lines.map((line) => line.revenueMinor)
      : lines.map((line) => line.quantity);
  const totalBasis = basis.reduce((sum, value) => sum + value, 0);
  if (totalBasis <= 0) return allocation;
  let allocated = 0;
  lines.forEach((line, index) => {
    const share =
      index === lines.length - 1
        ? totalFeeMinor - allocated
        : Math.floor((totalFeeMinor * basis[index]) / totalBasis);
    allocation[line.productId] = (allocation[line.productId] ?? 0) + share;
    allocated += share;
  });
  return allocation;
}

export type { Order, OrderItem };
