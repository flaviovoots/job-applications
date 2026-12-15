import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { STATUS_LABELS, STATUSES } from "../../../shared/fields.js";
import { StatusBadge } from "./StatusBadge";

it("shows the status's label in its colors", async () => {
  await render(<StatusBadge status="no_response" />);

  expect(screen.getByText("No response")).toHaveStyle({
    color: "#6e11b0",
    backgroundColor: "#f3e8ff",
  });
});

it("gives the seven statuses seven different pairs of colors", async () => {
  await render(
    <>
      {STATUSES.map((status) => (
        <StatusBadge key={status} status={status} />
      ))}
    </>,
  );

  const pairs = STATUSES.map((status) => {
    const badge = screen.getByText(STATUS_LABELS[status]);
    const { color, backgroundColor } = StyleSheet.flatten(badge.props.style);
    return `${String(color)} on ${String(backgroundColor)}`;
  });
  expect(new Set(pairs).size).toBe(7);
});
