import { ApiError, friendlyMessage } from "./errors";

// Which spot an API error is about: the API starts its message with "pickup" or "dropoff"
// for the errors that belong to one spot (outside_map and too_far_from_road).
function spotName(error: ApiError): string | null {
  if (error.code !== "outside_map" && error.code !== "too_far_from_road") {
    return null;
  }
  if (error.message.startsWith("pickup")) {
    return "pickup";
  }
  if (error.message.startsWith("dropoff")) {
    return "drop-off";
  }
  return null;
}

// the sentence shown to the visitor when asking for a delivery fails, whatever went wrong
export function describeRequestError(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return friendlyMessage("unknown");
  }
  const name = spotName(error);
  const text = friendlyMessage(error.code);
  // "That spot is ..." becomes "The drop-off spot is ...", so the visitor knows which marker to move
  return name === null ? text : text.replace(/^That spot/, `The ${name} spot`);
}