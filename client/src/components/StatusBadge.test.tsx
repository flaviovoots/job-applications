import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { STATUS_LABELS, STATUSES } from "../../../shared/fields.js";
import StatusBadge from "./StatusBadge";

describe("StatusBadge", () => {
  it("shows the status's label in its colors", () => {
    render(<StatusBadge status="no_response" />);

    const badge = screen.getByText("No response");
    expect(badge.tagName).toBe("SPAN");
    expect(badge.className).toContain("bg-purple-100 text-purple-800");
  });

  // S6.5 checks in a browser that the seven colors look different.
  it("gives the seven statuses seven different class strings", () => {
    render(
      <>
        {STATUSES.map((status) => (
          <StatusBadge key={status} status={status} />
        ))}
      </>,
    );

    const classes = STATUSES.map(
      (status) => screen.getByText(STATUS_LABELS[status]).className,
    );
    expect(new Set(classes).size).toBe(7);
  });
});
