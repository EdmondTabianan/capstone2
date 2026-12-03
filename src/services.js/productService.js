import { apiGetArray, apiRequest } from "./Api";

export function getProducts() {
  return apiGetArray("products");
}

export function saveProducts(records) {
  return apiRequest("products", { method: "PUT", body: records });
}

export function getCategories() {
  return apiGetArray("categories");
}

export function createCategory(name) {
  return apiRequest("categories", {
    method: "POST",
    body: { name },
  });
}