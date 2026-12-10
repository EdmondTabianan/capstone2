import { apiRequest } from "./Api";

export function getDashboardData(startDate, endDate) {
  const query = new URLSearchParams({ from: startDate, to: endDate });
  return apiRequest(`dashboard?${query.toString()}`);
}
