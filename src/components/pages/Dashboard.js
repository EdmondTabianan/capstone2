
import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import "../../assets/css/Dashboard.css";
import { getBales } from "../../services.js/baleService";
import { getProducts } from "../../services.js/productService";
import { getSuppliers } from "../../services.js/supplierService";

function Dashboard() {
  const { user } = useOutletContext() || {};
  const [records, setRecords] = useState({
    bales: [],
    products: [],
    suppliers: [],
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    Promise.all([getBales(), getProducts(), getSuppliers()])
      .then(([bales, products, suppliers]) => {
        if (!active) return;
        setRecords({ bales, products, suppliers });
      })
      .catch((error) => {
        console.error("Unable to load dashboard data:", error);
        if (active) {
          setLoadError("Unable to load dashboard data from the server.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const { bales, products, suppliers } = records;
  const isAdmin = user?.role === "Admin";
  const displayName = (user?.name || user?.username || "").trim() || "User";
  const nameParts = displayName.trim().split(/\s+/).filter(Boolean);
  const initials = nameParts.length > 1
    ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
    : displayName.slice(0, 2).toUpperCase();
  const formatMoney = (amount) =>
    `₱${Number(amount || 0).toLocaleString("en-PH")}`;

  const totalCost = bales.reduce(
    (sum, bale) => sum + Number(bale.cost || 0),
    0
  );
  const totalProfit = bales.reduce(
    (sum, bale) => sum + Number(bale.profit || 0),
    0
  );
  const categoryCount = new Set(
    products.map((product) => product.category).filter(Boolean)
  ).size;
  const summaryCards = [
    ...(isAdmin
      ? [
          { label: "Total Income", value: formatMoney(totalCost + totalProfit) },
          { label: "Total Expenses", value: formatMoney(totalCost), accent: "red" },
          { label: "Net Profit", value: formatMoney(totalProfit), accent: "green" },
        ]
      : [
          {
            label: "Bales Received",
            value: bales.filter((bale) => bale.received !== false).length,
          },
          {
            label: "Orders Pending",
            value: bales.filter((bale) => bale.received === false).length,
          },
        ]),
    { label: "Products", value: products.length },
    { label: "Categories", value: categoryCount },
    { label: "Suppliers", value: suppliers.length },
  ];

  const purchaseData = bales.slice(0, 6).map((bale) => {
    const items = Array.isArray(bale.items) ? bale.items : [];
    return {
      name:
        items.map((item) => item.type).filter(Boolean).join(", ") ||
        bale.supplier ||
        "Bale",
      qty: items.reduce(
        (sum, item) =>
          sum + Number(item.orderedQuantity ?? item.quantity ?? 0),
        0
      ) || Number(bale.stock || 0),
      date:
        (bale.received === false
          ? bale.orderDate
          : bale.date || bale.receivedAt) || "N/A",
      total: formatMoney(bale.cost),
    };
  });

  const salesGroups = products.reduce((groups, product) => {
    const category = product.category || "Uncategorized";
    const type = product.type || "Unnamed product";
    const key = `${category}\u0000${type}`;
    if (!groups[key]) {
      groups[key] = { category, type, stock: 0, sold: 0 };
    }
    groups[key].stock += Number(product.stocks || 0);
    groups[key].sold += Number(product.sold || 0);
    return groups;
  }, {});
  const salesData = Object.values(salesGroups);
  const maxPurchaseQuantity = Math.max(
    ...purchaseData.map((item) => item.qty),
    1
  );
  const highestSellingData = [...salesData]
    .sort((first, second) => second.sold - first.sold);
  const maxSalesQuantity = Math.max(
    ...highestSellingData.flatMap((item) => [item.stock, item.sold]),
    1
  );
  const newProducts = products.slice(0, 5).map((product) => ({
    name: product.type || "Unnamed product",
    category: product.category || "Uncategorized",
  }));

  const supplierTotals = Object.values(
    bales.reduce((groups, bale) => {
      const name = bale.supplier || "Unknown Supplier";
      if (!groups[name]) {
        groups[name] = { name, cost: 0, profit: 0 };
      }
      groups[name].cost += Number(bale.cost || 0);
      groups[name].profit += Number(bale.profit || 0);
      return groups;
    }, {})
  );
  const chartData = supplierTotals.map((supplier) => ({
    label: supplier.name,
    income: supplier.cost + supplier.profit,
    expenses: supplier.cost,
    profit: supplier.profit,
  }));

  // Chart configuration
  const chartWidth = 780;
  const chartHeight = 260;
  const chartStartX = 96;
  const chartEndX = 734;
  const chartStartY = 30;
  const chartEndY = 210;

  const chartSeries = [
    { key: "income", color: "#3d72ff" },
    { key: "expenses", color: "#32c39f" },
    { key: "profit", color: "#f0c04f" },
  ];

  // Calculate maximum chart value
  const maxValue = Math.max(
    ...chartData.flatMap((point) =>
      chartSeries.map((series) =>
        Number(point?.[series.key] || 0)
      )
    ),
    1
  );
  const yTicks = Array.from({ length: 10 }, (_, index) =>
    Math.round((maxValue * index) / 9)
  );

  // Generate chart points
  const getChartPoints = (key) =>
    chartData
      .map((point, index) => {
        const x =
          chartData.length > 1
            ? chartStartX +
              (index * (chartEndX - chartStartX)) /
                (chartData.length - 1)
            : chartStartX;

        const value = Number(point?.[key] || 0);

        const y =
          chartEndY -
          (value / maxValue) * (chartEndY - chartStartY);

        return `${x},${y}`;
      })
      .join(" ");

  return (
    <div className="dashboard-page">

      {/* Header */}
      <header className="dashboard-header">
        <div className="header-bar">
          <div className="welcome-text">
            WELCOME, {displayName.toUpperCase()}!
          </div>

          <div
            className="admin-pill"
            role="img"
            aria-label={`Signed in as ${displayName}${user?.role ? `, ${user.role}` : ""}`}
            title={user?.role || displayName}
          >
            {initials || "U"}
          </div>
        </div>
      </header>

      {loading && <p role="status">Loading dashboard data...</p>}
      {loadError && <p role="alert">{loadError}</p>}

      {/* Summary Cards */}
      <section className="stats-grid">
        {summaryCards.map((card, index) => (
          <div
            className={`stat-card ${card?.accent || "blue"}`}
            key={card?.label || index}
          >
            <div className="stat-label">
              {card?.label || "N/A"}
            </div>

            <div className="stat-value">
              {card?.value ?? 0}
            </div>
          </div>
        ))}
      </section>

      {/* Purchase and sales charts */}
      <section className="content-grid">

        {/* Latest Purchased Products */}
        <div className="panel">
          <div className="panel-header">
            <span>Latest Purchased Products</span>
            <a href="/">View All</a>
          </div>

          <div className="data-chart" aria-label="Latest purchases by quantity">
            {purchaseData.length > 0 ? (
              <>
                <p className="data-chart-caption">
                  {isAdmin
                    ? "Bar length shows quantity; total cost is listed per purchase."
                    : "Bar length shows the quantity purchased."}
                </p>
                <div className="data-chart-list">
                  {purchaseData.map((item, index) => {
                    const barWidth = Math.min(
                      100,
                      Math.max(0, (item.qty / maxPurchaseQuantity) * 100)
                    );

                    return (
                      <div
                        className="purchase-chart-item"
                        key={`${item?.name || "purchase"}-${index}`}
                      >
                        <div className="data-chart-item-heading">
                          <strong>{item?.name ?? "N/A"}</strong>
                          <span>{item?.date ?? "N/A"}</span>
                        </div>
                        <div className="data-chart-item-values">
                          <span>{item?.qty ?? 0} items</span>
                          {isAdmin && <strong>{item?.total ?? "₱0.00"}</strong>}
                        </div>
                        <div
                          className="data-chart-track"
                          role="progressbar"
                          aria-label={`${item?.name ?? "Purchase"} quantity`}
                          aria-valuemin="0"
                          aria-valuemax={maxPurchaseQuantity}
                          aria-valuenow={item?.qty ?? 0}
                        >
                          <div
                            className="data-chart-fill purchase-chart-fill"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="empty-chart-message">No purchase records found.</p>
            )}
          </div>
        </div>

        {/* Highest Selling Products */}
        <div className="panel">
          <div className="panel-header">
            <span>Highest Selling Products</span>
            <a href="/">View All</a>
          </div>

          <div className="sales-chart-legend" aria-label="Chart legend">
            <span><i className="sales-legend-stock" />Stock</span>
            <span><i className="sales-legend-sold" />Sold</span>
          </div>
          <div className="data-chart" aria-label="Top products by quantity sold">
            {highestSellingData.length > 0 ? (
              <>
                <p className="data-chart-caption">
                  Products are ranked by units sold.
                </p>
                <div className="data-chart-list">
                  {highestSellingData.map((item, index) => {
                    const stockWidth = Math.min(
                      100,
                      Math.max(0, (item.stock / maxSalesQuantity) * 100)
                    );
                    const soldWidth = Math.min(
                      100,
                      Math.max(0, (item.sold / maxSalesQuantity) * 100)
                    );

                    return (
                      <div
                        className="sales-chart-item"
                        key={`${item?.category || "sales"}-${item?.type || index}`}
                      >
                        <div className="data-chart-item-heading">
                          <strong>{item?.type ?? "N/A"}</strong>
                          <span>{item?.category ?? "N/A"}</span>
                        </div>
                        <div className="sales-chart-metrics">
                          <span>Stock: {item?.stock ?? 0}</span>
                          <span>Sold: {item?.sold ?? 0}</span>
                        </div>
                        <div
                          className="data-chart-track"
                          role="progressbar"
                          aria-label={`${item?.type ?? "Product"} stock`}
                          aria-valuemin="0"
                          aria-valuemax={maxSalesQuantity}
                          aria-valuenow={item?.stock ?? 0}
                        >
                          <div
                            className="data-chart-fill stock-chart-fill"
                            style={{ width: `${stockWidth}%` }}
                          />
                        </div>
                        <div
                          className="data-chart-track"
                          role="progressbar"
                          aria-label={`${item?.type ?? "Product"} sold`}
                          aria-valuemin="0"
                          aria-valuemax={maxSalesQuantity}
                          aria-valuenow={item?.sold ?? 0}
                        >
                          <div
                            className="data-chart-fill sold-chart-fill"
                            style={{ width: `${soldWidth}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="empty-chart-message">No sales records found.</p>
            )}
          </div>
        </div>

        {/* New Added Products */}
        <div className="panel">
          <div className="panel-header">
            <span>New Added Products</span>
            <a href="/">View All</a>
          </div>

          <ul className="product-list">
            {newProducts.length > 0 ? (
              newProducts.map((product, index) => {
                const productName =
                  typeof product === "string"
                    ? product
                    : product?.name || "Unnamed Product";

                const productCategory =
                  typeof product === "object" && product !== null
                    ? product.category || "Tops"
                    : "Tops";

                return (
                  <li key={`${productName}-${index}`}>
                    <span>{productName}</span>
                    <span className="product-tag">
                      {productCategory}
                    </span>
                  </li>
                );
              })
            ) : (
              <li>No new products found.</li>
            )}
          </ul>
        </div>

      </section>

      {isAdmin && (
        <>
          {/* Financial Overview Chart */}
          <section className="chart-panel">

        <div className="chart-header">

          <div className="chart-title-wrap">
            <span className="chart-check" aria-hidden="true" />
            <h3>Financial Overview</h3>
          </div>

          <div className="chart-tabs">
            <button className="tab active">Day</button>
            <button className="tab">Week</button>
            <button className="tab">Month</button>
            <button className="tab">Annual</button>
          </div>

          <div className="chart-legend">
            <span>
              <i className="legend blue" />
              Income
            </span>

            <span>
              <i className="legend green" />
              Expenses
            </span>

            <span>
              <i className="legend yellow" />
              Profit
            </span>
          </div>

        </div>

        <div className="chart-box">

          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            preserveAspectRatio="none"
            className="chart-svg"
          >

            {/* Horizontal Grid Lines */}
            {[...Array(8)].map((_, index) => (
              <line
                key={`grid-${index}`}
                x1="50"
                x2="760"
                y1={30 + index * 26}
                y2={30 + index * 26}
                stroke="#d9dfe8"
                strokeWidth="1"
              />
            ))}

            {/* Chart Axes */}
            <line
              x1="50"
              y1="20"
              x2="50"
              y2="220"
              stroke="#b8c0cc"
              strokeWidth="1"
            />

            <line
              x1="50"
              y1="220"
              x2="760"
              y2="220"
              stroke="#b8c0cc"
              strokeWidth="1"
            />

            {/* Y-Axis Labels */}
            {yTicks.slice(0, 10).map((tick, index) => (
              <text
                key={`${tick}-${index}`}
                x="14"
                y={218 - index * 20}
                fontSize="11"
                fill="#798399"
              >
                {tick}
              </text>
            ))}

            {/* X-Axis Labels */}
            {chartData.map((point, index) => {
              const x =
                chartData.length > 1
                  ? chartStartX +
                    (index * (chartEndX - chartStartX)) /
                      (chartData.length - 1)
                  : chartStartX;

              return (
                <text
                  key={`${point?.label || "point"}-${index}`}
                  x={x}
                  y="240"
                  fontSize="11"
                  textAnchor="middle"
                  fill="#798399"
                >
                  {point?.label ?? ""}
                </text>
              );
            })}

            {/* Dynamic Chart Lines */}
            {chartSeries.map((series) => (
              <polyline
                key={series.key}
                fill="none"
                stroke={series.color}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={getChartPoints(series.key)}
              />
            ))}

          </svg>

        </div>
          </section>
        </>
      )}

    </div>
  );
}

export default Dashboard;
