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

export async function saveBale(record) {
  const records = await getBales();
  const existingIndex = records.findIndex(
    (bale) => String(bale.id) === String(record.id)
  );
  const updatedRecords =
    existingIndex === -1
      ? [...records, record]
      : records.map((bale, index) =>
          index === existingIndex ? record : bale
        );

  return saveBales(updatedRecords);
}