import { apiGetArray, apiRequest } from "./Api";

export function getSuppliers() {
  return apiGetArray("suppliers");
}

export function saveSuppliers(records) {
  return apiRequest("suppliers", { method: "PUT", body: records });
}