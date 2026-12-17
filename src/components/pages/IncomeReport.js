import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, FileText, Mail, Printer } from "lucide-react";
import { getBales } from "../../services.js/baleService";
import Loading from "../layout/Loading";
import "../../assets/css/IncomeReport.css";

const PERIODS = [
  { value: "all", label: "All time" },
  { value: "day", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
];

const COLORS = [
  "#3b5bd0",
  "#12a874",
  "#e0a100",
  "#e0483f",
  "#8b5cf6",
  "#0891b2",
  "#db2777",
  "#64748b",
];

const wholeMoney = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 });
const centsMoney = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const compact = new Intl.NumberFormat("en-PH", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const formatMoney = (amount) => {
  const value = Math.round(Number(amount || 0) * 100) / 100;
  const text = (Number.isInteger(value) ? wholeMoney : centsMoney).format(Math.abs(value));
  return `${value < 0 ? "-" : ""}₱${text}`;
};
const formatCompact = (amount) => `₱${compact.format(Number(amount || 0))}`;

// A received bale counts on the day it arrived; an order on the day it was placed.
const baleDate = (bale) => (bale.received === false ? bale.orderDate : bale.date);

function parseDay(value) {
  const match = String(value || "")
    .slice(0, 10)
    .match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? new Date(+match[1], +match[2] - 1, +match[3]) : null;
}

function periodStart(period) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "day") return today;
  if (period === "week") {
    today.setDate(today.getDate() - ((today.getDay() + 6) % 7)); // Monday
    return today;
  }
  if (period === "month") return new Date(now.getFullYear(), now.getMonth(), 1);
  if (period === "year") return new Date(now.getFullYear(), 0, 1);
  return null;
}

function inPeriod(bale, period) {
  if (period === "all") return true;
  const day = parseDay(baleDate(bale));
  if (!day) return false;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return day >= periodStart(period) && day <= today;
}

// Spreadsheet programs run text that starts with these characters as a formula.
const csvCell = (value) => {
  let text = String(value ?? "");
  if (typeof value === "string" && /^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

function IncomeReport() {
  const [period, setPeriod] = useState("all");
  const [bales, setBales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadTick, setLoadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");

    getBales()
      .then((data) => {
        if (active) setBales(data);
      })
      .catch((error) => {
        console.error("Unable to load income report data:", error);
        if (active) setLoadError("Unable to load report data from the server.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadTick]);

  const periodLabel = PERIODS.find((entry) => entry.value === period).label;

  const report = useMemo(() => {
    const groups = {};
    let records = 0;
    for (const bale of bales) {
      if (!inPeriod(bale, period)) continue;
      records += 1;
      const name = bale.supplier || "Unknown Supplier";
      groups[name] ??= { name, cost: 0, profit: 0 };
      groups[name].cost += Number(bale.cost || 0);
      groups[name].profit += Number(bale.profit || 0);
    }

    // Income = cost + net profit, as before.
    const suppliers = Object.values(groups).map((item) => ({
      ...item,
      income: item.cost + item.profit,
    }));
    const totalCost = suppliers.reduce((sum, item) => sum + item.cost, 0);
    const netProfit = suppliers.reduce((sum, item) => sum + item.profit, 0);
    const totalIncome = totalCost + netProfit;
    const margin = totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0;
    const share = (amount) => (totalIncome > 0 ? (amount / totalIncome) * 100 : 0);

    let running = 0;
    const slices = suppliers.map((item, index) => {
      const percentage = share(item.income);
      const slice = {
        ...item,
        percentage,
        color: COLORS[index % COLORS.length],
        start: running,
      };
      running += percentage;
      return slice;
    });

    return {
      records,
      suppliers: slices,
      totalCost,
      netProfit,
      totalIncome,
      margin,
      chartMax: Math.max(...suppliers.map((item) => item.income), 1),
    };
  }, [bales, period]);

  const { suppliers, totalCost, netProfit, totalIncome, margin, chartMax } = report;
  const expenseRows = [
    { name: "Cost of Bales", amount: totalCost, percentage: totalCost > 0 ? 100 : 0 },
  ];
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((fraction) => chartMax * fraction);

  const exportReport = () => {
    const rows = [
      ["INCOME REPORT"],
      ["Period", periodLabel],
      ["Category", "Description", "Amount"],
      ...suppliers.map((item) => ["Income", item.name, item.income]),
      ...expenseRows.map((item) => ["Expenses", item.name, item.amount]),
      ["Summary", "Total Income", totalIncome],
      ["Summary", "Total Expenses", totalCost],
      ["Summary", "Net Profit", netProfit],
      ["Summary", "Profit Margin", `${margin.toFixed(2)}%`],
    ];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Income_Report.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const emailReport = () => {
    const subject = encodeURIComponent("Income Report");
    const body = encodeURIComponent(
      `INCOME REPORT (${periodLabel})\n\n` +
        `Total Income: ${formatMoney(totalIncome)}\n` +
        `Total Expenses: ${formatMoney(totalCost)}\n` +
        `Net Profit: ${formatMoney(netProfit)}\n` +
        `Profit Margin: ${margin.toFixed(2)}%\n\n` +
        `Export the report to CSV and attach it before sending.`
    );
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const donut =
    suppliers.length > 0 && totalIncome > 0
      ? `conic-gradient(${suppliers
          .map(
            (item) =>
              `${item.color} ${item.start}% ${item.start + item.percentage}%`
          )
          .join(", ")})`
      : "#e5e7eb";

  const hasData = !loadError && report.records > 0;

  return (
    <div className="income-report-page">
      <div className="ir-content">
        <div className="ir-title-row">
          <div className="ir-title-text">
            <h1>Income Report</h1>
            <p>Income, expenses and profit from your bale records.</p>
          </div>
          <div className="ir-title-actions">
            <select
              className="ir-select"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              aria-label="Report period"
            >
              {PERIODS.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {entry.label}
                </option>
              ))}
            </select>
            <div className="ir-btn-group">
              <button
                type="button"
                className="ir-btn ir-btn-primary"
                onClick={exportReport}
                disabled={!hasData}
              >
                <Download size={18} aria-hidden="true" />
                Export
              </button>
              <button
                type="button"
                className="ir-btn ir-btn-secondary"
                onClick={() => window.print()}
                disabled={!hasData}
              >
                <Printer size={18} aria-hidden="true" />
                Print
              </button>
              <button
                type="button"
                className="ir-btn ir-btn-secondary"
                onClick={emailReport}
                disabled={!hasData}
              >
                <Mail size={18} aria-hidden="true" />
                Email
              </button>
            </div>
          </div>
        </div>

        <section className="ir-summary" aria-label="Summary">
          <div className="ir-card ir-card-income">
            <span className="ir-card-label">Total income</span>
            <span className="ir-card-value">{formatMoney(totalIncome)}</span>
          </div>
          <div className="ir-card ir-card-expenses">
            <span className="ir-card-label">Total expenses</span>
            <span className="ir-card-value">{formatMoney(totalCost)}</span>
          </div>
          <div className={`ir-card ir-card-profit ${netProfit < 0 ? "negative" : ""}`}>
            <span className="ir-card-label">Net profit</span>
            <span className="ir-card-value">{formatMoney(netProfit)}</span>
          </div>
          <div className="ir-card ir-card-margin">
            <span className="ir-card-label">Profit margin</span>
            <span className="ir-card-value">{margin.toFixed(2)}%</span>
          </div>
        </section>

        {loadError && (
          <div className="ir-state ir-state-error" role="alert">
            <div className="ir-state-icon">
              <AlertTriangle size={28} aria-hidden="true" />
            </div>
            <h2>Couldn't load the report</h2>
            <p>{loadError}</p>
            <button
              type="button"
              className="ir-btn ir-btn-primary"
              onClick={() => setLoadTick((tick) => tick + 1)}
            >
              Try again
            </button>
          </div>
        )}

        {!loadError && !loading && report.records === 0 && (
          <div className="ir-state">
            <div className="ir-state-icon">
              <FileText size={28} aria-hidden="true" />
            </div>
            <h2>{period === "all" ? "No report data yet" : "No records for this period"}</h2>
            <p>
              {period === "all"
                ? "Order or receive a bale and it will appear in this report."
                : `There are no bale records for "${periodLabel.toLowerCase()}". Try a longer period.`}
            </p>
            {period !== "all" && (
              <button
                type="button"
                className="ir-btn ir-btn-secondary"
                onClick={() => setPeriod("all")}
              >
                Show all time
              </button>
            )}
          </div>
        )}

        {hasData && (
          <>
            <section className="ir-panel ir-chart-panel" aria-labelledby="chart-title">
              <div className="ir-panel-header">
                <h2 id="chart-title">Income vs expenses by supplier</h2>
                <ul className="ir-chart-legend" aria-label="Chart key">
                  <li>
                    <i className="ir-key-income" />
                    Income
                  </li>
                  <li>
                    <i className="ir-key-expenses" />
                    Expenses
                  </li>
                  <li>
                    <i className="ir-key-profit" />
                    Profit
                  </li>
                </ul>
              </div>

              <div
                className="ir-chart-scroll"
                role="region"
                aria-label="Bar chart, scrolls sideways when there are many suppliers"
                tabIndex={0}
              >
                <div
                  className="ir-chart"
                  style={{ minWidth: `${suppliers.length * 96 + 72}px` }}
                  role="img"
                  aria-label={`Bar chart of income, expenses and profit for ${suppliers.length} ${
                    suppliers.length === 1 ? "supplier" : "suppliers"
                  }. The same figures are listed in the income statement.`}
                >
                  <div className="ir-y-axis" aria-hidden="true">
                    {ticks.map((value, index) => (
                      <span key={index}>{formatCompact(value)}</span>
                    ))}
                  </div>
                  <div className="ir-plot" aria-hidden="true">
                    <div className="ir-grid-lines">
                      {ticks.map((_, index) => (
                        <div key={index} />
                      ))}
                    </div>
                    <div
                      className="ir-columns"
                      style={{
                        gridTemplateColumns: `repeat(${suppliers.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {suppliers.map((item) => (
                        <div className="ir-column" key={item.name}>
                          <div className="ir-bars">
                            {[
                              ["income", item.income, "Income"],
                              ["expenses", item.cost, "Expenses"],
                              ["profit", Math.max(item.profit, 0), "Profit"],
                            ].map(([kind, value, label]) => (
                              <div
                                key={kind}
                                className={`ir-bar ir-bar-${kind}`}
                                style={{ height: `${(value / chartMax) * 100}%` }}
                                title={`${item.name} — ${label}: ${formatMoney(
                                  kind === "profit" ? item.profit : value
                                )}`}
                              />
                            ))}
                          </div>
                          <span className="ir-x-label" title={item.name}>
                            {item.name}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <p className="ir-note">Grouped by supplier using the bale records in this period.</p>
            </section>

            <div className="ir-details">
              <section className="ir-panel ir-statement" aria-labelledby="statement-title">
                <div className="ir-panel-header">
                  <h2 id="statement-title">Income statement</h2>
                  <span className="ir-chip">
                    {period === "all" ? "All available records" : periodLabel}
                  </span>
                </div>
                <div className="ir-statement-body">
                  <h3 className="ir-statement-title ir-income-title">Income</h3>
                  {suppliers.map((item) => (
                    <div className="ir-row" key={item.name}>
                      <span>{item.name}</span>
                      <strong className="ir-positive">{formatMoney(item.income)}</strong>
                    </div>
                  ))}
                  <div className="ir-row ir-total">
                    <strong>Total income</strong>
                    <strong className="ir-positive">{formatMoney(totalIncome)}</strong>
                  </div>

                  <h3 className="ir-statement-title ir-expense-title">Expenses</h3>
                  {expenseRows.map((item) => (
                    <div className="ir-row" key={item.name}>
                      <span>{item.name}</span>
                      <strong className="ir-negative">{formatMoney(item.amount)}</strong>
                    </div>
                  ))}
                  <div className="ir-row ir-total">
                    <strong>Total expenses</strong>
                    <strong className="ir-negative">{formatMoney(totalCost)}</strong>
                  </div>

                  <div className="ir-net-banner">
                    <span>Net profit (income − expenses)</span>
                    <strong>{formatMoney(netProfit)}</strong>
                  </div>
                </div>
              </section>

              <div className="ir-side">
                <section className="ir-panel" aria-labelledby="breakdown-title">
                  <div className="ir-panel-header">
                    <h2 id="breakdown-title">Income breakdown</h2>
                  </div>
                  <div className="ir-breakdown">
                    <div className="ir-donut" style={{ background: donut }} aria-hidden="true" />
                    <ul className="ir-legend">
                      {suppliers.map((item) => (
                        <li key={item.name}>
                          <i style={{ backgroundColor: item.color }} aria-hidden="true" />
                          <span className="ir-legend-name">{item.name}</span>
                          <strong>{item.percentage.toFixed(1)}%</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                <section className="ir-panel" aria-labelledby="expenses-title">
                  <div className="ir-panel-header">
                    <h2 id="expenses-title">Expenses breakdown</h2>
                  </div>
                  <ul className="ir-expense-list">
                    {expenseRows.map((item) => (
                      <li className="ir-expense" key={item.name}>
                        <span className="ir-expense-name">{item.name}</span>
                        <span className="ir-expense-amount">{formatMoney(item.amount)}</span>
                        <div className="ir-progress" aria-hidden="true">
                          <div style={{ width: `${item.percentage}%` }} />
                        </div>
                        <span className="ir-expense-percent">{item.percentage}%</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          </>
        )}
      </div>

      {loading && <Loading message="Loading report data..." />}
    </div>
  );
}

export default IncomeReport;