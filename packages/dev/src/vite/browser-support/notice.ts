/**
 * The notice a browser older than the application supports shows in place of a
 * broken page. The script runs in that browser, so it keeps to ES5 and to
 * styles every browser knows. A browser that is not built on Chromium is left
 * alone, except Internet Explorer.
 *
 * @param minimumChromeVersion - The oldest Chrome version the application supports
 */
export function createBrowserNoticeScript(minimumChromeVersion: number): string {
  return String.raw`
(function () {
  var userAgent = navigator.userAgent;
  var chromium = /Chrom(?:e|ium)\/(\d+)/.exec(userAgent);
  var isInternetExplorer = /MSIE|Trident/.test(userAgent);

  if (chromium ? Number(chromium[1]) >= ${minimumChromeVersion} : !isInternetExplorer) {
    return;
  }

  var notice = document.createElement("div");
  notice.id = "__vef-browser-notice";
  notice.style.cssText = "position:fixed;top:0;right:0;bottom:0;left:0;z-index:10000;background:#f6f9fc;color:#1f2937;text-align:center;font:14px/1.8 'Microsoft YaHei',sans-serif";
  notice.innerHTML =
    '<div style="margin:18vh auto 0;width:440px;padding:32px;background:#fff;border:1px solid #e5e7eb;border-radius:12px">' +
      '<div style="margin-bottom:12px;font-size:20px;font-weight:bold">浏览器版本过低</div>' +
      '<div>当前浏览器' + (chromium ? '内核为 Chrome ' + chromium[1] : '为 Internet Explorer') + '，本系统需要 Chrome ${minimumChromeVersion} 或更高版本。</div>' +
      '<div style="margin-bottom:20px">请升级浏览器后重新打开，或联系管理员处理。</div>' +
      '<button type="button" style="padding:0;border:0;background:none;color:#6b7280;font:inherit;text-decoration:underline;cursor:pointer">仍要继续（页面可能显示异常）</button>' +
    '</div>';
  notice.getElementsByTagName("button")[0].onclick = function () {
    document.body.removeChild(notice);
  };
  document.body.appendChild(notice);
})();
`;
}
