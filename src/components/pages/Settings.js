import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { apiGetArray, apiRequest } from "../../services.js/Api";
import { downloadBackup, restoreBackup } from "../../services.js/backupService";
import Loading from "../layout/Loading";
import "../../assets/css/Settings.css";

function Settings() {
  const { user, onLogout, isLoggingOut } = useOutletContext() || {};
  const [accounts, setAccounts] = useState([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState("");
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [addAccountLoading, setAddAccountLoading] = useState(false);
  const [addAccountError, setAddAccountError] = useState("");
  const [accountsNotice, setAccountsNotice] = useState("");
  const [accountDialog, setAccountDialog] = useState("");
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [accountActionError, setAccountActionError] = useState("");
  const [accountActionLoadingId, setAccountActionLoadingId] = useState(null);
  const [backupBusy, setBackupBusy] = useState("");
  const [backupNotice, setBackupNotice] = useState(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [restoreConfirm, setRestoreConfirm] = useState("");
  const [restoreError, setRestoreError] = useState("");
  const [restoreResult, setRestoreResult] = useState(null);

  useEffect(() => {
    if (user?.role !== "Admin") {
      setAccounts([]);
      setAccountsError("Administrator access is required to view user accounts.");
      setAccountsLoading(false);
      return undefined;
    }

    let active = true;
    setAccountsLoading(true);
    setAccountsError("");
    apiGetArray("API/users")
      .then((users) => {
        if (active) setAccounts(users);
      })
      .catch((error) => {
        if (active) setAccountsError(error.message || "Unable to load user accounts.");
      })
      .finally(() => {
        if (active) setAccountsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.role]);

  async function handleAddAccount(event) {
    event.preventDefault();
    setAddAccountLoading(true);
    setAddAccountError("");

    const formData = new FormData(event.currentTarget);
    try {
      const response = await apiRequest("API/users", {
        method: "POST",
        body: {
          name: formData.get("name"),
          username: formData.get("username"),
          email: formData.get("email"),
          password: formData.get("password"),
          role: formData.get("role"),
        },
      });
      if (!response?.user) {
        throw new Error("The server did not return the created account.");
      }

      setAccounts((currentAccounts) => [...currentAccounts, response.user]);
      setAccountsNotice("Account added successfully.");
      setAddAccountOpen(false);
    } catch (error) {
      setAddAccountError(error.message || "Unable to add account.");
    } finally {
      setAddAccountLoading(false);
    }
  }

  async function handleEditAccount(event) {
    event.preventDefault();
    setAccountActionLoadingId(selectedAccount.id);
    setAccountActionError("");

    const formData = new FormData(event.currentTarget);
    try {
      const response = await apiRequest("API/users", {
        method: "PUT",
        body: {
          id: selectedAccount.id,
          name: formData.get("name"),
          username: formData.get("username"),
          email: formData.get("email"),
          role: formData.get("role"),
        },
      });
      if (!response?.user) {
        throw new Error("The server did not return the updated account.");
      }

      setAccounts((currentAccounts) =>
        currentAccounts.map((account) =>
          String(account.id) === String(response.user.id) ? response.user : account
        )
      );
      setAccountsNotice("Account updated successfully.");
      setAccountDialog("");
      setSelectedAccount(null);
    } catch (error) {
      setAccountActionError(error.message || "Unable to update account.");
    } finally {
      setAccountActionLoadingId(null);
    }
  }

  async function handleAccountStatusChange(account) {
    const nextStatus = account.status === "Active" ? "Inactive" : "Active";
    const action = nextStatus === "Inactive" ? "suspend" : "reactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${account.username}'s account?`)) {
      return;
    }

    setAccountActionLoadingId(account.id);
    setAccountActionError("");
    try {
      const response = await apiRequest("API/users", {
        method: "PUT",
        body: { id: account.id, status: nextStatus },
      });
      if (!response?.user) {
        throw new Error("The server did not return the updated account.");
      }

      setAccounts((currentAccounts) =>
        currentAccounts.map((currentAccount) =>
          String(currentAccount.id) === String(response.user.id)
            ? response.user
            : currentAccount
        )
      );
      setAccountsNotice(`Account ${nextStatus === "Inactive" ? "suspended" : "reactivated"} successfully.`);
    } catch (error) {
      setAccountActionError(error.message || `Unable to ${action} account.`);
    } finally {
      setAccountActionLoadingId(null);
    }
  }

  async function handleBackupDownload() {
    setBackupBusy("download");
    setBackupNotice(null);
    try {
      await downloadBackup();
      setBackupNotice({
        type: "ok",
        text: "Backup downloaded. Keep the file somewhere safe: it contains account data and password hashes.",
      });
    } catch (error) {
      setBackupNotice({ type: "error", text: error.message || "Unable to create the backup." });
    } finally {
      setBackupBusy("");
    }
  }

  function openRestore() {
    setRestoreFile(null);
    setRestoreConfirm("");
    setRestoreError("");
    setRestoreResult(null);
    setBackupNotice(null);
    setRestoreOpen(true);
  }

  function closeRestore() {
    if (backupBusy === "restore") return;
    setRestoreOpen(false);
  }

  async function handleRestoreSubmit(event) {
    event.preventDefault();
    if (!restoreFile) {
      setRestoreError("Choose a backup file first.");
      return;
    }
    if (restoreConfirm !== "RESTORE") {
      setRestoreError("Type RESTORE in capital letters to confirm.");
      return;
    }

    setBackupBusy("restore");
    setRestoreError("");
    try {
      setRestoreResult(await restoreBackup(restoreFile, restoreConfirm));
    } catch (error) {
      setRestoreError(error.message || "Unable to restore the backup.");
    } finally {
      setBackupBusy("");
    }
  }

  if (user?.role !== "Admin") {
    return (
      <div className="settings-page">
        <div className="settings-title">
          <div>
            <h2>Account Settings</h2>
            <p>Review your account session and sign out when you are finished.</p>
          </div>
        </div>

        <div className="settings-grid">
          <div className="settings-card">
            <h3>Account Session</h3>
            <p>
              Signed in as {user?.name || user?.username || "User"}
              {user?.role ? ` (${user.role})` : ""}.
            </p>
            <button
              className="settings-save"
              type="button"
              onClick={onLogout}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? "Logging out..." : "Log out"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="settings-page">

      <div className="settings-title">
        <div>
          <h2>System Settings</h2>
          <p>Manage your inventory system preferences and configurations.</p>
        </div>
      </div>

      <div className="settings-grid">

        {/* General Settings */}
        <div className="settings-card">
          <h3>General Settings</h3>
          <p>Configure basic system information.</p>

          <div className="settings-field">
            <label>System Name</label>
            <input
              type="text"
              defaultValue="Inventory Management System"
            />
          </div>

          <div className="settings-field">
            <label>Company Name</label>
            <input type="text" placeholder="Enter company name" />
          </div>

          <div className="settings-field">
            <label>Currency</label>
            <select defaultValue="PHP">
              <option value="PHP">Philippine Peso (₱)</option>
              <option value="USD">US Dollar ($)</option>
            </select>
          </div>

          <button className="settings-save">Save Changes</button>
        </div>

        {/* Inventory Settings */}
        <div className="settings-card">
          <h3>Inventory Settings</h3>
          <p>Manage product and stock configurations.</p>

          <div className="settings-field">
            <label>Low Stock Alert</label>
            <input type="number" defaultValue="10" min="0" />
          </div>

          <div className="settings-field">
            <label>Default Stock Status</label>
            <select defaultValue="Available">
              <option>Available</option>
              <option>Out of Stock</option>
            </select>
          </div>

          <div className="settings-field">
            <label>Stock Tracking</label>
            <select defaultValue="Enabled">
              <option>Enabled</option>
              <option>Disabled</option>
            </select>
          </div>

          <button className="settings-save">Save Changes</button>
        </div>

        {/* Account Management */}
        <div className="account-management">

          <div className="account-header">
            <div>
              <h3>Account Management</h3>
              <p>View and manage all registered system accounts.</p>
            </div>

            <button
              className="settings-save"
              type="button"
              onClick={() => {
                setAddAccountError("");
                setAccountsNotice("");
                setAddAccountOpen(true);
              }}
              disabled={user?.role !== "Admin"}
            >
              + Add Account
            </button>
          </div>

          {accountsNotice && <p className="account-notice" role="status">{accountsNotice}</p>}
          {accountActionError && accountDialog !== "edit" && (
            <p className="account-form-error" role="alert">{accountActionError}</p>
          )}

          {/* Account Summary */}
          <div className="account-summary">

            <div>
              <span>Total Accounts</span>
              <strong>{accounts.length}</strong>
            </div>

            <div>
              <span>Active Accounts</span>
              <strong>
                {accounts.filter(a => a.status === "Active").length}
              </strong>
            </div>

            <div>
              <span>Inactive Accounts</span>
              <strong>
                {accounts.filter(a => a.status === "Inactive").length}
              </strong>
            </div>

          </div>

          {/* Account Table */}
          <div className="account-table-wrapper">
            <table className="account-table">

              <thead>
                <tr>
                  <th>Account ID</th>
                  <th>Username</th>
                  <th>Full Name</th>
                  <th>Email Address</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {accountsLoading && (
                  <tr><td colSpan="7">Loading accounts...</td></tr>
                )}
                {accountsError && (
                  <tr><td colSpan="7" role="alert">{accountsError}</td></tr>
                )}
                {!accountsLoading && !accountsError && accounts.map(account => (
                  <tr key={account.id}>

                    <td>{account.id}</td>
                    <td>{account.username}</td>
                    <td>{account.name}</td>
                    <td>{account.email}</td>

                    <td>
                      <span className={`account-role ${account.role.toLowerCase()}`}>
                        {account.role}
                      </span>
                    </td>

                    <td>
                      <span className={`account-status ${account.status.toLowerCase()}`}>
                        {account.status}
                      </span>
                    </td>

                    <td>
                      <div className="account-actions">
                        <button
                          type="button"
                          title={`View ${account.username}`}
                          onClick={() => {
                            setSelectedAccount(account);
                            setAccountDialog("view");
                            setAccountActionError("");
                          }}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          title={`Edit ${account.username}`}
                          onClick={() => {
                            setSelectedAccount(account);
                            setAccountDialog("edit");
                            setAccountActionError("");
                          }}
                          disabled={accountActionLoadingId === account.id}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          title={`${account.status === "Active" ? "Suspend" : "Reactivate"} ${account.username}`}
                          onClick={() => handleAccountStatusChange(account)}
                          disabled={
                            accountActionLoadingId === account.id ||
                            Number(account.id) === Number(user?.id)
                          }
                        >
                          {accountActionLoadingId === account.id
                            ? "Saving..."
                            : account.status === "Active"
                              ? "Suspend"
                              : "Reactivate"}
                        </button>
                      </div>
                    </td>

                  </tr>
                ))}

                {!accountsLoading && !accountsError && accounts.length === 0 && (
                  <tr>
                    <td colSpan="7">No accounts found.</td>
                  </tr>
                )}

              </tbody>

            </table>
          </div>

        </div>

        {addAccountOpen && (
          <div className="account-modal-backdrop">
            <section
              className="account-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-account-title"
            >
              <h3 id="add-account-title">Add Account</h3>
              <p>Create a login account for a system user.</p>
              <form onSubmit={handleAddAccount}>
                <div className="settings-field">
                  <label htmlFor="account-name">Full Name</label>
                  <input id="account-name" name="name" type="text" maxLength="100" required />
                </div>
                <div className="settings-field">
                  <label htmlFor="account-username">Username</label>
                  <input id="account-username" name="username" type="text" maxLength="50" required />
                </div>
                <div className="settings-field">
                  <label htmlFor="account-email">Email Address</label>
                  <input id="account-email" name="email" type="email" maxLength="150" required />
                </div>
                <div className="settings-field">
                  <label htmlFor="account-password">Password</label>
                  <input
                    id="account-password"
                    name="password"
                    type="password"
                    minLength="8"
                    maxLength="72"
                    autoComplete="new-password"
                    required
                  />
                </div>
                <div className="settings-field">
                  <label htmlFor="account-role">Role</label>
                  <select id="account-role" name="role" defaultValue="Staff">
                    <option value="Staff">Staff</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>
                {addAccountError && <p className="account-form-error" role="alert">{addAccountError}</p>}
                <div className="account-modal-actions">
                  <button
                    className="account-modal-cancel"
                    type="button"
                    onClick={() => setAddAccountOpen(false)}
                    disabled={addAccountLoading}
                  >
                    Cancel
                  </button>
                  <button className="settings-save" type="submit" disabled={addAccountLoading}>
                    {addAccountLoading ? "Adding..." : "Add Account"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {accountDialog === "view" && selectedAccount && (
          <div className="account-modal-backdrop">
            <section
              className="account-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="view-account-title"
            >
              <h3 id="view-account-title">Account Details</h3>
              <dl className="account-details">
                <dt>Account ID</dt><dd>{selectedAccount.id}</dd>
                <dt>Username</dt><dd>{selectedAccount.username}</dd>
                <dt>Full Name</dt><dd>{selectedAccount.name}</dd>
                <dt>Email Address</dt><dd>{selectedAccount.email}</dd>
                <dt>Role</dt><dd>{selectedAccount.role}</dd>
                <dt>Status</dt><dd>{selectedAccount.status}</dd>
              </dl>
              <div className="account-modal-actions">
                <button
                  className="account-modal-cancel"
                  type="button"
                  onClick={() => {
                    setAccountDialog("");
                    setSelectedAccount(null);
                  }}
                >
                  Close
                </button>
              </div>
            </section>
          </div>
        )}

        {accountDialog === "edit" && selectedAccount && (
          <div className="account-modal-backdrop">
            <section
              className="account-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-account-title"
            >
              <h3 id="edit-account-title">Edit Account</h3>
              <p>Update this user's account details.</p>
              <form onSubmit={handleEditAccount}>
                <div className="settings-field">
                  <label htmlFor="edit-account-name">Full Name</label>
                  <input
                    id="edit-account-name"
                    name="name"
                    type="text"
                    maxLength="100"
                    defaultValue={selectedAccount.name}
                    required
                  />
                </div>
                <div className="settings-field">
                  <label htmlFor="edit-account-username">Username</label>
                  <input
                    id="edit-account-username"
                    name="username"
                    type="text"
                    maxLength="50"
                    defaultValue={selectedAccount.username}
                    required
                  />
                </div>
                <div className="settings-field">
                  <label htmlFor="edit-account-email">Email Address</label>
                  <input
                    id="edit-account-email"
                    name="email"
                    type="email"
                    maxLength="150"
                    defaultValue={selectedAccount.email}
                    required
                  />
                </div>
                <div className="settings-field">
                  <label htmlFor="edit-account-role">Role</label>
                  <select
                    id="edit-account-role"
                    name="role"
                    defaultValue={selectedAccount.role}
                    required
                  >
                    <option value="Staff">Staff</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>
                {accountActionError && <p className="account-form-error" role="alert">{accountActionError}</p>}
                <div className="account-modal-actions">
                  <button
                    className="account-modal-cancel"
                    type="button"
                    onClick={() => {
                      setAccountDialog("");
                      setSelectedAccount(null);
                    }}
                    disabled={accountActionLoadingId === selectedAccount.id}
                  >
                    Cancel
                  </button>
                  <button
                    className="settings-save"
                    type="submit"
                    disabled={accountActionLoadingId === selectedAccount.id}
                  >
                    {accountActionLoadingId === selectedAccount.id ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {/* Backup & Restore */}
        <section className="settings-card backup-card" aria-labelledby="backup-heading">
          <h3 id="backup-heading">Backup &amp; Restore</h3>
          <p>Save a copy of all system data, or bring the system back from a backup file.</p>

          <div className="backup-actions">
            <div className="backup-action">
              <strong>Back up data</strong>
              <small>
                Downloads every table (products, bales, suppliers, sales, accounts and logs)
                as one .json file.
              </small>
              <button
                className="settings-save"
                type="button"
                onClick={handleBackupDownload}
                disabled={Boolean(backupBusy)}
              >
                Download Backup
              </button>
            </div>

            <div className="backup-action">
              <strong>Restore data</strong>
              <small>
                Replaces the current data with a backup file. A safety copy of the current
                data is saved on the server first.
              </small>
              <button
                className="settings-save backup-restore-button"
                type="button"
                onClick={openRestore}
                disabled={Boolean(backupBusy)}
              >
                Restore from Backup
              </button>
            </div>
          </div>

          {backupNotice && (
            <p
              className={`backup-notice backup-notice-${backupNotice.type}`}
              role={backupNotice.type === "error" ? "alert" : "status"}
            >
              {backupNotice.text}
            </p>
          )}
        </section>

        {restoreOpen && (
          <div
            className="account-modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !restoreFile && !restoreResult) closeRestore();
            }}
          >
            <section
              className="account-modal backup-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="restore-title"
              onKeyDown={(event) => {
                if (event.key === "Escape" && !restoreResult) closeRestore();
              }}
            >
              {restoreResult ? (
                <>
                  <h3 id="restore-title">Restore complete</h3>
                  <p role="status">
                    Restored {restoreResult.rows_restored} rows in {restoreResult.tables_restored} tables
                    {restoreResult.backup_created
                      ? ` from the backup made ${new Date(restoreResult.backup_created).toLocaleString()}`
                      : ""}.
                  </p>
                  {restoreResult.tables_created?.length > 0 && (
                    <p className="backup-detail">
                      Tables created: {restoreResult.tables_created.join(", ")}.
                    </p>
                  )}
                  {restoreResult.tables_not_in_backup?.length > 0 && (
                    <p className="backup-detail">
                      Not in the backup, so left unchanged: {restoreResult.tables_not_in_backup.join(", ")}.
                    </p>
                  )}
                  {restoreResult.snapshot && (
                    <p className="backup-detail">
                      Your data from before the restore was saved on the server as {restoreResult.snapshot}.
                    </p>
                  )}
                  {restoreResult.session_valid === false && (
                    <p className="account-form-error" role="alert">
                      Your own account is not in this backup, so you will need to sign in again.
                    </p>
                  )}
                  <div className="account-modal-actions">
                    <button
                      className="settings-save"
                      type="button"
                      autoFocus
                      onClick={() => window.location.reload()}
                    >
                      {restoreResult.session_valid === false ? "Sign in again" : "Reload page"}
                    </button>
                  </div>
                </>
              ) : (
                <form onSubmit={handleRestoreSubmit} noValidate>
                  <h3 id="restore-title">Restore from backup</h3>
                  <p className="backup-warning">
                    This replaces the data in the system with the contents of the file, including
                    accounts and passwords. Anything added after the backup was made will be lost.
                    The restore is all-or-nothing: if anything goes wrong, your current data stays as it is.
                  </p>

                  <div className="settings-field">
                    <label htmlFor="restore-file">Backup file (.json)</label>
                    <input
                      id="restore-file"
                      type="file"
                      accept=".json,application/json"
                      autoFocus
                      onChange={(event) => {
                        setRestoreFile(event.target.files?.[0] || null);
                        setRestoreError("");
                      }}
                    />
                  </div>

                  <div className="settings-field">
                    <label htmlFor="restore-confirm">Type RESTORE to confirm</label>
                    <input
                      id="restore-confirm"
                      type="text"
                      value={restoreConfirm}
                      autoComplete="off"
                      spellCheck={false}
                      onChange={(event) => {
                        setRestoreConfirm(event.target.value);
                        setRestoreError("");
                      }}
                    />
                  </div>

                  {restoreError && (
                    <p className="account-form-error" role="alert">{restoreError}</p>
                  )}

                  <div className="account-modal-actions">
                    <button
                      className="account-modal-cancel"
                      type="button"
                      onClick={closeRestore}
                      disabled={backupBusy === "restore"}
                    >
                      Cancel
                    </button>
                    <button
                      className="settings-save backup-restore-button"
                      type="submit"
                      disabled={backupBusy === "restore" || !restoreFile || restoreConfirm !== "RESTORE"}
                    >
                      Restore Data
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}

        {backupBusy === "download" && <Loading message="Preparing backup..." />}
        {backupBusy === "restore" && <Loading message="Restoring data. Please do not close this page..." />}

        {/* Notification Settings */}
        <div className="settings-card">
          <h3>Notification Settings</h3>
          <p>Manage system alerts and notifications.</p>

          <div className="settings-option">
            <div>
              <strong>Low Stock Notifications</strong>
              <small>
                Receive alerts when products reach low stock.
              </small>
            </div>
            <input type="checkbox" defaultChecked />
          </div>

          <div className="settings-option">
            <div>
              <strong>Out of Stock Alerts</strong>
              <small>
                Get notified when products are out of stock.
              </small>
            </div>
            <input type="checkbox" defaultChecked />
          </div>

          <div className="settings-option">
            <div>
              <strong>Sales Notifications</strong>
              <small>
                Receive notifications about sales transactions.
              </small>
            </div>
            <input type="checkbox" defaultChecked />
          </div>

          <button className="settings-save">
            Save Preferences
          </button>
        </div>

        <div className="settings-card">
          <h3>Account Session</h3>
          <p>
            Signed in as {user?.name || user?.username || "User"}
            {user?.role ? ` (${user.role})` : ""}.
          </p>
          <button
            className="settings-save"
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? "Logging out..." : "Log out"}
          </button>
        </div>

      </div>
    </div>
  );
}

export default Settings;