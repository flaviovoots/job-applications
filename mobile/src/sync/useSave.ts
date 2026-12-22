import { useState } from "react";

import type { NewOp } from "../store/outbox";
import { useQueueChange } from "./useQueueChange";

/** For a change that couldn't be written to the phone's database. */
export const NOT_SAVED = "Couldn't save on this phone. Try again.";

/**
 * Queues a button's change. `saving` disables the button, and `message` says
 * so when the change couldn't be queued. After a change that was, `saving`
 * stays true: the button goes away with it, and a second tap on its way out
 * would queue the change twice.
 */
export function useSave() {
  const queueChange = useQueueChange();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  /** Gives whether it worked. With no operations, there's nothing to queue. */
  async function save(ops: NewOp[]): Promise<boolean> {
    setSaving(true);
    setMessage(null);
    try {
      if (ops.length > 0) await queueChange(ops);
      return true;
    } catch {
      setMessage(NOT_SAVED);
      setSaving(false);
      return false;
    }
  }

  return { saving, message, save };
}
