import { useCallback, useState } from "react";
import { readOwnIds, rememberOwnId } from "../state/ownDeliveries";

// the ids of this visitor's own deliveries; `remember` is called when a request succeeds
export function useOwnDeliveries(): { ownIds: ReadonlySet<string>; remember: (id: string) => void } {
  const [ownIds, setOwnIds] = useState<ReadonlySet<string>>(readOwnIds);
  const remember = useCallback((id: string) => setOwnIds(rememberOwnId(id)), []);
  return { ownIds, remember };
}