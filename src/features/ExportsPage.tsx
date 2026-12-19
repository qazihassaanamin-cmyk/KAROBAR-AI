import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { getAllBusinessData } from "../services/database";
import { downloadBackup } from "../services/backup";
import type { SharedBusinessData } from "../types/data";
import {
  EXPORT_REPORTS,
  buildExportTable,
  downloadReport,
  type ExportFilters,
  type ExportReportId,
} from "../services/exportService";

export default function ExportsPage() {
  const [data, setData] = useState<SharedBusinessData | null>(null);
  const [status, setStatus] = useState("");
  const [reportId, setReportId] = useState<ExportReportId>("orders");
  const [filters, setFilters] = useState<ExportFilters>({});

  useEffect(() => {
    let active = true;
    void getAllBusinessData()
      .then((saved) => {
        if (active) setData(saved);
      })
      .catch((error: unknown) => {
        if (active)
          setStatus(
            error instanceof Error
              ? error.message
              : "Saved records could not be loaded.",
          );
      });
    return () => {
      active = false;
    };
  }, []);

  const meta = useMemo(
    () => EXPORT_REPORTS.find((report) => report.id === reportId)!,
    [reportId],
  );
  const preview = useMemo(
    () => (data ? buildExportTable(data, reportId, filters) : null),
    [data, reportId, filters],
  );

  if (!data)
    return (
      <div className="page-content module-content">
        <p>Loading records…</p>
      </div>
    );

  const setFilter = (patch: Partial<ExportFilters>) =>
    setFilters((current) => ({ ...current, ...patch }));
  const courierNames = Array.from(
    new Set(
      [
        ...data.courierPartners.map((partner) => partner.name),
        ...data.courierSettlementLines.map((line) => line.courierName),
      ].filter(Boolean),
    ),
  ).sort();

  const runExport = (format: "csv" | "xlsx") => {
    try {
      if (reportId === "workspace_backup") {
        if (format === "csv") {
          const result = downloadReport(data, reportId, "csv", filters);
          setStatus(
            `Exported ${result.fileName} (${result.rowCount} rows). For a restorable backup use "Download backup".`,
          );
        } else {
          downloadBackup(data);
          setStatus("Workspace backup file downloaded (validated JSON).");
        }
        return;
      }
      const result = downloadReport(data, reportId, format, filters);
      setStatus(
        `Exported ${result.fileName} (${result.rowCount} rows). Original records were not changed.`,
      );
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "The export could not be created.",
      );
    }
  };

  return (
    <div className="page-content exports-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" />
            REPORTS &amp; EXPORTS
          </div>
          <h1>Export business reports</h1>
          <p className="page-description">
            Download filtered CSV or XLSX reports from your saved records.
            Exports are read-only projections — they never modify your workspace
            data. Spreadsheet formula injection is neutralised in every cell.
          </p>
        </div>
        <span className="preview-badge">
          <span />
          CSV · XLSX
        </span>
      </div>

      {status && (
        <div className="data-status sales-status" role="status">
          <span>{status}</span>
        </div>
      )}

      <section className="sales-section export-workspace">
        <div className="export-config">
        <div className="sales-section-header">
          <div>
            <span className="section-kicker">REPORT</span>
            <h2>Choose a report</h2>
          </div>
        </div>
        <div className="allocation-form">
          <label>
            Report
            <select
              value={reportId}
              onChange={(event) => {
                setReportId(event.target.value as ExportReportId);
                setFilters({});
              }}
            >
              {EXPORT_REPORTS.map((report) => (
                <option key={report.id} value={report.id}>
                  {report.label}
                </option>
              ))}
            </select>
          </label>
          <span className="section-aside">{meta.description}</span>
        </div>

        <div className="allocation-form">
          {meta.supportsDate && (
            <>
              <label>
                From date
                <input
                  type="date"
                  value={filters.fromDate ?? ""}
                  onChange={(event) =>
                    setFilter({ fromDate: event.target.value || undefined })
                  }
                />
              </label>
              <label>
                To date
                <input
                  type="date"
                  value={filters.toDate ?? ""}
                  onChange={(event) =>
                    setFilter({ toDate: event.target.value || undefined })
                  }
                />
              </label>
            </>
          )}
          {meta.supportsCurrency && (
            <label>
              Currency
              <select
                value={filters.currency ?? ""}
                onChange={(event) =>
                  setFilter({ currency: event.target.value || undefined })
                }
              >
                <option value="">All</option>
                <option value="PKR">PKR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="AED">AED</option>
              </select>
            </label>
          )}
          {meta.supportsStatus && (
            <label>
              Status
              <select
                value={filters.status ?? ""}
                onChange={(event) =>
                  setFilter({ status: event.target.value || undefined })
                }
              >
                <option value="">All</option>
                {[
                  "draft",
                  "issued",
                  "unpaid",
                  "partly_paid",
                  "paid",
                  "overdue",
                  "cancelled",
                  "dispatched",
                  "confirmed",
                  "planned",
                  "open",
                  "resolved",
                  "accepted",
                ].map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>
          )}
          {meta.supportsCustomer && (
            <label>
              Customer
              <select
                value={filters.customerId ?? ""}
                onChange={(event) =>
                  setFilter({ customerId: event.target.value || undefined })
                }
              >
                <option value="">All</option>
                {data.customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.displayName}
                  </option>
                ))}
              </select>
            </label>
          )}
          {meta.supportsSupplier && (
            <label>
              Supplier
              <select
                value={filters.supplierId ?? ""}
                onChange={(event) =>
                  setFilter({ supplierId: event.target.value || undefined })
                }
              >
                <option value="">All</option>
                {data.suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {meta.supportsProduct && (
            <label>
              Product
              <select
                value={filters.productId ?? ""}
                onChange={(event) =>
                  setFilter({ productId: event.target.value || undefined })
                }
              >
                <option value="">All</option>
                {data.products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.sku} · {product.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {meta.supportsVariant && (
            <label>
              SKU variant
              <select
                value={filters.variantId ?? ""}
                onChange={(event) =>
                  setFilter({ variantId: event.target.value || undefined })
                }
              >
                <option value="">All variants</option>
                {(data.productVariants ?? []).map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.sku} · {variant.displayName}
                  </option>
                ))}
              </select>
            </label>
          )}
          {meta.supportsCourier && (
            <label>
              Courier
              <select
                value={filters.courierName ?? ""}
                onChange={(event) =>
                  setFilter({ courierName: event.target.value || undefined })
                }
              >
                <option value="">All</option>
                {courierNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {meta.supportsChannel && (
            <label>
              Channel
              <select value={filters.channel ?? ""} onChange={(event) => setFilter({ channel: event.target.value || undefined })}>
                <option value="">All</option>
                {[...new Set(data.orders.map((order) => order.channel))].sort().map((channel) => <option key={channel} value={channel}>{channel}</option>)}
              </select>
            </label>
          )}
          {meta.supportsLocation && (
            <label>
              Location
              <select value={filters.locationId ?? ""} onChange={(event) => setFilter({ locationId: event.target.value || undefined })}>
                <option value="">All</option>
                {(data.locations ?? []).map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select>
            </label>
          )}
          {meta.supportsSegment && (
            <label>
              Customer segment
              <select value={filters.segment ?? ""} onChange={(event) => setFilter({ segment: event.target.value || undefined })}>
                <option value="">All</option>
                {["champions_vip", "loyal", "potential_loyalist", "new", "at_risk", "dormant", "insufficient_history"].map((segment) => <option key={segment} value={segment}>{segment.replaceAll("_", " ")}</option>)}
              </select>
            </label>
          )}
          <button
            type="button"
            className="secondary-button"
            onClick={() => setFilters({})}
          >
            Clear filters
          </button>
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="button-primary"
            onClick={() => runExport("csv")}
          >
            <Download size={14} />
            Export CSV
          </button>
          <button
            type="button"
            className="button-primary"
            onClick={() => runExport("xlsx")}
          >
            <FileSpreadsheet size={14} />
            Export XLSX
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              downloadBackup(data);
              setStatus("Workspace backup file downloaded (validated JSON).");
            }}
          >
            <Download size={14} />
            Download full backup
          </button>
        </div>

        </div>
        <div className="export-preview"><h2>Live data preview</h2>
        {preview && (
          <div className="reconciliation-summary">
            <div>
              <span>Rows in export</span>
              <strong>{preview.rowCount}</strong>
            </div>
            <div>
              <span>Columns</span>
              <strong>{preview.columns.length}</strong>
            </div>
            <div>
              <span>Summary</span>
              <strong style={{ fontSize: 11 }}>{preview.summary}</strong>
            </div>
          </div>
        )}

        {preview && preview.rowCount === 0 && (
          <p className="empty-copy">
            No rows match the current filters. The export will still download a
            file with column headers only.
          </p>
        )}
        {preview && preview.rowCount > 0 && (
          <div className="responsive-table">
            <table>
              <thead>
                <tr>
                  {preview.columns.map((column) => (
                    <th key={column}>{column.replaceAll("_", " ")}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows.slice(0, 20).map((row, index) => (
                  <tr key={index}>
                    {preview.columns.map((column) => (
                      <td key={column}>{String(row[column] ?? "")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {preview && preview.rows.length > 20 && (
          <p className="empty-copy">
            Showing the first 20 of {preview.rows.length} rows. Download to see
            all rows.
          </p>
        )}
        <p className="empty-copy">
          Filters apply to this export only. Actual values are written as-is
          (amounts in rupees with two decimals, identifiers as text preserving
          leading zeros); values beginning with = + - @ are prefixed with an
          apostrophe to prevent formula injection.
        </p>
      </div>
      </section>
    </div>
  );
}

