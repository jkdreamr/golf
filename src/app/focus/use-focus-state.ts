import { useLiveQuery } from "dexie-react-hooks";
import { readFocusState } from "../../intelligence/focus-store";

export function useFocusState() {
  return useLiveQuery(readFocusState, []);
}
