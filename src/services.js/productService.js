import { apiGetArray, apiRequest } from "./Api";

export function getProducts() {
  return apiGetArray("products");
}

export function saveProducts(batch) {
  return apiRequest("products", { method: "PUT", body: batch });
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