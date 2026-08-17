import { ProtocolWithReturn } from "webext-bridge";

import { StoredEvents } from "./contents/all/stateManager/variables";

declare module "webext-bridge" {
  export interface ProtocolMap {
    stopRecording: { status: "success" | "error"; message?: string };
    // to specify the return type of the message,
    // use the `ProtocolWithReturn` type wrapper
    replayTheseEvents: { events: StoredEvents };
    bar: ProtocolWithReturn<CustomDataType, CustomReturnType>;
  }
}
