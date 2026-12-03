import { apiRequest } from "./Api";

export async function getBales() {
  const data = await apiRequest("bales");
  const bales = Array.isArray(data) ? data : data?.bales;
  if (!Array.isArray(bales)) {
    throw new Error("Bale API response must be an array.");
  }
  return bales;
}

export function saveBales(records) {
  return apiRequest("bales", { method: "PUT", body: records });
}

export function saveBale(record) {
  return apiRequest("bales", { method: "PUT", body: record });
}