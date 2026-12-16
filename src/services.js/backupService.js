import { buildApiUrl } from "./Api";

const MAX_RESTORE_BYTES = 32 * 1024 * 1024;

async function readFailure(response) {
  let message = `Request failed (HTTP ${response.status}).`;
  try {
    const data = await response.json();
    if (data?.error) message = data.error;
  } catch {
    // The server answered with something other than JSON; keep the generic message.
  }
  const error = new Error(message);
  error.status = response.status;
  return error;
}

function backupFileName() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `leslys-backup-${date}-${time}.json`;
}

export async function downloadBackup() {
  const response = await fetch(buildApiUrl("API/backup"), {
    credentials: "include",
  });
  if (!response.ok) throw await readFailure(response);

  const blob = await response.blob();
  // A finished backup always ends with this marker; a cut-off download does not.
  const tail = await blob.slice(Math.max(0, blob.size - 40)).text();
  if (!tail.includes('"complete":true}')) {
    throw new Error("The backup was cut off before it finished. Please try again.");
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = backupFileName();
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function restoreBackup(file, confirmation) {
  if (file.size > MAX_RESTORE_BYTES) {
    throw new Error("The backup file is larger than 32 MB.");
  }
  const body = new FormData();
  body.append("file", file);
  body.append("confirm", confirmation);

  const response = await fetch(buildApiUrl("API/backup"), {
    method: "POST",
    credentials: "include",
    body,
  });
  if (!response.ok) throw await readFailure(response);

  try {
    return await response.json();
  } catch {
    throw new Error("The server finished, but its reply could not be read. Reload and check your data.");
  }
}