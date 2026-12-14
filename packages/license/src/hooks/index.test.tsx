import { HTTP_CLIENT } from "@vef-framework-react/core";

import { createTestApiClient, render, screen } from "../../test-utils";
import { useLicensed } from "./index";

function LicensedProbe({ code }: { code: string }) {
  const licensed = useLicensed(code);

  return <span>{licensed === undefined ? "unknown" : String(licensed)}</span>;
}

function renderWithGranted(code: string, granted: string[]) {
  const apiClient = createTestApiClient();
  const post = vi.spyOn(Object.getPrototypeOf(apiClient[HTTP_CLIENT]), "post")
    .mockImplementation(() => Promise.resolve({ data: granted }));

  render(<LicensedProbe code={code} />, { apiClient });

  return post;
}

describe("useLicensed", () => {
  afterEach(() => vi.restoreAllMocks());

  it("reports a granted item", async () => {
    renderWithGranted("hr", ["hr", "mms"]);

    expect(await screen.findByText("true")).toBeInTheDocument();
  });

  it("reports an item the license does not grant", async () => {
    renderWithGranted("hr", ["mms"]);

    expect(await screen.findByText("false")).toBeInTheDocument();
  });

  it("is unknown until the granted items load", () => {
    renderWithGranted("hr", ["hr"]);

    expect(screen.getByText("unknown")).toBeInTheDocument();
  });

  it("asks the license resource for the granted items", async () => {
    const post = renderWithGranted("hr", ["hr"]);

    await screen.findByText("true");
    expect(post).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ data: expect.objectContaining({ resource: "sys/license", action: "find_granted" }) })
    );
  });
});
