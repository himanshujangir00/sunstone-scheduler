const API_ORIGIN = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const BASE_URL = API_ORIGIN ? `${API_ORIGIN}/api` : "/api";

async function request(path, options = {}) {
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers || {}),
  };

  const timeoutMs = options.timeoutMs ?? 65000;
  const controller = !options.signal ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers,
      signal: options.signal || controller?.signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      const timeoutErr = new Error("Backend request timed out while waking up. Please retry.");
      timeoutErr.isTimeout = true;
      timeoutErr.isNetworkError = true;
      throw timeoutErr;
    }
    if (err && typeof err === "object") {
      err.isNetworkError = true;
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail?.reasons && Array.isArray(err.detail.reasons)) {
        message = err.detail.reasons.join(" | ");
      } else if (typeof err?.detail === "string") {
        message = err.detail;
      } else if (err?.message) {
        message = err.message;
      }
    } catch {
      // ignore json parse failure
    }
    const httpErr = new Error(message);
    httpErr.status = res.status;
    throw httpErr;
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return res.json();
  }
  return res.text();
}

export const api = {
  getHealth: () => request("/health"),
  getBootstrap: () => request("/bootstrap"),
  getState: () => request("/state"),
  getResources: () => request("/resources"),
  getFaculty: () => request("/faculty"),
  getAnalytics: () => request("/analytics"),

  loadSunstonePreset: (autoGenerate = true) =>
    request(`/preset/sunstone?auto_generate=${autoGenerate}`, { method: "POST" }),

  loadSunstoneKLPreset: (autoGenerate = true) =>
    request(`/preset/sunstone-kl?auto_generate=${autoGenerate}`, { method: "POST" }),

  // Resource CRUD
  saveFaculty: (item) =>
    request("/faculty", { method: "POST", body: JSON.stringify(item) }),
  deleteFaculty: (id) =>
    request(`/faculty/${encodeURIComponent(id)}`, { method: "DELETE" }),

  saveSubject: (item) =>
    request("/subjects", { method: "POST", body: JSON.stringify(item) }),
  deleteSubject: (id) =>
    request(`/subjects/${encodeURIComponent(id)}`, { method: "DELETE" }),

  saveBatch: (item) =>
    request("/batches", { method: "POST", body: JSON.stringify(item) }),
  deleteBatch: (id) =>
    request(`/batches/${encodeURIComponent(id)}`, { method: "DELETE" }),

  saveRoom: (item) =>
    request("/rooms", { method: "POST", body: JSON.stringify(item) }),
  deleteRoom: (id) =>
    request(`/rooms/${encodeURIComponent(id)}`, { method: "DELETE" }),

  saveSlot: (item) =>
    request("/slots", { method: "POST", body: JSON.stringify(item) }),
  deleteSlot: (id) =>
    request(`/slots/${encodeURIComponent(id)}`, { method: "DELETE" }),

  bulkImportResources: (payload) =>
    request("/resources/bulk-import", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  parsePdfResources: (file, resourceType) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("resource_type", resourceType);
    return request("/resources/parse-pdf", {
      method: "POST",
      body: formData,
    });
  },

  // Scheduler & DnD Validation
  generateTimetable: (payload = {}) =>
    request("/schedule/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  validateMove: (payload) =>
    request("/schedule/validate-move", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  applyMove: (payload) =>
    request("/schedule/move", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Emergency Leave & Smart Substitution
  findSubstitutes: (payload) =>
    request("/schedule/substitute", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  assignSubstitute: (payload) =>
    request("/schedule/assign-substitute", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  fetchIcs: (filterType, filterId) => {
    const params = new URLSearchParams();
    if (filterType && filterType !== "all" && filterId) {
      params.set("filter_type", filterType);
      params.set("filter_id", filterId);
    }
    const qs = params.toString();
    return request(`/export/ics${qs ? `?${qs}` : ""}`);
  },
};
