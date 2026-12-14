import { Login } from ".";
import { renderInRouter, screen } from "../../../test-utils";

describe("Login", () => {
  it("shows the footer above the copyright line", async () => {
    await renderInRouter(<Login footer={<span>授权单位：测试医院</span>} onLogin={vi.fn()} />);

    const footer = await screen.findByText("授权单位：测试医院");

    expect(footer.compareDocumentPosition(screen.getByText(/All rights reserved/))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
