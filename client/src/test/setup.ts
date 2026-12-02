import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { queryClient } from "../queryClient";

beforeEach(() => {
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    ...defaults,
    queries: { ...defaults.queries, retry: false },
  });
  // jsdom doesn't load Google's script. Fresh mocks in each test, so call
  // counts don't pass from one test to the next.
  window.google = {
    accounts: { id: { initialize: vi.fn(), renderButton: vi.fn() } },
  };
  // jsdom doesn't implement confirm(). A test that cancels sets the return
  // to false.
  window.confirm = vi.fn(() => true);
  // jsdom 31 has no Popover API, and its default styles hide a popover until
  // it matches :popover-open, which never happens there. These stand-ins
  // show and hide it with an inline style, so what it holds can be found by
  // role and take focus. jsdom also never fires the toggle event a browser
  // fires when a popover closes, so a test that needs one fires it.
  HTMLElement.prototype.showPopover = vi.fn(function (this: HTMLElement) {
    this.style.display = "block";
  });
  HTMLElement.prototype.hidePopover = vi.fn(function (this: HTMLElement) {
    this.style.removeProperty("display");
  });
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  delete window.google;
  // GoogleButton sets this when it mounts before the library has loaded.
  delete window.onGoogleLibraryLoad;
});
