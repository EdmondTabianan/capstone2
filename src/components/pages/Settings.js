import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  Download,
  Info,
  LogOut,
  Pencil,
  RotateCcw,
  Search,
  ShieldCheck,
  User,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  Eye,
  X,
} from "lucide-react";
import { apiGetArray, apiRequest } from "../../services.js/Api";
import { downloadBackup, restoreBackup } from "../../services.js/backupService";
import Loading from "../layout/Loading";
import "../../assets/css/Settings.css";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- Dialog shell: focus trap, Escape, focus return ----------

function SettingsDialog({
  role = "dialog",
  labelId,
  descId,
  canDismiss = true,
  canEscape = canDismiss,
  onClose,
  returnFocusRef,
  fallbackFocusRef,
  dialogClassName = "",
  children,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    // The opener is recorded before the dialog mounts, so read it up front.
    const trigger = returnFocusRef?.current;
    const fallback = fallbackFocusRef?.current;
    document.body.classList.add("settings-scroll-lock");
    const initialTarget =
      dialog.querySelector("[data-autofocus]") ||
      dialog.querySelector(FOCUSABLE_SELECTOR);
    initialTarget?.focus();

    return () => {
      document.body.classList.remove("settings-scroll-lock");
      if (trigger && trigger.isConnected) {
        trigger.focus();
      } else {
        fallback?.focus();
      }
    };
  }, [returnFocusRef, fallbackFocusRef]);

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      if (canEscape) {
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
      className="st-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && canDismiss) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={dialogRef}
        className={`st-modal ${dialogClassName}`.trim()}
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

function DialogHeader({ titleId, descId, title, description, onClose }) {
  return (
    <div className="st-modal-header">
      <div>
        <h2 id={titleId}>{title}</h2>
        {description && <p id={descId}>{description}</p>}
      </div>
      {onClose && (
        <button
          type="button"
          className="st-modal-close"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={20} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function RolePill({ role }) {
  const isAdmin = role === "Admin";
  return (
    <span className={`st-pill st-role ${isAdmin ? "admin" : "staff"}`}>
      {isAdmin ? (
        <ShieldCheck size={14} aria-hidden="true" />
      ) : (
        <User size={14} aria-hidden="true" />
      )}
      {role}
    </span>
  );
}

function StatusPill({ status }) {
  const active = status === "Active";
  return (
    <span className={`st-pill st-status ${active ? "active" : "inactive"}`}>
      {status}
    </span>
  );
}

// ---------- Account add / edit dialog ----------

function validateAccount(values, needPassword) {
  const errors = {};
  if (!values.name.trim()) errors.name = "Enter the full name.";
  if (!values.username.trim()) errors.username = "Enter a username.";
  if (!values.email.trim()) {
    errors.email = "Enter an email address.";
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = "Enter a valid email address, like name@example.com.";
  }
  if (needPassword) {
    if (values.password.length < 8) {
      errors.password = "Use at least 8 characters.";
    } else if (values.password.length > 72) {
      errors.password = "Use 72 characters or fewer.";
    }
  }
  return errors;
}

function AccountFormDialog({
  mode,
  account,
  onSubmit,
  onClose,
  returnFocusRef,
  fallbackFocusRef,
}) {
  const isAdd = mode === "add";
  const [values, setValues] = useState({
    name: account?.name ?? "",
    username: account?.username ?? "",
    email: account?.email ?? "",
    password: "",
    role: account?.role ?? "Staff",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);
  const formRef = useRef(null);
  const idBase = isAdd ? "account-add" : "account-edit";

  const setField = (name) => (event) => {
    setTouched(true);
    setValues((previous) => ({ ...previous, [name]: event.target.value }));
    setErrors((previous) => ({ ...previous, [name]: undefined }));
    setFormError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    const found = validateAccount(values, isAdd);
    setErrors(found);
    const firstInvalid = ["name", "username", "email", "password"].find(
      (key) => found[key]
    );
    if (firstInvalid) {
      formRef.current
        ?.querySelector(`#${idBase}-${firstInvalid}`)
        ?.focus();
      return;
    }

    setSaving(true);
    setFormError("");
    const message = await onSubmit({
      name: values.name.trim(),
      username: values.username.trim(),
      email: values.email.trim(),
      password: values.password,
      role: values.role,
    });
    if (message) {
      setFormError(message);
      setSaving(false);
    }
  };

  const field = (name, label, props = {}) => (
    <div className="st-field">
      <label htmlFor={`${idBase}-${name}`}>{label}</label>
      <input
        id={`${idBase}-${name}`}
        data-autofocus={name === "name" ? true : undefined}
        value={values[name]}
        onChange={setField(name)}
        aria-invalid={errors[name] ? "true" : undefined}
        aria-describedby={errors[name] ? `${idBase}-${name}-error` : undefined}
        disabled={saving}
        {...props}
      />
      {errors[name] && (
        <p className="st-field-error" id={`${idBase}-${name}-error`}>
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <SettingsDialog
      labelId={`${idBase}-title`}
      descId={`${idBase}-desc`}
      canDismiss={!saving && !touched}
      canEscape={!saving && !touched}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      fallbackFocusRef={fallbackFocusRef}
    >
      <DialogHeader
        titleId={`${idBase}-title`}
        descId={`${idBase}-desc`}
        title={isAdd ? "Add account" : "Edit account"}
        description={
          isAdd
            ? "Create a login account for a system user."
            : "Update this user's account details."
        }
        onClose={saving ? undefined : onClose}
      />
      <form
        ref={formRef}
        className="st-modal-form"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="st-modal-body">
          {field("name", "Full name", {
            type: "text",
            maxLength: 100,
            autoComplete: "off",
          })}
          {field("username", "Username", {
            type: "text",
            maxLength: 50,
            autoComplete: "off",
            autoCapitalize: "none",
            spellCheck: false,
          })}
          {field("email", "Email address", {
            type: "email",
            maxLength: 150,
            autoComplete: "off",
            inputMode: "email",
          })}
          {isAdd &&
            field("password", "Password", {
              type: "password",
              maxLength: 72,
              autoComplete: "new-password",
            })}
          {isAdd && !errors.password && (
            <p className="st-field-hint">Use 8 to 72 characters.</p>
          )}
          <div className="st-field">
            <label htmlFor={`${idBase}-role`}>Role</label>
            <select
              id={`${idBase}-role`}
              value={values.role}
              onChange={setField("role")}
              disabled={saving}
            >
              <option value="Staff">Staff</option>
              <option value="Admin">Admin</option>
            </select>
          </div>
          {formError && (
            <p className="st-form-error" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{formError}</span>
            </p>
          )}
        </div>
        <div className="st-modal-actions">
          <button
            type="button"
            className="st-btn st-btn-secondary"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button type="submit" className="st-btn st-btn-primary" disabled={saving}>
            {saving
              ? isAdd
                ? "Adding..."
                : "Saving..."
              : isAdd
                ? "Add account"
                : "Save changes"}
          </button>
        </div>
      </form>
    </SettingsDialog>
  );
}

// ---------- Suspend / reactivate confirmation ----------

function StatusDialog({
  account,
  onConfirm,
  onClose,
  returnFocusRef,
  fallbackFocusRef,
}) {
  const suspending = account.status === "Active";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const confirm = async () => {
    setSaving(true);
    setError("");
    const message = await onConfirm();
    if (message) {
      setError(message);
      setSaving(false);
    }
  };

  return (
    <SettingsDialog
      role="alertdialog"
      labelId="status-title"
      descId="status-desc"
      canDismiss={!saving}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      fallbackFocusRef={fallbackFocusRef}
    >
      <DialogHeader
        titleId="status-title"
        title={suspending ? "Suspend this account?" : "Reactivate this account?"}
        onClose={saving ? undefined : onClose}
      />
      <div className="st-modal-body">
        <p className="st-dialog-text" id="status-desc">
          {suspending
            ? `${account.username} will no longer be able to sign in until you reactivate the account. Their records are kept.`
            : `${account.username} will be able to sign in again.`}
        </p>
        {error && (
          <p className="st-form-error" role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>
      <div className="st-modal-actions">
        <button
          type="button"
          className="st-btn st-btn-secondary"
          onClick={onClose}
          disabled={saving}
          data-autofocus
        >
          Cancel
        </button>
        <button
          type="button"
          className={`st-btn ${suspending ? "st-btn-danger" : "st-btn-primary"}`}
          onClick={confirm}
          disabled={saving}
        >
          {saving
            ? "Saving..."
            : suspending
              ? "Suspend account"
              : "Reactivate account"}
        </button>
      </div>
    </SettingsDialog>
  );
}

// ---------- Restore dialog ----------

function RestoreDialog({
  busy,
  onRestore,
  onClose,
  returnFocusRef,
  fallbackFocusRef,
}) {
  const [file, setFile] = useState(null);
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!file) {
      setError("Choose a backup file first.");
      return;
    }
    if (confirmText !== "RESTORE") {
      setError("Type RESTORE in capital letters to confirm.");
      return;
    }
    setError("");
    try {
      setResult(await onRestore(file, confirmText));
    } catch (failure) {
      setError(failure.message || "Unable to restore the backup.");
    }
  };

  if (result) {
    return (
      <SettingsDialog
        key="restore-result"
        labelId="restore-title"
        canDismiss={false}
        onClose={onClose}
        returnFocusRef={returnFocusRef}
        fallbackFocusRef={fallbackFocusRef}
      >
        <DialogHeader titleId="restore-title" title="Restore complete" />
        <div className="st-modal-body">
          <p className="st-dialog-text" role="status">
            Restored {result.rows_restored} rows in {result.tables_restored} tables
            {result.backup_created
              ? ` from the backup made ${new Date(result.backup_created).toLocaleString()}`
              : ""}
            .
          </p>
          {result.tables_created?.length > 0 && (
            <p className="st-detail">
              Tables created: {result.tables_created.join(", ")}.
            </p>
          )}
          {result.tables_not_in_backup?.length > 0 && (
            <p className="st-detail">
              Not in the backup, so left unchanged:{" "}
              {result.tables_not_in_backup.join(", ")}.
            </p>
          )}
          {result.snapshot && (
            <p className="st-detail">
              Your data from before the restore was saved on the server as{" "}
              {result.snapshot}.
            </p>
          )}
          {result.session_valid === false && (
            <p className="st-form-error" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>
                Your own account is not in this backup, so you will need to sign in
                again.
              </span>
            </p>
          )}
        </div>
        <div className="st-modal-actions">
          <button
            type="button"
            className="st-btn st-btn-primary"
            data-autofocus
            onClick={() => window.location.reload()}
          >
            {result.session_valid === false ? "Sign in again" : "Reload page"}
          </button>
        </div>
      </SettingsDialog>
    );
  }

  return (
    <SettingsDialog
      key="restore-form"
      labelId="restore-title"
      descId="restore-desc"
      canDismiss={!busy && !file && !confirmText}
      canEscape={!busy}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      fallbackFocusRef={fallbackFocusRef}
    >
      <DialogHeader
        titleId="restore-title"
        descId="restore-desc"
        title="Restore from backup"
        description="This replaces the system's data with the contents of the file."
        onClose={busy ? undefined : onClose}
      />
      <form className="st-modal-form" onSubmit={handleSubmit} noValidate>
        <div className="st-modal-body">
          <p className="st-warning">
            <AlertTriangle size={18} aria-hidden="true" />
            <span>
              Accounts and passwords are replaced too, and anything added after the
              backup was made will be lost. The restore is all-or-nothing: if
              anything goes wrong, your current data stays as it is.
            </span>
          </p>

          <div className="st-field">
            <label htmlFor="restore-file">Backup file (.json)</label>
            <input
              id="restore-file"
              type="file"
              accept=".json,application/json"
              data-autofocus
              disabled={busy}
              onChange={(event) => {
                setFile(event.target.files?.[0] || null);
                setError("");
              }}
            />
          </div>

          <div className="st-field">
            <label htmlFor="restore-confirm">Type RESTORE to confirm</label>
            <input
              id="restore-confirm"
              type="text"
              value={confirmText}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={busy}
              onChange={(event) => {
                setConfirmText(event.target.value);
                setError("");
              }}
            />
          </div>

          {error && (
            <p className="st-form-error" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}
        </div>
        <div className="st-modal-actions">
          <button
            type="button"
            className="st-btn st-btn-secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="st-btn st-btn-danger"
            disabled={busy || !file || confirmText !== "RESTORE"}
          >
            Restore data
          </button>
        </div>
      </form>
    </SettingsDialog>
  );
}

// ---------- Cards that are not connected to the server yet ----------

function NotSavedHint({ id }) {
  return (
    <p className="st-hint" id={id}>
      <Info size={16} aria-hidden="true" />
      <span>These options are not connected to the server yet, so they can't be saved.</span>
    </p>
  );
}

// ---------- Page ----------

function Settings() {
  const { user, onLogout, isLoggingOut } = useOutletContext() || {};
  const isAdmin = user?.role === "Admin";

  const [accounts, setAccounts] = useState([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState("");
  const [loadTick, setLoadTick] = useState(0);
  const [notice, setNotice] = useState(null); // { type: "success" | "error", text }
  const [dialog, setDialog] = useState(null); // { type, account? }
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [backupBusy, setBackupBusy] = useState("");
  const [backupNotice, setBackupNotice] = useState(null);

  const titleRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!isAdmin) {
      setAccounts([]);
      setAccountsError("");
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
        if (active) {
          setAccountsError(error.message || "Unable to load user accounts.");
        }
      })
      .finally(() => {
        if (active) setAccountsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin, loadTick]);

  // Success messages go away on their own; errors stay until dismissed.
  useEffect(() => {
    if (notice?.type !== "success") return undefined;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  const openDialog = (event, next) => {
    triggerRef.current = event?.currentTarget ?? null;
    setNotice(null);
    setDialog(next);
  };

  const closeDialog = () => setDialog(null);

  const replaceAccount = (updated) =>
    setAccounts((current) =>
      current.map((account) =>
        String(account.id) === String(updated.id) ? updated : account
      )
    );

  // Each submit handler returns an error message, or "" when it worked.
  const handleAddAccount = async (values) => {
    try {
      const response = await apiRequest("API/users", {
        method: "POST",
        body: values,
      });
      if (!response?.user) {
        throw new Error("The server did not return the created account.");
      }
      setAccounts((current) => [...current, response.user]);
      setNotice({
        type: "success",
        text: `Account ${response.user.username} added.`,
      });
      closeDialog();
      return "";
    } catch (error) {
      return error.message || "Unable to add account.";
    }
  };

  const handleEditAccount = async (values) => {
    const account = dialog.account;
    try {
      const response = await apiRequest("API/users", {
        method: "PUT",
        body: {
          id: account.id,
          name: values.name,
          username: values.username,
          email: values.email,
          role: values.role,
        },
      });
      if (!response?.user) {
        throw new Error("The server did not return the updated account.");
      }
      replaceAccount(response.user);
      setNotice({
        type: "success",
        text: `Account ${response.user.username} updated.`,
      });
      closeDialog();
      return "";
    } catch (error) {
      return error.message || "Unable to update account.";
    }
  };

  const handleStatusChange = async () => {
    const account = dialog.account;
    const nextStatus = account.status === "Active" ? "Inactive" : "Active";
    const action = nextStatus === "Inactive" ? "suspend" : "reactivate";
    try {
      const response = await apiRequest("API/users", {
        method: "PUT",
        body: { id: account.id, status: nextStatus },
      });
      if (!response?.user) {
        throw new Error("The server did not return the updated account.");
      }
      replaceAccount(response.user);
      setNotice({
        type: "success",
        text: `Account ${response.user.username} ${
          nextStatus === "Inactive" ? "suspended" : "reactivated"
        }.`,
      });
      closeDialog();
      return "";
    } catch (error) {
      return error.message || `Unable to ${action} account.`;
    }
  };

  const handleBackupDownload = async (event) => {
    triggerRef.current = event.currentTarget;
    setBackupBusy("download");
    setBackupNotice(null);
    try {
      await downloadBackup();
      setBackupNotice({
        type: "ok",
        text: "Backup downloaded. Keep the file somewhere safe: it contains account data and password hashes.",
      });
    } catch (error) {
      setBackupNotice({
        type: "error",
        text: error.message || "Unable to create the backup.",
      });
    } finally {
      setBackupBusy("");
    }
  };

  const handleRestore = async (file, confirmation) => {
    setBackupBusy("restore");
    try {
      return await restoreBackup(file, confirmation);
    } finally {
      setBackupBusy("");
    }
  };

  const filteredAccounts = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    return accounts.filter((account) => {
      const matchesSearch =
        !search ||
        [account.id, account.username, account.name, account.email].some(
          (value) => String(value ?? "").toLowerCase().includes(search)
        );
      const matchesRole = roleFilter === "ALL" || account.role === roleFilter;
      const matchesStatus =
        statusFilter === "ALL" || account.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [accounts, searchTerm, roleFilter, statusFilter]);

  const filtersActive =
    searchTerm.trim() !== "" || roleFilter !== "ALL" || statusFilter !== "ALL";
  const clearFilters = () => {
    setSearchTerm("");
    setRoleFilter("ALL");
    setStatusFilter("ALL");
  };

  const activeCount = accounts.filter((a) => a.status === "Active").length;
  const inactiveCount = accounts.filter((a) => a.status === "Inactive").length;

  const sessionCard = (
    <section className="st-card" aria-labelledby="session-heading">
      <h2 id="session-heading">Account session</h2>
      <p className="st-card-text">
        Signed in as {user?.name || user?.username || "User"}
        {user?.role ? ` (${user.role})` : ""}.
      </p>
      <button
        className="st-btn st-btn-secondary"
        type="button"
        onClick={onLogout}
        disabled={isLoggingOut}
      >
        <LogOut size={18} aria-hidden="true" />
        {isLoggingOut ? "Logging out..." : "Log out"}
      </button>
    </section>
  );

  // ---------- Staff view ----------
  if (!isAdmin) {
    return (
      <div className="settings-page">
        <div className="st-content">
          <div className="st-title-row">
            <div className="st-title-text">
              <h1 ref={titleRef} tabIndex={-1}>
                Account Settings
              </h1>
              <p>Review your account session and sign out when you are finished.</p>
            </div>
          </div>
          <div className="st-grid">{sessionCard}</div>
        </div>
      </div>
    );
  }

  // ---------- Admin view ----------
  return (
    <div className="settings-page">
      <div className="st-content">
        <div className="st-title-row">
          <div className="st-title-text">
            <h1 ref={titleRef} tabIndex={-1}>
              System Settings
            </h1>
            <p>Manage accounts, back up your data, and set system preferences.</p>
          </div>
        </div>

        {notice && (
          <div
            className={`st-notice st-notice-${notice.type}`}
            role={notice.type === "error" ? "alert" : "status"}
          >
            {notice.type === "error" ? (
              <AlertTriangle size={18} aria-hidden="true" />
            ) : (
              <Check size={18} aria-hidden="true" />
            )}
            <span>{notice.text}</span>
            <button
              type="button"
              className="st-notice-close"
              aria-label="Dismiss message"
              onClick={() => setNotice(null)}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Account management */}
        <section className="st-section" aria-labelledby="accounts-heading">
          <div className="st-section-head">
            <div>
              <h2 id="accounts-heading">Account management</h2>
              <p>View and manage all registered system accounts.</p>
            </div>
            <button
              type="button"
              className="st-btn st-btn-primary"
              onClick={(event) => openDialog(event, { type: "add" })}
              disabled={accountsLoading || Boolean(accountsError)}
            >
              <UserPlus size={18} aria-hidden="true" />
              Add account
            </button>
          </div>

          <div className="st-summary">
            <div className="st-stat">
              <span className="st-stat-label">Total accounts</span>
              <span className="st-stat-value">{accounts.length}</span>
            </div>
            <div className="st-stat">
              <span className="st-stat-label">Active</span>
              <span className="st-stat-value">{activeCount}</span>
            </div>
            <div className="st-stat">
              <span className="st-stat-label">Inactive</span>
              <span className="st-stat-value">{inactiveCount}</span>
            </div>
          </div>

          {accountsError ? (
            <div className="st-state st-state-error" role="alert">
              <div className="st-state-icon">
                <AlertTriangle size={28} aria-hidden="true" />
              </div>
              <h3>Couldn't load accounts</h3>
              <p>{accountsError}</p>
              <button
                type="button"
                className="st-btn st-btn-primary"
                onClick={() => setLoadTick((tick) => tick + 1)}
              >
                Try again
              </button>
            </div>
          ) : (
            !accountsLoading && (
              <>
                <div className="st-toolbar">
                  <div className="st-search">
                    <Search size={18} className="st-search-icon" aria-hidden="true" />
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                      placeholder="Search name, username or email"
                      aria-label="Search accounts"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        className="st-search-clear"
                        aria-label="Clear search"
                        onClick={() => setSearchTerm("")}
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <select
                    className="st-select"
                    value={roleFilter}
                    onChange={(event) => setRoleFilter(event.target.value)}
                    aria-label="Filter by role"
                  >
                    <option value="ALL">All roles</option>
                    <option value="Admin">Admin</option>
                    <option value="Staff">Staff</option>
                  </select>
                  <select
                    className="st-select"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    aria-label="Filter by status"
                  >
                    <option value="ALL">All statuses</option>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                  {filtersActive && (
                    <button
                      type="button"
                      className="st-btn st-btn-secondary st-clear-btn"
                      onClick={clearFilters}
                    >
                      Clear filters
                    </button>
                  )}
                </div>

                {accounts.length === 0 ? (
                  <div className="st-state">
                    <div className="st-state-icon">
                      <Users size={28} aria-hidden="true" />
                    </div>
                    <h3>No accounts yet</h3>
                    <p>Add the first account to let someone sign in.</p>
                  </div>
                ) : filteredAccounts.length === 0 ? (
                  <div className="st-state">
                    <div className="st-state-icon">
                      <Search size={28} aria-hidden="true" />
                    </div>
                    <h3>No matching accounts</h3>
                    <p>Try a different search or clear the filters.</p>
                    <button
                      type="button"
                      className="st-btn st-btn-secondary"
                      onClick={clearFilters}
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="st-table-container">
                      <table className="st-table">
                        <caption className="st-sr-only">User accounts</caption>
                        <thead>
                          <tr>
                            <th scope="col">Username</th>
                            <th scope="col">Full name</th>
                            <th scope="col">Email</th>
                            <th scope="col">Role</th>
                            <th scope="col">Status</th>
                            <th scope="col" className="st-th-actions">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAccounts.map((account) => {
                            const isSelf =
                              Number(account.id) === Number(user?.id);
                            const suspending = account.status === "Active";
                            return (
                              <tr key={account.id}>
                                <td data-label="Username" className="st-cell-main">
                                  <div className="st-main-name">
                                    {account.username}
                                    {isSelf && <span className="st-you">You</span>}
                                  </div>
                                  <div className="st-main-sub">
                                    Account ID {account.id}
                                  </div>
                                </td>
                                <td data-label="Full name">{account.name}</td>
                                <td data-label="Email" className="st-cell-email">
                                  {account.email}
                                </td>
                                <td data-label="Role">
                                  <RolePill role={account.role} />
                                </td>
                                <td data-label="Status">
                                  <StatusPill status={account.status} />
                                </td>
                                <td data-label="Actions" className="st-cell-actions">
                                  <div className="st-actions">
                                    <button
                                      type="button"
                                      className="st-icon-btn st-view"
                                      aria-label={`View ${account.username}`}
                                      onClick={(event) =>
                                        openDialog(event, { type: "view", account })
                                      }
                                    >
                                      <Eye size={18} aria-hidden="true" />
                                      <span className="st-action-text">View</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="st-icon-btn st-edit"
                                      aria-label={`Edit ${account.username}`}
                                      onClick={(event) =>
                                        openDialog(event, { type: "edit", account })
                                      }
                                    >
                                      <Pencil size={18} aria-hidden="true" />
                                      <span className="st-action-text">Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      className={`st-icon-btn ${
                                        suspending ? "st-suspend" : "st-reactivate"
                                      }`}
                                      aria-label={`${
                                        suspending ? "Suspend" : "Reactivate"
                                      } ${account.username}`}
                                      title={
                                        isSelf
                                          ? "You can't suspend your own account"
                                          : undefined
                                      }
                                      disabled={isSelf}
                                      onClick={(event) =>
                                        openDialog(event, { type: "status", account })
                                      }
                                    >
                                      {suspending ? (
                                        <UserX size={18} aria-hidden="true" />
                                      ) : (
                                        <UserCheck size={18} aria-hidden="true" />
                                      )}
                                      <span className="st-action-text">
                                        {suspending ? "Suspend" : "Reactivate"}
                                      </span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <p className="st-count" role="status">
                      Showing {filteredAccounts.length} of {accounts.length}{" "}
                      {accounts.length === 1 ? "account" : "accounts"}
                    </p>
                  </>
                )}
              </>
            )
          )}
        </section>

        {/* Backup and restore */}
        <section className="st-section" aria-labelledby="backup-heading">
          <div className="st-section-head">
            <div>
              <h2 id="backup-heading">Backup &amp; restore</h2>
              <p>
                Save a copy of all system data, or bring the system back from a backup
                file.
              </p>
            </div>
          </div>

          <div className="st-backup-grid">
            <div className="st-backup-tile">
              <div className="st-tile-icon">
                <Download size={22} aria-hidden="true" />
              </div>
              <h3>Back up data</h3>
              <p>
                Downloads every table (products, bales, suppliers, sales, accounts and
                logs) as one .json file.
              </p>
              <button
                type="button"
                className="st-btn st-btn-primary"
                onClick={handleBackupDownload}
                disabled={Boolean(backupBusy)}
              >
                <Download size={18} aria-hidden="true" />
                Download backup
              </button>
            </div>

            <div className="st-backup-tile">
              <div className="st-tile-icon st-tile-icon-danger">
                <RotateCcw size={22} aria-hidden="true" />
              </div>
              <h3>Restore data</h3>
              <p>
                Replaces the current data with a backup file. A safety copy of the
                current data is saved on the server first.
              </p>
              <button
                type="button"
                className="st-btn st-btn-danger-outline"
                onClick={(event) => openDialog(event, { type: "restore" })}
                disabled={Boolean(backupBusy)}
              >
                <RotateCcw size={18} aria-hidden="true" />
                Restore from backup
              </button>
            </div>
          </div>

          {backupNotice && (
            <p
              className={`st-notice st-notice-${
                backupNotice.type === "error" ? "error" : "success"
              } st-notice-inline`}
              role={backupNotice.type === "error" ? "alert" : "status"}
            >
              {backupNotice.type === "error" ? (
                <AlertTriangle size={18} aria-hidden="true" />
              ) : (
                <Check size={18} aria-hidden="true" />
              )}
              <span>{backupNotice.text}</span>
            </p>
          )}
        </section>

        {/* Preferences that are not wired to the server yet */}
        <div className="st-grid">
          <section className="st-card" aria-labelledby="general-heading">
            <h2 id="general-heading">General settings</h2>
            <p className="st-card-text">Configure basic system information.</p>

            <div className="st-field">
              <label htmlFor="general-system-name">System name</label>
              <input
                id="general-system-name"
                type="text"
                defaultValue="Inventory Management System"
              />
            </div>
            <div className="st-field">
              <label htmlFor="general-company">Company name</label>
              <input
                id="general-company"
                type="text"
                placeholder="Enter company name"
              />
            </div>
            <div className="st-field">
              <label htmlFor="general-currency">Currency</label>
              <select id="general-currency" defaultValue="PHP">
                <option value="PHP">Philippine Peso (₱)</option>
                <option value="USD">US Dollar ($)</option>
              </select>
            </div>

            <NotSavedHint id="general-hint" />
            <button
              type="button"
              className="st-btn st-btn-primary"
              disabled
              aria-describedby="general-hint"
            >
              Save changes
            </button>
          </section>

          <section className="st-card" aria-labelledby="inventory-heading">
            <h2 id="inventory-heading">Inventory settings</h2>
            <p className="st-card-text">Manage product and stock configurations.</p>

            <div className="st-field">
              <label htmlFor="inventory-low-stock">Low stock alert</label>
              <input
                id="inventory-low-stock"
                type="number"
                defaultValue="10"
                min="0"
                inputMode="numeric"
              />
            </div>
            <div className="st-field">
              <label htmlFor="inventory-default-status">Default stock status</label>
              <select id="inventory-default-status" defaultValue="Available">
                <option>Available</option>
                <option>Out of Stock</option>
              </select>
            </div>
            <div className="st-field">
              <label htmlFor="inventory-tracking">Stock tracking</label>
              <select id="inventory-tracking" defaultValue="Enabled">
                <option>Enabled</option>
                <option>Disabled</option>
              </select>
            </div>

            <NotSavedHint id="inventory-hint" />
            <button
              type="button"
              className="st-btn st-btn-primary"
              disabled
              aria-describedby="inventory-hint"
            >
              Save changes
            </button>
          </section>

          <section className="st-card" aria-labelledby="notify-heading">
            <h2 id="notify-heading">Notification settings</h2>
            <p className="st-card-text">Manage system alerts and notifications.</p>

            <ul className="st-options">
              {[
                [
                  "notify-low",
                  "Low stock notifications",
                  "Receive alerts when products reach low stock.",
                ],
                [
                  "notify-out",
                  "Out of stock alerts",
                  "Get notified when products are out of stock.",
                ],
                [
                  "notify-sales",
                  "Sales notifications",
                  "Receive notifications about sales transactions.",
                ],
              ].map(([id, title, description]) => (
                <li className="st-option" key={id}>
                  <label htmlFor={id}>
                    <span className="st-option-title">{title}</span>
                    <span className="st-option-desc">{description}</span>
                  </label>
                  <input id={id} type="checkbox" defaultChecked />
                </li>
              ))}
            </ul>

            <NotSavedHint id="notify-hint" />
            <button
              type="button"
              className="st-btn st-btn-primary"
              disabled
              aria-describedby="notify-hint"
            >
              Save preferences
            </button>
          </section>

          {sessionCard}
        </div>
      </div>

      {/* Dialogs live outside .st-content so position: fixed isn't trapped by its container. */}
      {dialog?.type === "add" && (
        <AccountFormDialog
          mode="add"
          onSubmit={handleAddAccount}
          onClose={closeDialog}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
        />
      )}

      {dialog?.type === "edit" && (
        <AccountFormDialog
          key={dialog.account.id}
          mode="edit"
          account={dialog.account}
          onSubmit={handleEditAccount}
          onClose={closeDialog}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
        />
      )}

      {dialog?.type === "view" && (
        <SettingsDialog
          labelId="view-title"
          onClose={closeDialog}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
        >
          <DialogHeader
            titleId="view-title"
            title="Account details"
            onClose={closeDialog}
          />
          <div className="st-modal-body">
            <dl className="st-details">
              <div>
                <dt>Account ID</dt>
                <dd>{dialog.account.id}</dd>
              </div>
              <div>
                <dt>Username</dt>
                <dd>{dialog.account.username}</dd>
              </div>
              <div>
                <dt>Full name</dt>
                <dd>{dialog.account.name}</dd>
              </div>
              <div>
                <dt>Email address</dt>
                <dd>{dialog.account.email}</dd>
              </div>
              <div>
                <dt>Role</dt>
                <dd>
                  <RolePill role={dialog.account.role} />
                </dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <StatusPill status={dialog.account.status} />
                </dd>
              </div>
            </dl>
          </div>
          <div className="st-modal-actions">
            <button
              type="button"
              className="st-btn st-btn-secondary"
              onClick={closeDialog}
            >
              Close
            </button>
          </div>
        </SettingsDialog>
      )}

      {dialog?.type === "status" && (
        <StatusDialog
          account={dialog.account}
          onConfirm={handleStatusChange}
          onClose={closeDialog}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
        />
      )}

      {dialog?.type === "restore" && (
        <RestoreDialog
          busy={backupBusy === "restore"}
          onRestore={handleRestore}
          onClose={closeDialog}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
        />
      )}

      {accountsLoading && isAdmin && <Loading message="Loading accounts..." />}
      {backupBusy === "download" && <Loading message="Preparing backup..." />}
      {backupBusy === "restore" && (
        <Loading message="Restoring data. Please do not close this page..." />
      )}
    </div>
  );
}

export default Settings;