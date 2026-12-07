export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// the API answers {"detail": {"code", "message"}} for its own errors
// and {"detail": [...]} for FastAPI's validation errors
export function toApiError(status: number, body: unknown): ApiError {
  const detail = isRecord(body) ? body.detail : undefined;
  if (isRecord(detail) && typeof detail.code === "string") {
    const message = typeof detail.message === "string" ? detail.message : detail.code;
    return new ApiError(detail.code, message, status);
  }
  if (Array.isArray(detail)) {
    return new ApiError("invalid_request", "the request was not valid", status);
  }
  if (status >= 500) {
    return new ApiError("server", "server error", status);
  }
  return new ApiError("unknown", `unexpected response ${status}`, status);
}

const FRIENDLY: Record<string, string | undefined> = {
  outside_map: "That spot is outside the map box. Click inside the dotted box.",
  too_far_from_road:
    "That spot is more than 300 m from the nearest road, for example on the water. Click closer to a street.",
  same_location: "Pickup and dropoff are the same place. Click a different dropoff.",
  route_not_found: "No route was found between those spots. Try two different spots.",
  no_idle_vehicle: "All cars are busy right now. Try again in a minute.",
  invalid_request: "That request was not valid. Click two spots on the map and try again.",
  network: "Could not reach the server. Check your connection and try again.",
  server: "The server had a problem. Try again in a moment.",
};

const FALLBACK = "Something went wrong. Please try again.";

export function friendlyMessage(code: string): string {
  return FRIENDLY[code] ?? FALLBACK;
}