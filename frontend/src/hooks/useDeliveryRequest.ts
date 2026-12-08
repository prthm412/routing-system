import { useCallback, useRef, useState } from "react";
import { friendlyMessage } from "../api/errors";
import { describeRequestError } from "../api/requestError";
import { insideBox } from "../map/bounds";
import { NO_SPOTS, canRequest, placeSpot } from "../state/requestSpots";
import type { Spots } from "../state/requestSpots";
import { shortId } from "../text";
import type { Delivery, Point } from "../types/api";

export type Notice = { kind: "success" | "error"; text: string } | null;

type Options = {
  send: (pickup: Point, dropoff: Point) => Promise<Delivery>;
  onCreated: (delivery: Delivery) => void;
};

// The two-click request: choose two spots, press the button, get a plain sentence back.
// A failed request keeps both spots so the visitor can move one and try again.
export function useDeliveryRequest({ send, onCreated }: Options) {
  const [spots, setSpots] = useState<Spots>(NO_SPOTS);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  // a second click can arrive before React has redrawn the disabled button, so keep a flag too
  const inFlight = useRef(false);

  const place = useCallback((point: Point) => {
    if (inFlight.current) {
      return;
    }
    if (!insideBox(point)) {
      setNotice({ kind: "error", text: friendlyMessage("outside_map") });
      return;
    }
    setNotice(null);
    setSpots((current) => placeSpot(current, point));
  }, []);

  const clear = useCallback(() => {
    if (inFlight.current) {
      return;
    }
    setSpots(NO_SPOTS);
    setNotice(null);
  }, []);

  const submit = useCallback(async () => {
    const { pickup, dropoff } = spots;
    if (pickup === null || dropoff === null || inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    setNotice(null);
    try {
      const delivery = await send(pickup, dropoff);
      onCreated(delivery);
      setSpots(NO_SPOTS);
      setNotice({
        kind: "success",
        text: `Delivery requested. Car ${shortId(delivery.vehicle_id)} is on its way to the pickup.`,
      });
    } catch (error) {
      setNotice({ kind: "error", text: describeRequestError(error) });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }, [spots, send, onCreated]);

  return { spots, pending, notice, canSubmit: canRequest(spots, pending), place, clear, submit };
}