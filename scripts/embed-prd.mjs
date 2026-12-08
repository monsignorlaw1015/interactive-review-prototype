import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { marked } from 'marked';

const [prdPath, htmlPath, diagramDir] = process.argv.slice(2);
if (!prdPath || !htmlPath) throw Error('用法: node embed-prd.mjs PRD.md 原型.html [Mermaid SVG 目录]');
const source = readFileSync(prdPath, 'utf8');
const html = readFileSync(htmlPath, 'utf8');
const start = '<!-- @review-prd:source:start -->';
const end = '<!-- @review-prd:source:end -->';
const from = html.indexOf(start);
const to = html.indexOf(end);
if (from < 0 || to < from) throw Error('缺少 PRD 正文插槽');

const renderer = new marked.Renderer();
const ids = new Map();
let diagramIndex = 0;
let chapters = 0;
renderer.heading = function (token) {
  const stem = token.text.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  const base = 'prd-' + (stem || 'section');
  const count = (ids.get(base) || 0) + 1;
  ids.set(base, count);
  const id = count === 1 ? base : base + '-' + count;
  const slot = token.depth === 2 && ++chapters === 2 ? '<div data-prd-feature-target></div>' : '';
  return `${slot}<h${token.depth} id="${id}">${this.parser.parseInline(token.tokens)}</h${token.depth}>`;
};
renderer.code = function (token) {
  if (token.lang === 'svg') return `<figure>${token.text}</figure>`;
  if (token.lang !== 'mermaid') return marked.Renderer.prototype.code.call(this, token);
  if (!diagramDir) throw Error('请先转换 Mermaid 并传入 SVG 目录');
  const index = diagramIndex++;
  const svg = readFileSync(join(diagramDir, `diagram-${index}.svg`), 'utf8');
  const hash = createHash('sha256').update(token.text.trim()).digest('hex');
  if (!svg.includes(`data-prd-diagram-sha256="${hash}"`)) throw Error(`Mermaid 图 ${index + 1} 与 PRD 源文不一致`);
  return `<figure>${svg}</figure>`;
};
const rendered = marked.parse(source, { renderer });
writeFileSync(htmlPath, html.slice(0, from + start.length) + '\n' + rendered + (chapters === 1 ? '<div data-prd-feature-target></div>' : '') + '\n' + html.slice(to));
