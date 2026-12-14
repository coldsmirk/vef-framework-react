import { BaseLayout } from ".";
import { render, screen } from "../../../test-utils";

describe("BaseLayout", () => {
  it("places the banner between the header and the tabs", () => {
    render(
      <BaseLayout banner={<p>授权即将到期</p>} header={<p>页头</p>} tabs={<p>标签页</p>}>
        <p>页面</p>
      </BaseLayout>
    );

    const banner = screen.getByText("授权即将到期");

    expect(screen.getByText("页头").compareDocumentPosition(banner)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(banner.compareDocumentPosition(screen.getByText("标签页"))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("keeps the banner while the main content is maximized, as it keeps the tabs", () => {
    render(
      <BaseLayout isMainContentMaximum banner={<p>授权即将到期</p>} header={<p>页头</p>} tabs={<p>标签页</p>}>
        <p>页面</p>
      </BaseLayout>
    );

    expect(screen.queryByText("页头")).not.toBeInTheDocument();
    expect(screen.getByText("授权即将到期")).toBeInTheDocument();
  });

  it("adds no section for the banner when none is given", () => {
    const { container } = render(
      <BaseLayout header={<p>页头</p>} tabs={<p>标签页</p>}>
        <p>页面</p>
      </BaseLayout>
    );

    expect(container.querySelectorAll("section")).toHaveLength(1);
  });
});
