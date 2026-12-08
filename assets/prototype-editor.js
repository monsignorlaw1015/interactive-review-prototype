/**
 * proto-gen 通用文案编辑运行时。
 * 显式绑定优先：给需要跨页同步的元素添加 data-proto-edit="稳定键"。
 * 未显式绑定的产品界面文案与右侧功能说明会在初始化时自动绑定，避免新增页面漏标。
 * 编辑 placeholder/title/aria-label 等属性时，同时添加 data-proto-edit-attr="属性名"。
 */
(() => {
  const currentScript = document.currentScript;
  if (currentScript) currentScript.dataset.protoEditorRuntime = '';
  // Text edits replace text only on leaf nodes; rich containers keep their child markup.
  const editableSelector = '[data-proto-edit-attr][data-proto-edit], [data-proto-edit]:not(:has(*))';
  let storageKey = `proto-gen:draft:${location.pathname}:${document.title}`;
  const original = new Map();
  let editing = false;
  let dirty = false;
  let fileHandle = null;
  let embedded = {};
  let patchData = {};
  const autoScopeSelector = '.prototype-viewport, .macos-window, .mobile-frame, .prd-panel, .rc-static-ui, [data-review-panel="requirements"]';
  const autoExcludeSelector = [
    '.proto-nav', '.toc-sidebar', '.section-label', '.flow-overview',
    '[data-proto-editor-ui]', 'script', 'style', 'svg', 'path', 'defs'
  ].join(',');

  const stablePath = el => {
    const section = el.closest('[data-review-panel][id], [id^="section-"]');
    const parts = [];
    let node = el;
    while (node && node !== section) {
      const tag = node.tagName.toLowerCase();
      const siblings = node.parentElement
        ? [...node.parentElement.children].filter(item => item.tagName === node.tagName)
        : [];
      parts.unshift(`${tag}:${Math.max(1, siblings.indexOf(node) + 1)}`);
      node = node.parentElement;
    }
    return `${section?.id || 'prototype'}/${parts.join('/')}`;
  };

  const bindAttribute = (el, attr) => {
    if (!el.hasAttribute(attr) || !el.getAttribute(attr)?.trim()) return;
    if (el.hasAttribute('data-proto-edit')) return;
    el.dataset.protoEdit = `auto:${stablePath(el)}@${attr}`;
    el.dataset.protoEditAttr = attr;
    el.dataset.protoEditAuto = '';
  };

  const autoBind = () => {
    document.querySelectorAll(autoScopeSelector).forEach(scope => {
      scope.querySelectorAll('input[placeholder],textarea[placeholder],[title],[aria-label]').forEach(el => {
        if (el.closest(autoExcludeSelector)) return;
        ['placeholder', 'title', 'aria-label'].some(attr => {
          if (!el.hasAttribute(attr)) return false;
          bindAttribute(el, attr);
          return true;
        });
      });

      const elements = [...scope.querySelectorAll('*')].filter(el => {
        if (el.matches(autoExcludeSelector) || el.closest(autoExcludeSelector)) return false;
        if (el.matches(editableSelector) || ['INPUT', 'TEXTAREA', 'SELECT', 'OPTION'].includes(el.tagName)) return false;
        return [...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      });

      elements.forEach(el => {
        const textNodes = [...el.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        if (el.childElementCount === 0 && textNodes.length === 1) {
          el.dataset.protoEdit = `auto:${stablePath(el)}`;
          el.dataset.protoEditAuto = '';
          return;
        }
        textNodes.forEach((node, index) => {
          const span = document.createElement('span');
          span.dataset.protoEdit = `auto:${stablePath(el)}#text-${index + 1}`;
          span.dataset.protoEditAuto = '';
          span.textContent = node.textContent;
          node.replaceWith(span);
        });
      });
    });
  };

  const css = `
    .proto-editor-toolbar{position:fixed;left:50%;bottom:18px;z-index:2147483641;display:none;align-items:center;gap:8px;padding:8px;border:1px solid #dfe3e8;border-radius:10px;background:rgb(255 255 255/.96);box-shadow:0 12px 36px rgb(10 37 64/.18);transform:translateX(-50%);backdrop-filter:blur(12px);font:13px/1 system-ui,sans-serif}
    .proto-editor-toolbar.proto-editor-actions{display:flex;left:auto;right:18px;transform:none}body.proto-editor-active .proto-editor-toolbar{display:flex}body.proto-editor-active [data-action="edit"]{display:none}
    @media(max-width:620px){body.proto-editor-active .proto-editor-toolbar:not(.proto-editor-actions){bottom:76px}}
    .proto-editor-toolbar button{height:34px;padding:0 13px;border:1px solid #d1d5db;border-radius:6px;background:#fff;color:#0a2540;font:500 13px/1 system-ui,sans-serif;cursor:pointer}.proto-editor-toolbar .primary{color:#fff;border-color:#635bff;background:#635bff}.proto-editor-toolbar .danger{color:#b42318}.proto-editor-status{padding:0 6px;color:#6b7280;white-space:nowrap}
    body.proto-editor-active :is(${editableSelector}){outline:1px dashed rgb(99 91 255/.48);outline-offset:3px;cursor:text}body.proto-editor-active :is(${editableSelector}):hover,body.proto-editor-active :is(${editableSelector}):focus{outline:2px solid #635bff;background:rgb(238 240 255/.72)}
    @media print{.proto-editor-launcher,.proto-editor-toolbar{display:none!important}}
  `;

  const style = document.createElement('style');
  style.dataset.protoEditorUi = '';
  style.textContent = css;

  const outside = document.createElement('div');
  outside.className = 'proto-editor-toolbar proto-editor-actions';
  outside.dataset.protoEditorUi = '';
  outside.innerHTML = '<button type="button" class="primary proto-editor-launcher" data-action="edit">编辑</button><button type="button" data-action="export">导出</button>';

  const toolbar = document.createElement('div');
  toolbar.className = 'proto-editor-toolbar';
  toolbar.dataset.protoEditorUi = '';
  toolbar.innerHTML = '<span class="proto-editor-status" role="status">尚未修改</span><button type="button" data-action="reset">恢复</button><button type="button" data-action="save">保存到现有文件</button><button type="button" class="primary" data-action="done">完成编辑</button>';

  const getValue = el => {
    const attr = el.dataset.protoEditAttr;
    return attr ? (el.getAttribute(attr) || '') : el.textContent.trim();
  };

  const setValue = (el, value) => {
    const attr = el.dataset.protoEditAttr;
    if (attr) el.setAttribute(attr, value);
    else if (el.textContent !== value) el.textContent = value;
  };

  const peers = key => [...document.querySelectorAll(editableSelector)].filter(el => el.dataset.protoEdit === key);
  const status = text => { toolbar.querySelector('.proto-editor-status').textContent = text; };

  const captureOriginal = () => {
    document.querySelectorAll(editableSelector).forEach(el => {
      if (!original.has(el.dataset.protoEdit)) original.set(el.dataset.protoEdit, getValue(el));
    });
  };

  const applyPatch = patch => {
    Object.entries(patch || {}).forEach(([key, value]) => peers(key).forEach(el => setValue(el, value)));
  };

  const loadDraft = () => {
    try {
      const patch = JSON.parse(localStorage.getItem(storageKey));
      patchData = {...embedded, ...(patch || {})};
      dirty = !!patch && Object.keys(patch).length > 0;
    } catch (error) { console.warn('proto-gen: 无法恢复文案草稿', error); }
  };

  const saveValue = (key, value) => {
    let patch = {};
    try { patch = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
    patch = {...patchData, ...patch};
    patch[key] = value;
    patchData = patch;
    try { localStorage.setItem(storageKey, JSON.stringify(patch)); } catch {}
    dirty = true;
    status('已保存至浏览器');

  };

  const setEditing = enabled => {
    editing = enabled;
    document.body.classList.toggle('proto-editor-active', enabled);
    document.querySelectorAll(editableSelector).forEach(el => {
      if (!el.dataset.protoEditAttr) {
        el.contentEditable = enabled ? 'plaintext-only' : 'false';
        el.spellcheck = false;
      }
    });
    status(dirty ? '已保存至浏览器' : '尚未修改');
  };

  const reset = () => {
    if (!confirm('恢复到打开文件时的文案？')) return;
    original.forEach((value, key) => peers(key).forEach(el => setValue(el, value)));
    localStorage.removeItem(storageKey);
    patchData = {...embedded};
    applyPatch(patchData);
    dirty = false;
    status('已恢复初稿');
  };

  const makeHtml = () => {
    const clone = document.documentElement.cloneNode(true);
    clone.querySelectorAll('[data-proto-editor-ui]').forEach(el => el.remove());
    clone.querySelectorAll(editableSelector).forEach(el => { el.removeAttribute('contenteditable'); el.removeAttribute('spellcheck'); });
    clone.querySelector('body')?.classList.remove('proto-editor-active');
    clone.querySelector('#proto-edit-snapshot')?.remove();
    const snapshot = document.createElement('script');
    snapshot.type = 'application/json'; snapshot.id = 'proto-edit-snapshot';
    snapshot.textContent = JSON.stringify(patchData).replace(/</g, '\\u003c');
    clone.querySelector('head').append(snapshot);
    return '<!doctype html>\n' + clone.outerHTML;
  };
  const downloadHtml = () => {
    const url = URL.createObjectURL(new Blob([makeHtml()], {type:'text/html;charset=utf-8'}));
    const link = document.createElement('a'); link.href = url;
    link.download = `${document.title.replace(/[\\/:*?"<>|]/g, '-') || 'prototype'}.html`;
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    status('已发起导出');
  };
  const saveFile = async () => {
    if (!window.showOpenFilePicker) { status('当前环境不支持写回，请使用导出'); return; }
    try {
      if (!fileHandle) {
        status('请选择要写回的现有 HTML');
        const [selected] = await window.showOpenFilePicker({types:[{description:'HTML',accept:{'text/html':['.html','.htm']}}], excludeAcceptAllOption:true});
        if (location.protocol === 'file:' && selected.name !== decodeURIComponent(location.pathname.split('/').pop())) {
          status('请选择当前打开的 HTML 文件');
          return;
        }
        fileHandle = selected;
      }
      const writable = await fileHandle.createWritable(); await writable.write(makeHtml()); await writable.close();
      dirty = false; status('已保存到文件');
    } catch (error) { if (error.name !== 'AbortError') status('保存失败，请使用导出'); }
  };
  outside.addEventListener('click', event => { if(event.target.dataset.action === 'edit') setEditing(true); if(event.target.dataset.action === 'export') downloadHtml(); });


  toolbar.addEventListener('click', event => {
    const action = event.target.dataset.action;
    if (action === 'save') saveFile();
    if (action === 'done') setEditing(false);
    if (action === 'reset') reset();

  });

  document.addEventListener('input', event => {
    const el = event.target.closest(editableSelector);
    if (!editing || !el || el.dataset.protoEditAttr) return;
    const value = getValue(el);
    peers(el.dataset.protoEdit).forEach(peer => { if (peer !== el) setValue(peer, value); });
    saveValue(el.dataset.protoEdit, value);
  });

  document.addEventListener('click', event => {
    const el = event.target.closest(`${editableSelector}[data-proto-edit-attr]`);
    if (!editing || !el) return;
    event.preventDefault();
    event.stopPropagation();
    const value = prompt(`修改 ${el.dataset.protoEditAttr} 文案`, getValue(el));
    if (value === null) return;
    peers(el.dataset.protoEdit).forEach(peer => setValue(peer, value.trim()));
    saveValue(el.dataset.protoEdit, value.trim());
  }, true);

  const refresh = () => { autoBind(); captureOriginal(); applyPatch(patchData); if(editing) setEditing(true); };
  let queued=false;
  const init = () => {
    const snapshot = document.getElementById('proto-edit-snapshot')?.textContent;
    if (snapshot) {
      try { embedded = JSON.parse(snapshot); } catch {}
      let revision = 0;
      for (const char of snapshot) revision = (Math.imul(31, revision) + char.codePointAt(0)) | 0;
      storageKey += ':' + revision.toString(36);
    }
    patchData = {...embedded};
    autoBind();
    captureOriginal();
    loadDraft();
    applyPatch(patchData);
    document.head.append(style);
    document.body.append(toolbar, outside);
    document.addEventListener('proto:rendered',refresh);
    const observer=new MutationObserver(records=>{
      const added=records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&!n.closest('[data-proto-editor-ui]')&&(n.matches(autoScopeSelector)||n.querySelector(autoScopeSelector)||n.closest(autoScopeSelector))));
      if(added&&!queued){queued=true;queueMicrotask(()=>{queued=false;refresh()})}
    });
    observer.observe(document.body,{childList:true,subtree:true});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
