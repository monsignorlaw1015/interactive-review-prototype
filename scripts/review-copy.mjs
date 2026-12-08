// Runs in the browser, including after reopening the exported HTML.
export function inspectReviewCopy() {
  const issues = [];
  const structures = [];
  const sections = document.querySelectorAll(
    '[data-review-title="需求说明"][data-review-panel="requirements"] .review-requirements-card > section, [data-review-panel="demo"] .prd-panel > .prd-section'
  );
  const weight = element => Number(getComputedStyle(element).fontWeight);
  for (const section of sections) {
    const title = section.querySelector(':scope > h2, :scope > h3, :scope > h4');
    const body = section.querySelector(':scope > p, :scope > ul, :scope > ol');
    const label = section.closest('[data-review-panel]').id;
    if (!title?.textContent.trim() || !body?.textContent.trim() ||
        weight(title) <= weight(body) || getComputedStyle(title).display === 'inline') {
      issues.push(label + '：说明需要独立加粗标题与正文段落或列表');
    }
    structures.push([...section.querySelectorAll('h2,h3,h4,p,ul,ol,li,strong,b,em')]
      .map(element => [element.tagName, weight(element)]));
  }
  for (const panel of document.querySelectorAll('[data-review-panel="demo"] .prd-panel')) {
    if (!panel.querySelector(':scope > .prd-section') || [...panel.childNodes].some(node =>
      node.nodeType === Node.TEXT_NODE && node.textContent.trim())) {
      issues.push(panel.closest('[data-review-panel]').id + '：页面说明须按栏目分块');
    }
  }
  return { issues, structures };
}
