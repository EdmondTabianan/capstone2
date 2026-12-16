import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useOutletContext } from "react-router-dom";
import "../../assets/css/Suppliers.css";
import Loading from "../layout/Loading";
import {
  getSuppliers,
  saveSuppliers,
} from "../../services.js/supplierService";

const PAGE_SIZE = 10;

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

const emptySupplierForm = {
  name: "",
  contact: "",
  address: "",
  notes: "",
  status: "ACTIVE",
};

const SORT_OPTIONS = [
  { value: "name:asc", label: "Name (A–Z)" },
  { value: "name:desc", label: "Name (Z–A)" },
  { value: "bales:desc", label: "Bales (most first)" },
  { value: "bales:asc", label: "Bales (fewest first)" },
  { value: "spent:desc", label: "Total spent (highest first)", adminOnly: true },
  { value: "spent:asc", label: "Total spent (lowest first)", adminOnly: true },
];

// ---------- Small helpers ----------

const text = (value) =>
  value === null || value === undefined ? "" : String(value);

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const formatPeso = (value) => {
  const amount = toNumber(value);
  return `₱${amount.toLocaleString("en-PH", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

const getStatus = (supplier) => text(supplier.status).toUpperCase() || "ACTIVE";

const statusLabel = (status) =>
  status.charAt(0) + status.slice(1).toLowerCase();

// The contact field may hold a phone number or an email address.
const getContactHref = (contact) => {
  const value = text(contact).trim();
  if (!value) return "";
  if (value.includes("@")) return `mailto:${value}`;
  const dialable = value.replace(/[^\d+]/g, "");
  return dialable.length >= 3 ? `tel:${dialable}` : "";
};

// TODO: the backend should assign supplier IDs. This temporary client-side ID
// only exists until supplier writes are implemented in the API.
// crypto.randomUUID() needs a secure context, so fall back on plain HTTP/LAN.
const makeSupplierId = (existingIds) => {
  let id;
  do {
    const random =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 8)
        : Math.random().toString(36).slice(2, 10).padEnd(8, "0");
    id = `SUP-${random.toUpperCase()}`;
  } while (existingIds.has(id));
  return id;
};

const compareNames = (first, second) =>
  text(first.name).localeCompare(text(second.name), undefined, {
    sensitivity: "base",
  });

const makeComparator = (sortKey, direction) => (first, second) => {
  let result = 0;
  if (sortKey === "bales" || sortKey === "spent") {
    result = toNumber(first[sortKey]) - toNumber(second[sortKey]);
  } else {
    result = compareNames(first, second);
  }
  if (result === 0) return compareNames(first, second);
  return direction === "desc" ? -result : result;
};

const formFromSupplier = (supplier) => ({
  name: text(supplier.name),
  contact: text(supplier.contact),
  address: text(supplier.address),
  // Older saved data used the literal "No notes" as a placeholder value.
  notes: text(supplier.notes) === "No notes" ? "" : text(supplier.notes),
  status: getStatus(supplier),
});

// ---------- Dialog shell: focus trap, Escape, focus return ----------

function SupplierDialog({
  role = "dialog",
  labelId,
  descId,
  canDismiss = true,
  onClose,
  returnFocusRef,
  fallbackFocusRef,
  children,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    // The opener is recorded before the dialog mounts, so read it up front.
    const trigger = returnFocusRef?.current;
    const fallback = fallbackFocusRef?.current;
    document.body.classList.add("supplier-scroll-lock");
    const initialTarget =
      dialog.querySelector("[data-autofocus]") ||
      dialog.querySelector(FOCUSABLE_SELECTOR);
    initialTarget?.focus();

    return () => {
      document.body.classList.remove("supplier-scroll-lock");
      if (trigger && trigger.isConnected) {
        trigger.focus();
      } else {
        fallback?.focus();
      }
    };
  }, [returnFocusRef, fallbackFocusRef]);

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      if (canDismiss) {
        event.stopPropagation();
        onClose();
      }
      return;
    }
    if (event.key !== "Tab") return;

    const dialog = dialogRef.current;
    const focusable = [...dialog.querySelectorAll(FOCUSABLE_SELECTOR)];
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    const inside = dialog.contains(active);

    if (event.shiftKey && (active === first || !inside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !inside)) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="supplier-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && canDismiss) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={dialogRef}
        className="supplier-modal"
        role={role}
        aria-modal="true"
        aria-labelledby={labelId}
        aria-describedby={descId}
      >
        {children}
      </div>
    </div>
  );
}

function StatusPill({ status }) {
  return (
    <span className={`supplier-status ${status.toLowerCase()}`}>
      {statusLabel(status)}
    </span>
  );
}

function ContactValue({ contact }) {
  const value = text(contact).trim();
  if (!value) return <span className="supplier-placeholder">Not provided</span>;
  const href = getContactHref(value);
  return href ? (
    <a className="supplier-contact-link" href={href}>
      {value}
    </a>
  ) : (
    <span>{value}</span>
  );
}

// ---------- Page ----------

function Supplier() {
  const { user } = useOutletContext() || {};
  const isAdmin = user?.role === "Admin";

  const [suppliers, setSuppliers] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const skipInitialSupplierSaveRef = useRef(true);

  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | error
  const [saveError, setSaveError] = useState("");
  const saveTicketRef = useRef(0);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [sort, setSort] = useState("name:asc");
  const [page, setPage] = useState(1);

  const [dialog, setDialog] = useState(null); // { type, mode?, id? }
  const [form, setForm] = useState(emptySupplierForm);
  const [initialForm, setInitialForm] = useState(emptySupplierForm);
  const [nameError, setNameError] = useState("");

  const titleRef = useRef(null);
  const triggerRef = useRef(null);
  const nameInputRef = useRef(null);

  // ----- Loading -----

  const loadSuppliers = useCallback(() => {
    setIsLoading(true);
    setLoadError("");
    getSuppliers()
      .then((data) => {
        setSuppliers(Array.isArray(data) ? data : []);
        setLoaded(true);
      })
      .catch((error) => {
        console.error("Unable to load suppliers:", error);
        setLoadError(
          error?.message || "Something went wrong while loading suppliers."
        );
      })
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  // ----- Saving (whole-array save, skipped until the first load completes) -----

  const persistSuppliers = useCallback((list) => {
    saveTicketRef.current += 1;
    const ticket = saveTicketRef.current;
    setSaveState("saving");
    setSaveError("");

    saveSuppliers(list)
      .then(() => {
        if (ticket === saveTicketRef.current) setSaveState("saved");
      })
      .catch((error) => {
        console.error("Unable to save suppliers:", error);
        if (ticket === saveTicketRef.current) {
          setSaveState("error");
          setSaveError(error?.message || "");
        }
      });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (skipInitialSupplierSaveRef.current) {
      skipInitialSupplierSaveRef.current = false;
      return;
    }

    persistSuppliers(suppliers);
  }, [suppliers, loaded, persistSuppliers]);

  useEffect(() => {
    if (saveState !== "saved") return undefined;
    const timer = window.setTimeout(() => setSaveState("idle"), 3000);
    return () => window.clearTimeout(timer);
  }, [saveState]);

  // ----- Derived data -----

  const totalSuppliers = suppliers.length;
  const totalBales = suppliers.reduce(
    (sum, supplier) => sum + toNumber(supplier.bales),
    0
  );
  const activeSuppliers = suppliers.filter(
    (supplier) => getStatus(supplier) === "ACTIVE"
  ).length;
  const totalSpent = suppliers.reduce(
    (sum, supplier) => sum + toNumber(supplier.spent),
    0
  );

  const sortedSuppliers = useMemo(() => {
    const query = search.trim().toLowerCase();
    const queryDigits = query.replace(/\D/g, "");
    const [sortKey, direction] = sort.split(":");

    return suppliers
      .filter((supplier) => {
        const contact = text(supplier.contact).toLowerCase();
        const matchesSearch =
          !query ||
          text(supplier.name).toLowerCase().includes(query) ||
          text(supplier.id).toLowerCase().includes(query) ||
          contact.includes(query) ||
          (queryDigits.length > 0 &&
            contact.replace(/\D/g, "").includes(queryDigits)) ||
          text(supplier.address).toLowerCase().includes(query);
        const matchesStatus = status === "ALL" || getStatus(supplier) === status;
        return matchesSearch && matchesStatus;
      })
      .sort(makeComparator(sortKey, direction));
  }, [suppliers, search, status, sort]);

  const total = sortedSuppliers.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = total === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(safePage * PAGE_SIZE, total);
  const visibleSuppliers = sortedSuppliers.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );
  const hasFilters = search.trim() !== "" || status !== "ALL";

  // ----- Filters and sorting -----

  const updateSearch = (value) => {
    setSearch(value);
    setPage(1);
  };

  const updateStatus = (value) => {
    setStatus(value);
    setPage(1);
  };

  const updateSort = (value) => {
    setSort(value);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch("");
    setStatus("ALL");
    setPage(1);
  };

  const handleSortHeader = (key) => {
    const [currentKey, currentDirection] = sort.split(":");
    const nextDirection =
      currentKey === key
        ? currentDirection === "asc"
          ? "desc"
          : "asc"
        : key === "name"
          ? "asc"
          : "desc";
    updateSort(`${key}:${nextDirection}`);
  };

  const renderSortHeader = (label, key, className = "") => {
    const [currentKey, currentDirection] = sort.split(":");
    const active = currentKey === key;
    const ariaSort = active
      ? currentDirection === "asc"
        ? "ascending"
        : "descending"
      : "none";
    const Icon = active
      ? currentDirection === "asc"
        ? ArrowUp
        : ArrowDown
      : ArrowUpDown;

    return (
      <th scope="col" aria-sort={ariaSort} className={className}>
        <button
          type="button"
          className="supplier-sort-btn"
          onClick={() => handleSortHeader(key)}
        >
          {label}
          <Icon size={14} aria-hidden="true" />
        </button>
      </th>
    );
  };

  // ----- Dialogs -----

  const closeDialog = useCallback(() => {
    setDialog(null);
    setNameError("");
  }, []);

  const handleOpenAdd = (event) => {
    triggerRef.current = event.currentTarget;
    setForm(emptySupplierForm);
    setInitialForm(emptySupplierForm);
    setNameError("");
    setDialog({ type: "form", mode: "add" });
  };

  const handleOpenEdit = (supplier, event) => {
    triggerRef.current = event.currentTarget;
    const values = formFromSupplier(supplier);
    setForm(values);
    setInitialForm(values);
    setNameError("");
    setDialog({ type: "form", mode: "edit", id: supplier.id });
  };

  const handleOpenView = (supplier, event) => {
    triggerRef.current = event.currentTarget;
    setDialog({ type: "view", id: supplier.id });
  };

  const handleOpenDelete = (supplier, event) => {
    triggerRef.current = event.currentTarget;
    setDialog({ type: "delete", id: supplier.id });
  };

  const isFormDirty = Object.keys(emptySupplierForm).some(
    (field) => form[field] !== initialForm[field]
  );

  const handleFieldChange = (field) => (event) => {
    const { value } = event.target;
    setForm((previous) => ({ ...previous, [field]: value }));
    if (field === "name") setNameError("");
  };

  const handleSubmitForm = (event) => {
    event.preventDefault();
    const name = form.name.trim();

    if (!name) {
      setNameError("Supplier name is required.");
      nameInputRef.current?.focus();
      return;
    }

    const values = {
      name,
      contact: form.contact.trim(),
      address: form.address.trim(),
      notes: form.notes.trim(),
    };

    if (dialog?.mode === "edit") {
      setSuppliers((previous) =>
        previous.map((item) =>
          item.id === dialog.id
            ? { ...item, ...values, status: form.status }
            : item
        )
      );
    } else {
      const supplierToAdd = {
        id: makeSupplierId(new Set(suppliers.map((item) => item.id))),
        ...values,
        status: "ACTIVE",
        bales: 0,
        spent: 0,
      };
      setSuppliers((previous) => [...previous, supplierToAdd]);
    }
    closeDialog();
  };

  const handleConfirmDelete = () => {
    if (dialog?.type !== "delete") return;
    setSuppliers((previous) =>
      previous.filter((supplier) => supplier.id !== dialog.id)
    );
    closeDialog();
  };

  const activeSupplier =
    dialog && dialog.id !== undefined
      ? suppliers.find((supplier) => supplier.id === dialog.id)
      : null;

  const visibleSortOptions = SORT_OPTIONS.filter(
    (option) => isAdmin || !option.adminOnly
  );

  // ----- Render -----

  return (
    <section className="supplier-page" aria-labelledby="supplier-page-title">
      {isLoading && <Loading message="Loading suppliers..." />}

      <div className="supplier-content">
        {/* Title */}
        <div className="supplier-title-row">
          <div className="supplier-title-text">
            <h1 id="supplier-page-title" ref={titleRef} tabIndex={-1}>
              Supplier Management
            </h1>
            <p>Manage supplier information and records</p>
          </div>

          <div className="supplier-title-actions">
            <div
              className={`supplier-save-status ${saveState}`}
              role="status"
              aria-live="polite"
            >
              {saveState === "saving" && <span>Saving…</span>}
              {saveState === "saved" && (
                <span>
                  <Check size={14} aria-hidden="true" /> Saved
                </span>
              )}
              {saveState === "error" && (
                <span>
                  <AlertTriangle size={14} aria-hidden="true" /> Couldn't save
                  {saveError ? ` (${saveError})` : ""}.{" "}
                  <button
                    type="button"
                    className="supplier-link-btn"
                    onClick={() => persistSuppliers(suppliers)}
                  >
                    Retry
                  </button>
                </span>
              )}
            </div>

            {isAdmin && loaded && (
              <button
                type="button"
                className="supplier-btn supplier-btn-primary supplier-add-btn"
                onClick={handleOpenAdd}
              >
                <Plus size={18} aria-hidden="true" />
                Add Supplier
              </button>
            )}
          </div>
        </div>

        {/* Load error */}
        {loadError && !loaded && (
          <div className="supplier-state supplier-state-error" role="alert">
            <span className="supplier-state-icon">
              <AlertTriangle size={28} aria-hidden="true" />
            </span>
            <h2>Couldn't load suppliers</h2>
            <p>{loadError}</p>
            <button
              type="button"
              className="supplier-btn supplier-btn-primary"
              onClick={loadSuppliers}
            >
              Retry
            </button>
          </div>
        )}

        {loaded && (
          <>
            {/* Summary cards */}
            <div className="supplier-summary">
              <div className="supplier-card">
                <div className="supplier-card-label">Total suppliers</div>
                <div className="supplier-card-value">{totalSuppliers}</div>
              </div>

              <div className="supplier-card">
                <div className="supplier-card-label">Total bales</div>
                <div className="supplier-card-value">{totalBales}</div>
              </div>

              <button
                type="button"
                className={`supplier-card supplier-card-button ${
                  status === "ACTIVE" ? "selected" : ""
                }`}
                aria-pressed={status === "ACTIVE"}
                onClick={() =>
                  updateStatus(status === "ACTIVE" ? "ALL" : "ACTIVE")
                }
              >
                <span className="supplier-card-label">Active suppliers</span>
                <span className="supplier-card-value">{activeSuppliers}</span>
                <span className="supplier-card-hint">
                  {status === "ACTIVE" ? "Showing active only" : "Tap to filter"}
                </span>
              </button>

              {isAdmin && (
                <div className="supplier-card">
                  <div className="supplier-card-label">Total spent</div>
                  <div className="supplier-card-value">
                    {formatPeso(totalSpent)}
                  </div>
                </div>
              )}
            </div>

            {/* Search, filter, sort */}
            <div className="supplier-toolbar">
              <div className="supplier-search">
                <Search
                  className="supplier-search-icon"
                  size={18}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search suppliers by name, ID, contact or address"
                  placeholder="Search suppliers..."
                  value={search}
                  onChange={(event) => updateSearch(event.target.value)}
                  autoComplete="off"
                />
                {search && (
                  <button
                    type="button"
                    className="supplier-search-clear"
                    aria-label="Clear search"
                    onClick={() => updateSearch("")}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>

              <select
                className="supplier-select"
                aria-label="Filter by status"
                value={status}
                onChange={(event) => updateStatus(event.target.value)}
              >
                <option value="ALL">All status</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              <select
                className="supplier-select supplier-sort-select"
                aria-label="Sort suppliers"
                value={sort}
                onChange={(event) => updateSort(event.target.value)}
              >
                {visibleSortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    Sort: {option.label}
                  </option>
                ))}
              </select>
            </div>

            {/* List */}
            {suppliers.length === 0 ? (
              <div className="supplier-state">
                <span className="supplier-state-icon">
                  <Truck size={28} aria-hidden="true" />
                </span>
                <h2>No suppliers yet</h2>
                <p>
                  {isAdmin
                    ? "Add your first supplier to start recording bale orders."
                    : "No suppliers have been added yet."}
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    className="supplier-btn supplier-btn-primary"
                    onClick={handleOpenAdd}
                  >
                    <Plus size={18} aria-hidden="true" />
                    Add supplier
                  </button>
                )}
              </div>
            ) : total === 0 ? (
              <div className="supplier-state">
                <span className="supplier-state-icon">
                  <Search size={28} aria-hidden="true" />
                </span>
                <h2>No matching suppliers</h2>
                <p>Try a different search or status filter.</p>
                {hasFilters && (
                  <button
                    type="button"
                    className="supplier-btn supplier-btn-secondary"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="supplier-table-container">
                  <table className="supplier-table">
                    <caption className="supplier-sr-only">
                      Suppliers, page {safePage} of {totalPages}
                    </caption>
                    <thead>
                      <tr>
                        {renderSortHeader("Supplier", "name")}
                        <th scope="col">Contact</th>
                        <th scope="col">Address</th>
                        <th scope="col">Notes</th>
                        {renderSortHeader("Bales", "bales", "supplier-th-num")}
                        {isAdmin &&
                          renderSortHeader(
                            "Total spent",
                            "spent",
                            "supplier-th-num"
                          )}
                        <th scope="col">Status</th>
                        <th scope="col" className="supplier-th-actions">
                          Actions
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {visibleSuppliers.map((supplier) => {
                        const supplierStatus = getStatus(supplier);
                        const name = text(supplier.name) || "Unnamed supplier";
                        const notes = text(supplier.notes);
                        const address = text(supplier.address);

                        return (
                          <tr key={supplier.id}>
                            <td
                              data-label="Supplier"
                              className="supplier-cell-name"
                            >
                              <div className="supplier-name">{name}</div>
                              <div className="supplier-id">
                                {text(supplier.id)}
                              </div>
                            </td>

                            <td data-label="Contact">
                              <ContactValue contact={supplier.contact} />
                            </td>

                            <td
                              data-label="Address"
                              className="supplier-cell-address"
                            >
                              {address || (
                                <span className="supplier-placeholder">
                                  Not provided
                                </span>
                              )}
                            </td>

                            <td
                              data-label="Notes"
                              className="supplier-cell-notes"
                            >
                              {notes && notes !== "No notes" ? (
                                <span className="supplier-notes-text">
                                  {notes}
                                </span>
                              ) : (
                                <span className="supplier-placeholder">
                                  No notes
                                </span>
                              )}
                            </td>

                            <td data-label="Bales" className="supplier-num">
                              {toNumber(supplier.bales)}
                            </td>

                            {isAdmin && (
                              <td
                                data-label="Total spent"
                                className="supplier-num"
                              >
                                {formatPeso(supplier.spent)}
                              </td>
                            )}

                            <td
                              data-label="Status"
                              className="supplier-cell-status"
                            >
                              <StatusPill status={supplierStatus} />
                            </td>

                            <td
                              data-label="Actions"
                              className="supplier-cell-actions"
                            >
                              <div className="supplier-actions">
                                <button
                                  type="button"
                                  className="supplier-icon-btn supplier-view"
                                  aria-label={`View ${name}`}
                                  title="View"
                                  onClick={(event) =>
                                    handleOpenView(supplier, event)
                                  }
                                >
                                  <Eye size={18} aria-hidden="true" />
                                  <span className="supplier-action-text">
                                    View
                                  </span>
                                </button>

                                {isAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      className="supplier-icon-btn supplier-edit"
                                      aria-label={`Edit ${name}`}
                                      title="Edit"
                                      onClick={(event) =>
                                        handleOpenEdit(supplier, event)
                                      }
                                    >
                                      <Pencil size={18} aria-hidden="true" />
                                      <span className="supplier-action-text">
                                        Edit
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      className="supplier-icon-btn supplier-delete"
                                      aria-label={`Delete ${name}`}
                                      title="Delete"
                                      onClick={(event) =>
                                        handleOpenDelete(supplier, event)
                                      }
                                    >
                                      <Trash2 size={18} aria-hidden="true" />
                                      <span className="supplier-action-text">
                                        Delete
                                      </span>
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="supplier-footer-row">
                  <p className="supplier-footer" aria-live="polite">
                    Showing {pageStart}–{pageEnd} of {total}
                    {hasFilters ? ` (filtered from ${suppliers.length})` : ""}
                  </p>

                  {totalPages > 1 && (
                    <nav
                      className="supplier-pagination"
                      aria-label="Supplier pages"
                    >
                      <button
                        type="button"
                        className="supplier-page-btn"
                        aria-label="Previous page"
                        disabled={safePage <= 1}
                        onClick={() => setPage(safePage - 1)}
                      >
                        <ChevronLeft size={18} aria-hidden="true" />
                      </button>
                      <span className="supplier-page-indicator">
                        Page {safePage} of {totalPages}
                      </span>
                      <button
                        type="button"
                        className="supplier-page-btn"
                        aria-label="Next page"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage(safePage + 1)}
                      >
                        <ChevronRight size={18} aria-hidden="true" />
                      </button>
                    </nav>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Add / Edit dialog */}
      {dialog?.type === "form" && (
        <SupplierDialog
          labelId="supplier-form-title"
          descId="supplier-form-desc"
          canDismiss={!isFormDirty}
          onClose={closeDialog}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
        >
          <form
            className="supplier-modal-form"
            onSubmit={handleSubmitForm}
            noValidate
          >
            <div className="supplier-modal-header">
              <div>
                <h2 id="supplier-form-title">
                  {dialog.mode === "edit" ? "Edit Supplier" : "Add Supplier"}
                </h2>
                <p id="supplier-form-desc">
                  {dialog.mode === "edit"
                    ? "Update this supplier's information."
                    : "Enter the supplier's contact information."}
                </p>
              </div>
              <button
                type="button"
                className="supplier-modal-close"
                aria-label="Close dialog"
                onClick={closeDialog}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="supplier-modal-body">
              {/* Supplier details are not the signed-in user's own data, so
                  browser autofill is turned off for these fields. */}
              <div className="supplier-field">
                <label htmlFor="supplier-name">
                  Supplier name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="supplier-name"
                  ref={nameInputRef}
                  data-autofocus
                  type="text"
                  value={form.name}
                  onChange={handleFieldChange("name")}
                  maxLength={100}
                  autoComplete="off"
                  autoCapitalize="words"
                  aria-required="true"
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? "supplier-name-error" : undefined}
                />
                {nameError && (
                  <p
                    id="supplier-name-error"
                    className="supplier-field-error"
                    role="alert"
                  >
                    {nameError}
                  </p>
                )}
              </div>

              <div className="supplier-field">
                <label htmlFor="supplier-contact">Contact number</label>
                <input
                  id="supplier-contact"
                  type="tel"
                  inputMode="tel"
                  value={form.contact}
                  onChange={handleFieldChange("contact")}
                  maxLength={100}
                  autoComplete="off"
                />
              </div>

              <div className="supplier-field">
                <label htmlFor="supplier-address">Address</label>
                <input
                  id="supplier-address"
                  type="text"
                  value={form.address}
                  onChange={handleFieldChange("address")}
                  maxLength={255}
                  autoComplete="off"
                />
              </div>

              <div className="supplier-field">
                <label htmlFor="supplier-notes">Notes</label>
                <textarea
                  id="supplier-notes"
                  rows="3"
                  value={form.notes}
                  onChange={handleFieldChange("notes")}
                  maxLength={500}
                  autoComplete="off"
                />
              </div>

              {dialog.mode === "edit" && (
                <div className="supplier-field">
                  <label htmlFor="supplier-status">Status</label>
                  <select
                    id="supplier-status"
                    value={form.status}
                    onChange={handleFieldChange("status")}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>
              )}
            </div>

            <div className="supplier-modal-actions">
              <button
                type="button"
                className="supplier-btn supplier-btn-secondary"
                onClick={closeDialog}
              >
                Cancel
              </button>
              <button type="submit" className="supplier-btn supplier-btn-primary">
                {dialog.mode === "edit" ? "Save changes" : "Save supplier"}
              </button>
            </div>
          </form>
        </SupplierDialog>
      )}

      {/* Read-only details */}
      {dialog?.type === "view" && activeSupplier && (
        <SupplierDialog
          labelId="supplier-view-title"
          descId="supplier-view-desc"
          onClose={closeDialog}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
        >
          <div className="supplier-modal-header">
            <div>
              <h2 id="supplier-view-title">
                {text(activeSupplier.name) || "Unnamed supplier"}
              </h2>
              <p id="supplier-view-desc">
                Supplier details · {text(activeSupplier.id)}
              </p>
            </div>
            <button
              type="button"
              className="supplier-modal-close"
              aria-label="Close dialog"
              onClick={closeDialog}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          <div className="supplier-modal-body">
            <dl className="supplier-details">
              <div>
                <dt>Supplier ID</dt>
                <dd>{text(activeSupplier.id)}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <StatusPill status={getStatus(activeSupplier)} />
                </dd>
              </div>
              <div>
                <dt>Contact</dt>
                <dd>
                  <ContactValue contact={activeSupplier.contact} />
                </dd>
              </div>
              <div>
                <dt>Address</dt>
                <dd>
                  {text(activeSupplier.address) || (
                    <span className="supplier-placeholder">Not provided</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Bales</dt>
                <dd>{toNumber(activeSupplier.bales)}</dd>
              </div>
              {isAdmin && (
                <div>
                  <dt>Total spent</dt>
                  <dd>{formatPeso(activeSupplier.spent)}</dd>
                </div>
              )}
              <div>
                <dt>Notes</dt>
                <dd className="supplier-details-notes">
                  {text(activeSupplier.notes) &&
                  text(activeSupplier.notes) !== "No notes" ? (
                    text(activeSupplier.notes)
                  ) : (
                    <span className="supplier-placeholder">No notes</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          <div className="supplier-modal-actions">
            <button
              type="button"
              data-autofocus
              className="supplier-btn supplier-btn-secondary"
              onClick={closeDialog}
            >
              Close
            </button>
          </div>
        </SupplierDialog>
      )}

      {/* Delete confirmation */}
      {dialog?.type === "delete" && activeSupplier && (
        <SupplierDialog
          role="alertdialog"
          labelId="supplier-delete-title"
          descId="supplier-delete-desc"
          onClose={closeDialog}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
        >
          <div className="supplier-modal-header">
            <div>
              <h2 id="supplier-delete-title">Delete supplier?</h2>
            </div>
          </div>

          <div className="supplier-modal-body">
            <p id="supplier-delete-desc" className="supplier-delete-text">
              You are about to delete{" "}
              <strong>{text(activeSupplier.name) || "this supplier"}</strong>.
              This action cannot be undone.
            </p>
            {toNumber(activeSupplier.bales) > 0 && (
              <p className="supplier-warning">
                This supplier has {toNumber(activeSupplier.bales)} bale
                {toNumber(activeSupplier.bales) === 1 ? "" : "s"} on record.
                Consider marking it Inactive instead.
              </p>
            )}
          </div>

          <div className="supplier-modal-actions">
            <button
              type="button"
              data-autofocus
              className="supplier-btn supplier-btn-secondary"
              onClick={closeDialog}
            >
              Cancel
            </button>
            <button
              type="button"
              className="supplier-btn supplier-btn-danger"
              onClick={handleConfirmDelete}
            >
              Delete supplier
            </button>
          </div>
        </SupplierDialog>
      )}
    </section>
  );
}

export default Supplier;