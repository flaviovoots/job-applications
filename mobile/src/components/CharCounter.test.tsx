import { render, screen } from "@testing-library/react-native";

import { CharCounter } from "./CharCounter";

it.each([
  [0, "0 / 10,000", "#4b5563"],
  [10_000, "10,000 / 10,000", "#4b5563"],
  [10_001, "10,001 / 10,000", "#b91c1c"],
])("shows %d of 10,000, red only over the limit", async (n, text, color) => {
  await render(<CharCounter n={n} limit={10_000} />);

  expect(screen.getByText(text)).toHaveStyle({ color });
});
