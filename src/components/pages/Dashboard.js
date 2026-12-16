import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import Loading from "../layout/Loading";
import {
  Activity,
  AlertTriangle,
  Archive,
  BarChart3,
  Boxes,
  CalendarDays,
  Download,
  Package,
  ShoppingCart,
  Tags,
  Truck,
} from "lucide-react";
import "../../assets/css/Dashboard.css";
import { getDashboardData } from "../../services.js/dashboardService";
import { getBales } from "../../services.js/baleService";
import { getCategories, getProducts } from "../../services.js/productService";
import { getSuppliers } from "../../services.js/supplierService";

const categoryColors = [
  "#3975e8",
  "#2da98a",
  "#e1a735",
  "#8b69d6",
  "#e27467",
  "#4d9db3",
  "#63748b",
  "#c66b9c",
];

const formatDateInput = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getDateRange = (preset, customRange) => {
  const today = new Date();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let start = new Date(end);

  if (preset === "today") {
    // Keep the range at today's date.
  } else if (preset === "week") {
    const daysSinceMonday = (end.getDay() + 6) % 7;
    start.setDate(end.getDate() - daysSinceMonday);
  } else if (preset === "month") {
    start = new Date(end.getFullYear(), end.getMonth(), 1);
  } else if (preset === "year") {
    start = new Date(end.getFullYear(), 0, 1);
  } else {
    return customRange;
  }

  return {
    from: formatDateInput(start),
    to: formatDateInput(end),
  };
};

const formatDate = (value) => {
  if (!value) return "Date unavailable";
  const datePart = String(value).slice(0, 10);
  const date = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
};

const formatMoney = (value) =>
  `₱${Number(value || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatRange = ({ from, to }) =>
  from === to ? formatDate(from) : `${formatDate(from)} – ${formatDate(to)}`;

const isDateInRange = (value, range) => {
  if (!value) return false;
  const date = String(value).slice(0, 10);
  return date >= range.from && date <= range.to;
};

const getCurrentStock = (product) =>
  Number(product.currentStock ?? Math.max(0, Number(product.stocks || 0) - Number(product.sold || 0)));

const getPurchaseQuantity = (bale) => {
  const items = Array.isArray(bale.items) ? bale.items : [];
  return items.reduce(
    (sum, item) =>
      sum + Number(item.orderedQuantity ?? item.quantity ?? 0),
    0
  ) || Number(bale.initialQuantity || bale.stock || 0);
};

const getReceivedQuantity = (bale) => {
  const items = Array.isArray(bale.items) ? bale.items : [];
  if (items.length > 0) {
    return items.reduce(
      (sum, item) =>
        sum +
        Number(
          item.receivedQuantity ??
            (bale.received ? item.orderedQuantity ?? item.quantity ?? 0 : 0)
        ),
      0
    );
  }
  return Number(bale.receivedQuantity || (bale.received ? bale.initialQuantity || bale.stock : 0));
};

const csvValue = (value) => {
  let text = String(value ?? "");
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

const MAX_DAILY_BUCKETS = 31;

// Daily bars for ranges up to a month, monthly bars for anything longer.
const buildSalesBuckets = (range, sales) => {
  if (!range) return { daily: false, buckets: [] };
  const start = new Date(`${range.from}T00:00:00`);
  const end = new Date(`${range.to}T00:00:00`);
  const dayCount = Math.round((end - start) / 86400000) + 1;
  const daily = dayCount <= MAX_DAILY_BUCKETS;
  const buckets = new Map();

  if (daily) {
    const labelFormat = new Intl.DateTimeFormat("en-PH", {
      day: "numeric",
      month: "short",
    });
    for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
      const key = formatDateInput(cursor);
      buckets.set(key, { key, label: labelFormat.format(cursor), total: 0 });
    }
  } else {
    const labelFormat = new Intl.DateTimeFormat("en-PH", {
      month: "short",
      year: "2-digit",
    });
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    const finalMonth = new Date(end.getFullYear(), end.getMonth(), 1);
    while (cursor <= finalMonth) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
      buckets.set(key, { key, label: labelFormat.format(cursor), total: 0 });
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }

  sales.forEach((sale) => {
    const datePart = String(sale.date).slice(0, 10);
    const key = daily ? datePart : datePart.slice(0, 7);
    if (buckets.has(key)) buckets.get(key).total += Number(sale.total || 0);
  });

  return { daily, buckets: [...buckets.values()] };
};

function Dashboard() {
  const { user } = useOutletContext() || {};
  const isAdmin = user?.role === "Admin";
  const displayName = (user?.name || user?.username || "").trim() || "User";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const [inventory, setInventory] = useState({
    bales: [],
    products: [],
    suppliers: [],
    categories: [],
  });
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState("");
  const [reports, setReports] = useState({
    sales: [],
    expenses: [],
    topProducts: [],
    activities: [],
  });
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState("");
  const [datePreset, setDatePreset] = useState("year");
  const initialCustomRange = useMemo(() => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - 29);
    return { from: formatDateInput(start), to: formatDateInput(end) };
  }, []);
  const [customRangeDraft, setCustomRangeDraft] = useState(initialCustomRange);
  const [customRange, setCustomRange] = useState(initialCustomRange);
  const [printReportType, setPrintReportType] = useState("");
  const dateRange = useMemo(
    () => getDateRange(datePreset, customRange),
    [datePreset, customRange]
  );

  useEffect(() => {
    let active = true;
    Promise.all([getBales(), getProducts(), getSuppliers(), getCategories()])
      .then(([bales, products, suppliers, categories]) => {
        if (!active) return;
        setInventory({ bales, products, suppliers, categories });
      })
      .catch((error) => {
        console.error("Unable to load dashboard inventory:", error);
        if (active) {
          setInventoryError("Unable to load inventory data. Please refresh and try again.");
        }
      })
      .finally(() => {
        if (active) setInventoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!dateRange) return undefined;
    let active = true;
    setReportsLoading(true);
    setReportsError("");
    setReports({
      sales: [],
      expenses: [],
      topProducts: [],
      activities: [],
    });

    getDashboardData(dateRange.from, dateRange.to)
      .then((data) => {
        if (
          !Array.isArray(data?.sales) ||
          !Array.isArray(data?.expenses) ||
          !Array.isArray(data?.topProducts) ||
          !Array.isArray(data?.activities)
        ) {
          throw new Error("Dashboard reports API returned an invalid response.");
        }
        if (active) setReports(data);
      })
      .catch((error) => {
        console.error("Unable to load dashboard reports:", error);
        if (active) {
          setReportsError("Unable to load dashboard reports for this date range.");
        }
      })
      .finally(() => {
        if (active) setReportsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dateRange]);

  useEffect(() => {
    if (!printReportType) return undefined;
    const clearPrintReport = () => setPrintReportType("");
    window.addEventListener("afterprint", clearPrintReport);
    window.print();
    return () => window.removeEventListener("afterprint", clearPrintReport);
  }, [printReportType]);

  const { bales, products, suppliers, categories } = inventory;
  const receivedInRange = bales.filter(
    (bale) =>
      bale.received !== false &&
      isDateInRange(bale.receivedAt || bale.date, dateRange)
  ).length;
  const pendingOrders = bales.filter(
    (bale) =>
      bale.received === false ||
      Number(bale.receivedQuantity || 0) < Number(bale.initialQuantity || 0)
  );
  const productCategoryData = useMemo(() => {
    const counts = new Map();
    const categoryRecords = Array.isArray(categories) ? categories : [];

    categoryRecords.forEach((category) => {
      const name = String(category.name ?? category.category_name ?? "").trim();
      if (name) counts.set(name.toLocaleLowerCase(), { name, count: 0 });
    });
    products.forEach((product) => {
      const name = String(product.category || "Uncategorized").trim();
      const key = name.toLocaleLowerCase();
      if (!counts.has(key)) counts.set(key, { name, count: 0 });
      counts.get(key).count += 1;
    });

    return [...counts.values()].sort((first, second) =>
      first.name.localeCompare(second.name)
    );
  }, [categories, products]);
  const totalCategoryProducts = productCategoryData.reduce(
    (sum, category) => sum + category.count,
    0
  );
  const inStockProducts = products.filter((product) => getCurrentStock(product) > 0);
  const outOfStockProducts = products.filter((product) => getCurrentStock(product) <= 0);
  const totalAvailableStock = products.reduce(
    (sum, product) => sum + getCurrentStock(product),
    0
  );
  const filteredPurchases = bales
    .filter((bale) => isDateInRange(bale.orderDate || bale.date, dateRange))
    .sort((first, second) =>
      String(second.orderDate || second.date || "").localeCompare(
        String(first.orderDate || first.date || "")
      )
    );
  const completedSales = useMemo(
    () =>
      reports.sales.filter(
        (sale) => String(sale.status).toLowerCase() === "completed"
      ),
    [reports.sales]
  );
  const salesTotal = completedSales.reduce(
    (sum, sale) => sum + Number(sale.total || 0),
    0
  );
  const costOfGoodsSold = completedSales.reduce(
    (sum, sale) =>
      sum +
      (Array.isArray(sale.items)
        ? sale.items.reduce(
            (itemSum, item) =>
              itemSum + Number(item.unitCost || 0) * Number(item.quantity || 0),
            0
          )
        : 0),
    0
  );
  const expenseTotal = reports.expenses.reduce(
    (sum, expense) => sum + Number(expense.amount || 0),
    0
  );
  const netProfit = salesTotal - costOfGoodsSold - expenseTotal;
  const { daily: salesChartDaily, buckets: salesBuckets } = useMemo(
    () => buildSalesBuckets(dateRange, completedSales),
    [completedSales, dateRange]
  );
  const supplierPerformance = useMemo(() => {
    const totals = new Map();
    filteredPurchases.forEach((bale) => {
      const key = String(bale.supplierId || bale.supplier || "unknown");
      if (!totals.has(key)) {
        totals.set(key, {
          name: bale.supplier || "Unknown supplier",
          receivedBales: 0,
          purchaseCost: 0,
          units: 0,
          latestDate: "",
        });
      }
      const supplier = totals.get(key);
      if (bale.received !== false) supplier.receivedBales += 1;
      supplier.purchaseCost += Number(bale.cost || 0);
      supplier.units += getReceivedQuantity(bale);
      const date = bale.orderDate || bale.date || "";
      if (date > supplier.latestDate) supplier.latestDate = date;
    });
    return [...totals.values()].sort((first, second) => second.units - first.units);
  }, [filteredPurchases]);
  const productById = useMemo(
    () => new Map(products.map((product) => [String(product.id), product])),
    [products]
  );
  const topProducts = reports.topProducts
    .map((item) => ({
      ...item,
      currentStock: getCurrentStock(productById.get(String(item.productId)) || {}),
    }))
    .sort((first, second) => Number(second.unitsSold) - Number(first.unitsSold))
    .slice(0, 8);
  const activities = reports.activities.slice(0, 8);
  const periodLabel = formatRange(dateRange);

  const purchaseRows = filteredPurchases.map((bale) => [
    bale.id || "",
    bale.supplier || "Unknown supplier",
    bale.orderDate || bale.date || "",
    (Array.isArray(bale.items) ? bale.items : [])
      .map((item) => `${item.type || "Product"} (${item.orderedQuantity ?? item.quantity ?? 0})`)
      .join("; "),
    getPurchaseQuantity(bale),
    ...(isAdmin ? [Number(bale.cost || 0)] : []),
  ]);
  const inventoryRows = products.map((product) => [
    product.type || "Unnamed product",
    product.category || "Uncategorized",
    getCurrentStock(product),
    Number(product.sold || 0),
    getCurrentStock(product) <= 0 ? "Out of Stock" : "In Stock",
  ]);
  const salesRows = completedSales.map((sale) => [
    sale.invoiceNumber || sale.id,
    sale.date || "",
    sale.totalItems || 0,
    Number(sale.total || 0),
    sale.status,
  ]);
  const incomeRows = [
    ["Sales revenue", salesTotal],
    ["Cost of goods sold", costOfGoodsSold],
    ["Operating expenses", expenseTotal],
    ["Net profit", netProfit],
  ];
  const exportReports = {
    inventory: {
      title: "Inventory Report",
      headers: ["Product", "Category", "Current stock", "Units sold", "Status"],
      rows: inventoryRows,
    },
    purchases: {
      title: "Bale Purchase Report",
      headers: [
        "Bale",
        "Supplier",
        "Purchase date",
        "Products",
        "Quantity",
        ...(isAdmin ? ["Purchase cost"] : []),
      ],
      rows: purchaseRows,
    },
    sales: {
      title: "Sales Report",
      headers: ["Invoice", "Sale date", "Units", "Sales total", "Status"],
      rows: salesRows,
    },
    income: {
      title: "Income Report",
      headers: ["Metric", "Amount"],
      rows: incomeRows,
    },
  };
  const visibleExportReports = [
    { key: "inventory", label: "Inventory report" },
    { key: "purchases", label: "Bale purchase report" },
    ...(isAdmin
      ? [
          { key: "sales", label: "Sales report" },
          { key: "income", label: "Income report" },
        ]
      : []),
  ];

  const handleExcelExport = (type) => {
    const report = exportReports[type];
    if (!report) return;
    const csvRows = [
      [report.title],
      [`Date range: ${periodLabel}`],
      [],
      report.headers,
      ...report.rows,
    ];
    const csv = `\uFEFF${csvRows.map((row) => row.map(csvValue).join(",")).join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${type}-report-${dateRange.from}-to-${dateRange.to}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const statCards = [
    {
      label: "Bales Received",
      value: receivedInRange,
      description: "Received in selected range",
      Icon: Boxes,
      color: "blue",
    },
    {
      label: "Orders Pending",
      value: pendingOrders.length,
      description: pendingOrders.length > 0 ? "Needs follow-up" : "All orders received",
      Icon: ShoppingCart,
      color: pendingOrders.length > 0 ? "amber" : "green",
      warning: pendingOrders.length > 0,
    },
    {
      label: "Products",
      value: products.length,
      description: "Registered products",
      Icon: Package,
      color: "violet",
    },
    {
      label: "Categories",
      value: categories.length,
      description: "Product categories",
      Icon: Tags,
      color: "teal",
    },
    {
      label: "Suppliers",
      value: suppliers.length,
      description: "Registered suppliers",
      Icon: Truck,
      color: "blue",
    },
    {
      label: "Low Stock",
      value: "Deferred",
      description: "Threshold policy pending",
      Icon: AlertTriangle,
      color: "slate",
    },
  ];

  const chartWidth = Math.max(680, salesBuckets.length * (salesChartDaily ? 40 : 72));
  const chartHeight = 270;
  const chartLeft = 52;
  const chartRight = chartWidth - 24;
  const chartTop = 22;
  const chartBottom = 218;
  const maxSales = Math.max(...salesBuckets.map((bucket) => bucket.total), 1);
  const chartSlot = (chartRight - chartLeft) / Math.max(salesBuckets.length, 1);
  const labelStride = Math.max(1, Math.ceil(56 / chartSlot));
  const maxTopProductUnits = Math.max(
    ...topProducts.map((product) => Number(product.unitsSold || 0)),
    1
  );

  const customRangeValid =
    customRangeDraft.from &&
    customRangeDraft.to &&
    customRangeDraft.from <= customRangeDraft.to;

  return (
    <div className="dashboard-page">
      {(inventoryLoading || reportsLoading) && (
        <Loading message="Loading dashboard data..." />
      )}
      <header className="dashboard-toolbar">
        <div className="dashboard-welcome">
          <div>
            <p className="dashboard-eyebrow">Inventory overview</p>
            <h1>Welcome, {displayName}!</h1>
          </div>
          <div
            className="dashboard-avatar"
            role="img"
            aria-label={`Signed in as ${displayName}`}
            title={user?.role || displayName}
          >
            {initials || "U"}
          </div>
        </div>

        <div className="dashboard-controls">
          <label className="date-filter">
            <CalendarDays size={17} aria-hidden="true" />
            <span className="sr-only">Report date range</span>
            <select
              value={datePreset}
              onChange={(event) => setDatePreset(event.target.value)}
            >
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="year">This Year</option>
              <option value="custom">Custom Range</option>
            </select>
          </label>

          {datePreset === "custom" && (
            <form
              className="custom-date-range"
              onSubmit={(event) => {
                event.preventDefault();
                if (customRangeValid) setCustomRange(customRangeDraft);
              }}
            >
              <label>
                <span className="sr-only">Start date</span>
                <input
                  type="date"
                  value={customRangeDraft.from}
                  onChange={(event) =>
                    setCustomRangeDraft((range) => ({
                      ...range,
                      from: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <span aria-hidden="true">to</span>
              <label>
                <span className="sr-only">End date</span>
                <input
                  type="date"
                  value={customRangeDraft.to}
                  min={customRangeDraft.from}
                  onChange={(event) =>
                    setCustomRangeDraft((range) => ({
                      ...range,
                      to: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <button type="submit" disabled={!customRangeValid}>
                Apply
              </button>
            </form>
          )}

          <details className="export-menu">
            <summary>
              <Download size={17} aria-hidden="true" />
              Export reports
            </summary>
            <div className="export-menu-content">
              {visibleExportReports.map((report) => (
                <div className="export-menu-row" key={report.key}>
                  <span>{report.label}</span>
                  <button type="button" onClick={() => handleExcelExport(report.key)}>
                    Excel (.csv)
                  </button>
                  <button type="button" onClick={() => setPrintReportType(report.key)}>
                    Print / PDF
                  </button>
                </div>
              ))}
            </div>
          </details>
        </div>
      </header>

      <div className="dashboard-range-caption">
        <span>Reports for {periodLabel}</span>
        {(inventoryLoading || reportsLoading) && (
          <span role="status">Updating dashboard…</span>
        )}
      </div>

      {inventoryError && <p className="dashboard-message error" role="alert">{inventoryError}</p>}
      {reportsError && <p className="dashboard-message error" role="alert">{reportsError}</p>}

      <section className="dashboard-section" aria-labelledby="business-overview-title">
        <div className="section-heading">
          <div>
            <p className="dashboard-eyebrow">At a glance</p>
            <h2 id="business-overview-title">Business Overview</h2>
          </div>
        </div>
        <div className="stats-grid">
          {statCards.map(({ label, value, description, Icon, color, warning }) => (
            <article className={`stat-card stat-${color}`} key={label}>
              <div className="stat-card-top">
                <span className="stat-icon"><Icon size={19} aria-hidden="true" /></span>
                {warning && <span className="stat-warning">Action needed</span>}
              </div>
              <p className="stat-label">{label}</p>
              <strong className="stat-value">{value}</strong>
              <span className="stat-description">{description}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="dashboard-section" aria-labelledby="actions-title">
        <div className="section-heading">
          <div>
            <p className="dashboard-eyebrow">Needs attention</p>
            <h2 id="actions-title">Inventory Actions</h2>
          </div>
        </div>
        <div className="dashboard-grid action-grid">
          <article className="dashboard-panel">
            <div className="panel-title-row">
              <div className="panel-title-icon warning-icon"><ShoppingCart size={19} /></div>
              <div>
                <h3>Pending Orders</h3>
                <p>{pendingOrders.length} order{pendingOrders.length === 1 ? "" : "s"} awaiting receipt</p>
              </div>
              <Link to="/Bales" className="text-link">Manage orders</Link>
            </div>
            {pendingOrders.length > 0 ? (
              <ul className="compact-list">
                {pendingOrders.slice(0, 4).map((bale) => (
                  <li key={bale.id}>
                    <span>
                      <strong>{bale.id || "Bale order"}</strong>
                      <small>{bale.supplier || "Unknown supplier"}</small>
                    </span>
                    <span className="list-meta">{formatDate(bale.orderDate || bale.date)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-state">No pending orders.</p>
            )}
          </article>

          <article className="dashboard-panel">
            <div className="panel-title-row">
              <div className="panel-title-icon danger-icon"><Archive size={19} /></div>
              <div>
                <h3>Out-of-Stock Products</h3>
                <p>{outOfStockProducts.length} product{outOfStockProducts.length === 1 ? "" : "s"} at zero stock</p>
              </div>
              <Link to="/product" className="text-link">View products</Link>
            </div>
            {outOfStockProducts.length > 0 ? (
              <ul className="compact-list">
                {outOfStockProducts.slice(0, 4).map((product) => (
                  <li key={product.id}>
                    <span>
                      <strong>{product.type || "Unnamed product"}</strong>
                      <small>{product.category || "Uncategorized"}</small>
                    </span>
                    <span className="status-pill status-out">Out of stock</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-state">No products are out of stock.</p>
            )}
          </article>
        </div>
        <p className="threshold-note">
          Low-stock alerts are deferred until the threshold policy is confirmed.
        </p>
      </section>

      <section className="dashboard-section" aria-labelledby="inventory-analytics-title">
        <div className="section-heading">
          <div>
            <p className="dashboard-eyebrow">Stock health</p>
            <h2 id="inventory-analytics-title">Inventory Analytics</h2>
          </div>
        </div>
        <div className="dashboard-grid analytics-grid">
          <article className="dashboard-panel">
            <div className="panel-heading">
              <div className="panel-title-icon blue-icon"><Tags size={19} /></div>
              <div>
                <h3>Products by Category</h3>
                <p>Product count across registered categories</p>
              </div>
            </div>
            {productCategoryData.length > 0 ? (
              <div className="category-chart">
                {(() => {
                  let runningTotal = 0;
                  const gradient = productCategoryData.map((category, index) => {
                    const start = runningTotal;
                    runningTotal += totalCategoryProducts
                      ? (category.count / totalCategoryProducts) * 100
                      : 0;
                    return `${categoryColors[index % categoryColors.length]} ${start}% ${runningTotal}%`;
                  }).join(", ");
                  return (
                    <div
                      className="category-donut"
                      style={{
                        background: totalCategoryProducts
                          ? `conic-gradient(${gradient})`
                          : "#e9edf3",
                      }}
                    >
                      <div className="category-donut-center">
                        <strong>{products.length}</strong>
                        <span>products</span>
                      </div>
                    </div>
                  );
                })()}
                <ul className="category-legend">
                  {productCategoryData.map((category, index) => {
                    const percentage = totalCategoryProducts
                      ? Math.round((category.count / totalCategoryProducts) * 100)
                      : 0;
                    return (
                      <li key={category.name}>
                        <span className="legend-name">
                          <i style={{ backgroundColor: categoryColors[index % categoryColors.length] }} />
                          {category.name}
                        </span>
                        <span>{category.count} · {percentage}%</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="empty-state">No category data available.</p>
            )}
          </article>

          <article className="dashboard-panel">
            <div className="panel-heading">
              <div className="panel-title-icon green-icon"><Boxes size={19} /></div>
              <div>
                <h3>Inventory Stock Status</h3>
                <p>Based on current on-hand stock</p>
              </div>
            </div>
            <div className="inventory-summary">
              <div>
                <span>Total available stock</span>
                <strong>{totalAvailableStock.toLocaleString("en-PH")}</strong>
              </div>
              <div>
                <span>Products in stock</span>
                <strong>{inStockProducts.length}</strong>
              </div>
              <div>
                <span>Out of stock</span>
                <strong className={outOfStockProducts.length ? "text-danger" : ""}>
                  {outOfStockProducts.length}
                </strong>
              </div>
            </div>
            <div className="stock-status-list">
              <div className="stock-status-heading">
                <span>In stock</span>
                <strong>{inStockProducts.length} products</strong>
              </div>
              <div className="stock-status-track">
                <span
                  className="stock-status-fill in-stock-fill"
                  style={{
                    width: `${products.length ? (inStockProducts.length / products.length) * 100 : 0}%`,
                  }}
                />
              </div>
              <div className="stock-status-heading">
                <span>Out of stock</span>
                <strong>{outOfStockProducts.length} products</strong>
              </div>
              <div className="stock-status-track">
                <span
                  className="stock-status-fill out-stock-fill"
                  style={{
                    width: `${products.length ? (outOfStockProducts.length / products.length) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          </article>
        </div>
      </section>

      <section className="dashboard-section" aria-labelledby="sales-performance-title">
        <div className="section-heading">
          <div>
            <p className="dashboard-eyebrow">Business performance</p>
            <h2 id="sales-performance-title">Sales Performance</h2>
          </div>
          {isAdmin && <span className="range-total">Sales total · {formatMoney(salesTotal)}</span>}
        </div>
        <div className="dashboard-grid sales-grid">
          {isAdmin && (
            <article className="dashboard-panel sales-overview-panel">
              <div className="panel-heading">
                <div className="panel-title-icon blue-icon"><BarChart3 size={19} /></div>
                <div>
                  <h3>{salesChartDaily ? "Daily" : "Monthly"} Sales Overview</h3>
                  <p>Completed sales by {salesChartDaily ? "day" : "month"} · {periodLabel}</p>
                </div>
              </div>
              {reportsLoading ? (
                <p className="empty-state">Loading sales data…</p>
              ) : salesBuckets.length > 0 ? (
                <div className="sales-chart-scroll">
                  <svg
                    className="sales-chart-svg"
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                    role="img"
                    aria-label={`${salesChartDaily ? "Daily" : "Monthly"} sales from ${periodLabel}`}
                  >
                    {[0, 0.5, 1].map((fraction) => {
                      const y = chartBottom - fraction * (chartBottom - chartTop);
                      return (
                        <g key={fraction}>
                          <line x1={chartLeft} x2={chartRight} y1={y} y2={y} className="chart-grid-line" />
                          <text x={chartLeft - 8} y={y + 4} textAnchor="end" className="chart-axis-label">
                            {formatMoney((maxSales * fraction) / 1000).replace(".00", "")}k
                          </text>
                        </g>
                      );
                    })}
                    {salesBuckets.map((month, index) => {
                      const barHeight = (month.total / maxSales) * (chartBottom - chartTop);
                      const width = Math.min(56, Math.max(10, chartSlot * 0.55));
                      const x = chartLeft + index * chartSlot + (chartSlot - width) / 2;
                      return (
                        <g key={month.key}>
                          <rect
                            x={x}
                            y={chartBottom - barHeight}
                            width={width}
                            height={Math.max(0, barHeight)}
                            rx="5"
                            className="sales-chart-bar"
                          >
                            <title>{`${month.label}: ${formatMoney(month.total)}`}</title>
                          </rect>
                          {index % labelStride === 0 && (
                            <text
                              x={x + width / 2}
                              y={chartBottom + 22}
                              textAnchor="middle"
                              className="chart-axis-label"
                            >
                              {month.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              ) : (
                <p className="empty-state">No sales data is available for this period.</p>
              )}
            </article>
          )}

          <article className="dashboard-panel top-products-panel">
            <div className="panel-heading">
              <div className="panel-title-icon teal-icon"><Package size={19} /></div>
              <div>
                <h3>Top-Selling Products</h3>
                <p>Ranked by completed units sold in this period</p>
              </div>
            </div>
            {reportsLoading ? (
              <p className="empty-state">Loading product sales…</p>
            ) : topProducts.length > 0 ? (
              <ol className="top-products-list">
                {topProducts.map((product, index) => {
                  const width = (Number(product.unitsSold || 0) / maxTopProductUnits) * 100;
                  return (
                    <li key={product.productId}>
                      <span className="product-rank">{index + 1}</span>
                      <div className="top-product-content">
                        <div className="top-product-heading">
                          <strong>{product.name}</strong>
                          <span>{product.category}</span>
                        </div>
                        <div className="top-product-metrics">
                          <span>{product.unitsSold} sold</span>
                          <span>Current stock: {product.currentStock}</span>
                        </div>
                        <div className="stock-status-track">
                          <span className="stock-status-fill sold-fill" style={{ width: `${width}%` }} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="empty-state">No completed sales for this date range.</p>
            )}
          </article>
        </div>
      </section>

      <section className="dashboard-section" aria-labelledby="activity-section-title">
        <div className="section-heading">
          <div>
            <p className="dashboard-eyebrow">Latest updates</p>
            <h2 id="activity-section-title">Recent Inventory Activities</h2>
          </div>
        </div>
        <div className="dashboard-grid activity-grid">
          <article className="dashboard-panel">
            <div className="panel-heading">
              <div className="panel-title-icon blue-icon"><ShoppingCart size={19} /></div>
              <div>
                <h3>Recent Inventory Purchases</h3>
                <p>Purchases in the selected date range</p>
              </div>
              <Link to="/Bales" className="text-link">View all</Link>
            </div>
            {filteredPurchases.length > 0 ? (
              <ul className="purchase-list">
                {filteredPurchases.slice(0, 5).map((bale) => (
                  <li key={bale.id}>
                    <div className="purchase-list-main">
                      <strong>{bale.id || "Bale purchase"}</strong>
                      <span>{bale.supplier || "Unknown supplier"} · {getPurchaseQuantity(bale)} units</span>
                      <small>
                        {(Array.isArray(bale.items) ? bale.items : [])
                          .map((item) => item.type)
                          .filter(Boolean)
                          .join(", ") || "Product details unavailable"}
                      </small>
                    </div>
                    <div className="purchase-list-meta">
                      {isAdmin && <strong>{formatMoney(bale.cost)}</strong>}
                      <span>{formatDate(bale.orderDate || bale.date)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-state">No purchases in this date range.</p>
            )}
          </article>

          <article className="dashboard-panel">
            <div className="panel-heading">
              <div className="panel-title-icon violet-icon"><Package size={19} /></div>
              <div>
                <h3>New Added Products</h3>
                <p>Latest product records</p>
              </div>
              <Link to="/product" className="text-link">View all</Link>
            </div>
            {products.length > 0 ? (
              <ul className="new-products-list">
                {[...products]
                  .sort((first, second) =>
                    String(second.createdAt || second.id).localeCompare(
                      String(first.createdAt || first.id)
                    )
                  )
                  .slice(0, 5)
                  .map((product) => (
                    <li key={product.id}>
                      <span className="product-mini-icon"><Package size={16} /></span>
                      <span className="new-product-info">
                        <strong>{product.type || "Unnamed product"}</strong>
                        <small>{product.category || "Uncategorized"}</small>
                      </span>
                      <span className="list-meta">
                        {product.createdAt ? formatDate(product.createdAt) : "Date unavailable"}
                      </span>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="empty-state">No products have been added.</p>
            )}
          </article>

          <article className="dashboard-panel activity-panel">
            <div className="panel-heading">
              <div className="panel-title-icon amber-icon"><Activity size={19} /></div>
              <div>
                <h3>Recent Activities</h3>
                <p>Recorded actions in the selected date range</p>
              </div>
            </div>
            {reportsLoading ? (
              <p className="empty-state">Loading activity…</p>
            ) : activities.length > 0 ? (
              <ul className="activity-list">
                {activities.map((activity) => (
                  <li key={activity.id}>
                    <span className="activity-dot" aria-hidden="true" />
                    <div>
                      <strong>{activity.action || activity.module || "Inventory update"}</strong>
                      <p>{activity.description || activity.module || "Recorded inventory activity"}</p>
                      <small>{formatDate(activity.date)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-state">No recorded activities in this date range.</p>
            )}
          </article>
        </div>
      </section>

      <section className="dashboard-section" aria-labelledby="supplier-performance-title">
        <div className="section-heading">
          <div>
            <p className="dashboard-eyebrow">Supply chain</p>
            <h2 id="supplier-performance-title">Supplier Performance</h2>
          </div>
          <Link to="/supplier" className="text-link">Manage suppliers</Link>
        </div>
        <div className="dashboard-panel supplier-table-panel">
          {supplierPerformance.length > 0 ? (
            <div className="responsive-table">
              <table>
                <thead>
                  <tr>
                    <th>Supplier</th>
                    <th>Bales received</th>
                    <th>Inventory supplied</th>
                    {isAdmin && <th>Purchase cost</th>}
                    <th>Latest transaction</th>
                  </tr>
                </thead>
                <tbody>
                  {supplierPerformance.map((supplier) => (
                    <tr key={supplier.name}>
                      <td data-label="Supplier"><strong>{supplier.name}</strong></td>
                      <td data-label="Bales received">{supplier.receivedBales}</td>
                      <td data-label="Inventory supplied">{supplier.units.toLocaleString("en-PH")} units</td>
                      {isAdmin && <td data-label="Purchase cost">{formatMoney(supplier.purchaseCost)}</td>}
                      <td data-label="Latest transaction">{formatDate(supplier.latestDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-state">No supplier transactions in this date range.</p>
          )}
        </div>
      </section>

      <div className="dashboard-print-report" aria-hidden="true">
        {printReportType && exportReports[printReportType] && (
          <>
            <h1>{exportReports[printReportType].title}</h1>
            <p>Date range: {periodLabel}</p>
            <table>
              <thead>
                <tr>
                  {exportReports[printReportType].headers.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {exportReports[printReportType].rows.map((row, index) => (
                  <tr key={`${printReportType}-row-${index}`}>
                    {row.map((cell, cellIndex) => (
                      <td key={`${printReportType}-cell-${index}-${cellIndex}`}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      <div className="dashboard-footnote">
        <span><CalendarDays size={14} /> Data range: {periodLabel}</span>
        <span><AlertTriangle size={14} /> Low-stock threshold is not applied.</span>
      </div>
    </div>
  );
}

export default Dashboard;