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

export function buildApiUrl(endpoint) {
  if (!API_BASE_URL) {
    throw new Error("REACT_APP_API_URL is not configured.");
  }
  const [endpointPath, query = ""] = endpoint.split("?", 2);
  return `${API_BASE_URL}/${endpointPath}.php${query ? `?${query}` : ""}`;
}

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

  const contentType = response.headers.get("content-type") || "";
  const isJsonContentType =
    /^(application\/json|application\/[\w.+-]+\+json)(?:\s*;|$)/i.test(
      contentType
    );
  let data = null;
  const responseText = await response.text();
  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      console.error("Invalid API JSON response:", {
        url: endpointUrl,
        status: response.status,
        contentType: contentType || null,
        response: responseText.slice(0, 1000),
      });
      const error = new Error(
        `${endpoint} API returned invalid JSON (HTTP ${response.status}, content-type ${contentType || "missing"}).`
      );
      error.status = response.status;
      throw error;
    }
  } else {
    console.error("Empty API response:", {
      url: endpointUrl,
      status: response.status,
      contentType: contentType || null,
    });
    const error = new Error(
      `${endpoint} API returned an empty response (HTTP ${response.status}).`
    );
    error.status = response.status;
    throw error;
  }

  if (!isJsonContentType) {
    console.error("Unexpected API response content type:", {
      url: endpointUrl,
      status: response.status,
      contentType: contentType || null,
      response: responseText.slice(0, 1000),
    });
    const error = new Error(
      `${endpoint} API returned an unexpected content type: ${contentType || "missing"} (HTTP ${response.status}).`
    );
    error.status = response.status;
    throw error;
  }

  if (!response.ok) {
    const error = new Error(
      data?.error ||
        data?.message ||
        `${endpoint} request failed: ${response.status}`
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