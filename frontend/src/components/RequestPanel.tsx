import { nextHint } from "../state/requestSpots";
import type { Spots } from "../state/requestSpots";
import type { Notice } from "../hooks/useDeliveryRequest";
import type { Point } from "../types/api";

type Props = {
  spots: Spots;
  pending: boolean;
  notice: Notice;
  canSubmit: boolean;
  onSubmit: () => void;
  onClear: () => void;
};

function where(point: Point | null): string {
  return point === null ? "not chosen yet" : `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`;
}

// the form for the two-click request: what to do next, the chosen spots, and the buttons
export function RequestPanel({ spots, pending, notice, canSubmit, onSubmit, onClear }: Props) {
  const hasSpots = spots.pickup !== null;
  return (
    <div className="panel">
      <h3>Request a delivery</h3>
      <p className="hint">{nextHint(spots)}</p>
      <ul className="plain-list">
        <li>A pickup: {where(spots.pickup)}</li>
        <li>B drop-off: {where(spots.dropoff)}</li>
      </ul>
      <div className="actions">
        <button type="button" className="button" disabled={!canSubmit} onClick={onSubmit}>
          {pending ? "Requesting..." : "Request delivery"}
        </button>
        <button type="button" className="button" disabled={pending || !hasSpots} onClick={onClear}>
          Clear
        </button>
      </div>
      {notice && (
        <p className={`notice notice-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>
          <strong>{notice.kind === "error" ? "Problem:" : "Done:"}</strong> {notice.text}
        </p>
      )}
    </div>
  );
}