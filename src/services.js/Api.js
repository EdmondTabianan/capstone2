const API_BASE_URL = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

export async function apiRequest(endpoint, options = {}) {
  if (!API_BASE_URL) {
    throw new Error("REACT_APP_API_URL is not configured.");
  }

  const { method = "GET", body, headers = {}, ...fetchOptions } = options;
  const response = await fetch(`${API_BASE_URL}/${endpoint}.php`, {
    ...fetchOptions,
    method,
    headers: {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  let data = null;
  const responseText = await response.text();
  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      if (response.ok) {
        throw new Error(`${endpoint} API returned invalid JSON.`);
      }
    }
  }

  if (!response.ok) {
    throw new Error(
      data?.error || `${endpoint} request failed: ${response.status}`
    );
  }

  return data;
}

export async function apiGetArray(endpoint) {
  const data = await apiRequest(endpoint);
  if (!Array.isArray(data)) {
    throw new Error(`${endpoint} API response must be an array.`);
  }
  return data;
}