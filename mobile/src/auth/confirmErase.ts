import { Alert } from "react-native";

import type { QueueCounts } from "../store/queries";

/**
 * Asks before the phone's unsent changes are erased, naming how many. Closing
 * the question is a no.
 */
export function confirmErase({
  waiting,
  problems,
}: QueueCounts): Promise<boolean> {
  const lost: string[] = [];
  if (waiting > 0) {
    lost.push(
      waiting === 1
        ? "1 change is waiting and will be lost."
        : `${waiting} changes are waiting and will be lost.`,
    );
  }
  if (problems > 0) {
    lost.push(
      `${problems} sync ${problems === 1 ? "problem" : "problems"} will be lost.`,
    );
  }

  return new Promise((resolve) => {
    Alert.alert(
      "Erase unsent changes?",
      lost.join(" "),
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: "Erase", style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
