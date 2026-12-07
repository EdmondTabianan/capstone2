
import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import "../../assets/css/Suppliers.css";
import {
  getSuppliers,
  saveSuppliers,
} from "../../services.js/supplierService";

const emptySupplierForm = {
  name: "",
  contact: "",
  address: "",
  notes: "",
};

function Supplier() {
  const { user } = useOutletContext() || {};
  const isAdmin = user?.role === "Admin";
  const [suppliers, setSuppliers] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const skipInitialSupplierSaveRef = useRef(true);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSupplier, setNewSupplier] = useState(emptySupplierForm);
  const [addError, setAddError] = useState("");

  const handleCloseAdd = useCallback(() => {
    setShowAddModal(false);
    setNewSupplier(emptySupplierForm);
    setAddError("");
  }, []);

  useEffect(() => {
    if (!showAddModal) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        handleCloseAdd();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showAddModal, handleCloseAdd]);

  useEffect(() => {
    getSuppliers()
      .then((data) => {
        setSuppliers(data);
        setLoaded(true);
      })
      .catch((error) => console.error("Unable to load suppliers:", error));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (skipInitialSupplierSaveRef.current) {
      skipInitialSupplierSaveRef.current = false;
      return;
    }

    saveSuppliers(suppliers)
      .catch((error) => console.error("Unable to save suppliers:", error));
  }, [suppliers, loaded]);

  const totalSuppliers = suppliers.length;

  const totalBales = suppliers.reduce(
    (sum, supplier) => sum + supplier.bales,
    0
  );

  const activeSuppliers = suppliers.filter(
    (supplier) => supplier.status === "ACTIVE"
  ).length;

  const totalSpent = suppliers.reduce(
    (sum, supplier) => sum + supplier.spent,
    0
  );

  const filteredSuppliers = suppliers.filter((supplier) => {
    const matchesSearch =
      supplier.name.toLowerCase().includes(search.toLowerCase()) ||
      supplier.id.toLowerCase().includes(search.toLowerCase()) ||
      supplier.contact.includes(search);

    const matchesStatus =
      status === "ALL" || supplier.status === status;

    return matchesSearch && matchesStatus;
  });

  const handleOpenAdd = () => {
    setNewSupplier(emptySupplierForm);
    setAddError("");
    setShowAddModal(true);
  };

  const handleSaveSupplier = (event) => {
    event.preventDefault();
    const name = newSupplier.name.trim();

    if (!name) {
      setAddError("Supplier name cannot be empty.");
      return;
    }

    const supplierToAdd = {
      id: `SUP-${String(Date.now()).slice(-6)}`,
      name,
      contact: newSupplier.contact.trim(),
      address: newSupplier.address.trim(),
      notes: newSupplier.notes.trim() || "No notes",
      status: "ACTIVE",
      bales: 0,
      spent: 0,
    };

    setSuppliers((prev) => [...prev, supplierToAdd]);
    handleCloseAdd();
  };

  // View Supplier
  const handleView = (supplier) => {
    alert(
      `SUPPLIER DETAILS\n\n` +
      `Supplier ID: ${supplier.id}\n` +
      `Name: ${supplier.name}\n` +
      `Contact: ${supplier.contact}\n` +
      `Address: ${supplier.address}\n` +
      `Notes: ${supplier.notes}\n` +
      `Status: ${supplier.status}`
    );
  };

  // Edit Supplier
  const handleEdit = (supplier) => {
    const name = window.prompt("Supplier Name:", supplier.name);
    if (name === null) return;
    if (!name.trim()) {
      alert("Supplier name cannot be empty.");
      return;
    }

    const contact = window.prompt("Contact Number:", supplier.contact);
    if (contact === null) return;

    const address = window.prompt("Address:", supplier.address);
    if (address === null) return;

    const notes = window.prompt("Notes:", supplier.notes);
    if (notes === null) return;

    setSuppliers((prev) =>
      prev.map((item) =>
        item.id === supplier.id
          ? {
              ...item,
              name: name.trim(),
              contact,
              address,
              notes,
            }
          : item
      )
    );
  };

  // Delete Supplier
  const handleDelete = (id) => {
    if (window.confirm("Are you sure you want to delete this supplier?")) {
      setSuppliers((prev) =>
        prev.filter((supplier) => supplier.id !== id)
      );
    }
  };

  return (
    <section className="supplier-page">

      {/* Header */}
      <header className="supplier-header">
        <h1>SUPPLIER MANAGEMENT</h1>
      </header>

      <div className="supplier-content">

        {/* Page Title */}
        <div className="supplier-title-row">
          <div>
            <h2>Supplier Management</h2>
            <p>Manage supplier information and records</p>
          </div>

          {isAdmin && (
            <button className="add-supplier-btn" onClick={handleOpenAdd}>
              + Add Supplier
            </button>
          )}
        </div>

        {/* Summary Cards */}
        <div className="supplier-summary">

          <div className="supplier-card">
            <div className="supplier-card-label">TOTAL SUPPLIERS</div>
            <div className="supplier-card-value">{totalSuppliers}</div>
          </div>

          <div className="supplier-card">
            <div className="supplier-card-label">TOTAL BALES</div>
            <div className="supplier-card-value">{totalBales}</div>
          </div>

          <div className="supplier-card">
            <div className="supplier-card-label">ACTIVE SUPPLIERS</div>
            <div className="supplier-card-value">{activeSuppliers}</div>
          </div>

          {isAdmin && (
            <div className="supplier-card">
              <div className="supplier-card-label">TOTAL SPENT</div>
              <div className="supplier-card-value">
                ₱{totalSpent.toLocaleString("en-PH")}
              </div>
            </div>
          )}

        </div>

        {/* Search and Filter */}
        <div className="supplier-filters">

          <input
            type="text"
            placeholder="Search supplier..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>

        </div>

        {/* Supplier Table */}
        <div className="supplier-table-container">

          <table className="supplier-table">

            <thead>
              <tr>
                <th>SUPPLIER</th>
                <th>CONTACT</th>
                <th>ADDRESS</th>
                <th>NOTES</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {filteredSuppliers.length > 0 ? (
                filteredSuppliers.map((supplier) => (
                  <tr key={supplier.id}>

                    <td data-label="Supplier">
                      <div className="supplier-card-primary">
                        <div className="supplier-name">{supplier.name}</div>
                        <div className="supplier-id">{supplier.id}</div>
                      </div>
                    </td>

                    <td data-label="Contact">{supplier.contact}</td>

                    <td data-label="Address">{supplier.address}</td>

                    <td data-label="Notes" className="supplier-notes">
                      {supplier.notes}
                    </td>

                    <td data-label="Status">
                      <span
                        className={`supplier-status ${supplier.status.toLowerCase()}`}
                      >
                        {supplier.status}
                      </span>
                    </td>

                    <td data-label="Actions" className="supplier-actions">

                      <button
                        className="supplier-view"
                        onClick={() => handleView(supplier)}
                        title="View"
                      >
                        View
                      </button>

                      {isAdmin && (
                        <>
                          <button
                            className="supplier-edit"
                            onClick={() => handleEdit(supplier)}
                            title="Edit"
                          >
                            Edit
                          </button>

                          <button
                            className="supplier-delete"
                            onClick={() => handleDelete(supplier.id)}
                            title="Delete"
                          >
                            Delete
                          </button>
                        </>
                      )}

                    </td>

                  </tr>
                ))
              ) : (
                <tr className="supplier-empty-row">
                  <td colSpan="6" className="supplier-empty">
                    No suppliers found.
                  </td>
                </tr>
              )}
            </tbody>

          </table>
        </div>

        <div className="supplier-footer">
          Showing {filteredSuppliers.length} of {suppliers.length} entries
        </div>

      </div>

      {showAddModal && (
        <div className="supplier-modal-overlay" onClick={handleCloseAdd}>
          <div
            className="supplier-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-supplier-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="supplier-modal-header">
              <div>
                <h2 id="add-supplier-title">Add Supplier</h2>
                <p>Enter the supplier's contact information.</p>
              </div>
              <button
                type="button"
                className="supplier-modal-close"
                aria-label="Close modal"
                onClick={handleCloseAdd}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier}>
              <label className="supplier-modal-field" htmlFor="supplier-name">
                Supplier Name
                <input
                  id="supplier-name"
                  type="text"
                  value={newSupplier.name}
                  onChange={(event) => {
                    setNewSupplier((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }));
                    setAddError("");
                  }}
                  autoFocus
                  required
                />
              </label>

              <label className="supplier-modal-field" htmlFor="supplier-contact">
                Contact Number
                <input
                  id="supplier-contact"
                  type="tel"
                  value={newSupplier.contact}
                  onChange={(event) =>
                    setNewSupplier((previous) => ({
                      ...previous,
                      contact: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="supplier-modal-field" htmlFor="supplier-address">
                Address
                <input
                  id="supplier-address"
                  type="text"
                  value={newSupplier.address}
                  onChange={(event) =>
                    setNewSupplier((previous) => ({
                      ...previous,
                      address: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="supplier-modal-field" htmlFor="supplier-notes">
                Notes
                <textarea
                  id="supplier-notes"
                  rows="3"
                  value={newSupplier.notes}
                  onChange={(event) =>
                    setNewSupplier((previous) => ({
                      ...previous,
                      notes: event.target.value,
                    }))
                  }
                />
              </label>

              {addError && (
                <p className="supplier-modal-error" role="alert">
                  {addError}
                </p>
              )}

              <div className="supplier-modal-actions">
                <button
                  type="button"
                  className="supplier-modal-secondary"
                  onClick={handleCloseAdd}
                >
                  Cancel
                </button>
                <button type="submit" className="supplier-modal-primary">
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export default Supplier;
