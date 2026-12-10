const configuredApiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const currentHost =
  typeof window === "undefined" ? "localhost" : window.location.hostname;
const isLoopbackApi = /^https?:\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/i.test(
  configuredApiUrl
);
const localApiUrl = isLoopbackApi ? new URL(configuredApiUrl) : null;
const useDevelopmentProxy =
  process.env.NODE_ENV === "development" &&
  localApiUrl?.protocol === "http:" &&
  (!localApiUrl.port || localApiUrl.port === "80");
const API_BASE_URL = useDevelopmentProxy
  ? localApiUrl.pathname.replace(/\/+$/, "")
  : configuredApiUrl.replace(
  /^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/]|$)/i,
  (_, protocol) => `${protocol}${currentHost}`
);

export async function apiRequest(endpoint, options = {}) {
  if (!API_BASE_URL) {
    throw new Error("REACT_APP_API_URL is not configured.");
  }

  const { method = "GET", body, headers = {}, ...fetchOptions } = options;
  const [endpointPath, query = ""] = endpoint.split("?", 2);
  const endpointUrl = `${API_BASE_URL}/${endpointPath}.php${query ? `?${query}` : ""}`;
  const response = await fetch(endpointUrl, {
    ...fetchOptions,
    method,
    credentials: fetchOptions.credentials || "include",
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
    const error = new Error(
      data?.error || `${endpoint} request failed: ${response.status}`
    );
    error.status = response.status;
    throw error;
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