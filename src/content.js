// Injected into AI platform frames only (registered dynamically by the
// background worker). It accepts prompts from the hub page and fills each
// site's composer on a best-effort basis.

(() => {
  if (window.__llmhubBridgeInstalled) return;
  window.__llmhubBridgeInstalled = true;

  const HUB_SOURCE = 'llmchathub';
  const FRAME_SOURCE = 'llmchathub-frame';

  // Site-specific composer selectors. The generic fallback handles the rest.
  const COMPOSER_SELECTORS = {
    'chatgpt.com': ['#prompt-textarea', 'div[contenteditable="true"]'],
    'chat.openai.com': ['#prompt-textarea', 'div[contenteditable="true"]'],
    'claude.ai': ['div[contenteditable="true"]', 'textarea'],
    'gemini.google.com': ['rich-textarea .ql-editor', 'div[contenteditable="true"]'],
    'copilot.microsoft.com': ['textarea', 'div[contenteditable="true"]'],
    'github.com': ['textarea', 'div[contenteditable="true"]'],
    'chat.deepseek.com': ['textarea', 'div[contenteditable="true"]'],
    'chatglm.cn': ['textarea', 'div[contenteditable="true"]'],
    'chat.z.ai': ['textarea', 'div[contenteditable="true"]'],
    'www.kimi.com': ['div[contenteditable="true"]', 'textarea'],
    'www.kimi.ai': ['div[contenteditable="true"]', 'textarea'],
    'www.doubao.com': ['textarea', 'div[contenteditable="true"]'],
    'yuanbao.tencent.com': ['div[contenteditable="true"]', 'textarea'],
    'www.qianwen.com': ['textarea', 'div[contenteditable="true"]'],
    'qwen.ai': ['textarea', 'div[contenteditable="true"]'],
    'chat.mistral.ai': ['textarea', 'div[contenteditable="true"]'],
    'www.perplexity.ai': ['div[contenteditable="true"]', 'textarea'],
    'grok.com': ['textarea', 'div[contenteditable="true"]'],
    'poe.com': ['textarea', 'div[contenteditable="true"]'],
    'felo.ai': ['textarea', 'div[contenteditable="true"]'],
    'liner.com': ['textarea', 'div[contenteditable="true"]'],
  };

  const SEND_LABEL = /send|submit|发送|提交|質問|보내기/i;

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return false;
    const style = getComputedStyle(element);
    return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
  }

  function area(element) {
    const rect = element.getBoundingClientRect();
    return rect.width * rect.height;
  }

  function findComposer() {
    const host = location.hostname.replace(/^www\./, '');
    for (const [domain, selectors] of Object.entries(COMPOSER_SELECTORS)) {
      const normalized = domain.replace(/^www\./, '');
      if (host !== normalized && !host.endsWith(`.${normalized}`)) continue;
      for (const selector of selectors) {
        const match = [...document.querySelectorAll(selector)].find(isVisible);
        if (match) return match;
      }
    }

    const candidates = [
      ...document.querySelectorAll('textarea, input[type="text"], [contenteditable="true"], [role="textbox"]'),
    ].filter(isVisible);
    candidates.sort((a, b) => area(b) - area(a));
    return candidates[0] || null;
  }

  function setNativeValue(element, text) {
    const prototype =
      element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
    if (setter) setter.call(element, text);
    else element.value = text;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function fillContentEditable(element, text) {
    element.focus();
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(element);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    let inserted = false;
    try {
      inserted = document.execCommand('insertText', false, text);
    } catch {
      inserted = false;
    }
    if (!inserted) {
      element.textContent = text;
    }
    element.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }),
    );
  }

  function fillComposer(element, text) {
    element.focus();
    if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
      setNativeValue(element, text);
    } else {
      fillContentEditable(element, text);
    }
  }

  function findSendButton(composer) {
    const root = composer.closest('form') || document;
    const buttons = [
      ...root.querySelectorAll('button, [role="button"], input[type="submit"]'),
    ].filter(isVisible);
    return (
      buttons.find((button) => {
        const label = [
          button.getAttribute('aria-label'),
          button.getAttribute('title'),
          button.textContent,
          button.getAttribute('data-testid'),
        ]
          .filter(Boolean)
          .join(' ');
        return SEND_LABEL.test(label) && !button.disabled;
      }) || null
    );
  }

  function pressEnter(element) {
    for (const type of ['keydown', 'keypress', 'keyup']) {
      element.dispatchEvent(
        new KeyboardEvent(type, {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true,
        }),
      );
    }
  }

  function submitComposer(composer) {
    const button = findSendButton(composer);
    if (button) {
      button.click();
      return 'clicked-send';
    }
    pressEnter(composer);
    return 'pressed-enter';
  }

  function reply(ok, detail, action) {
    try {
      window.parent.postMessage(
        {
          source: FRAME_SOURCE,
          type: 'LLMHUB_RESULT',
          action,
          ok,
          detail,
          url: location.href,
        },
        '*',
      );
    } catch {
      // Parent is gone.
    }
  }

  const expectedParentOrigin = `chrome-extension://${chrome.runtime.id}`;

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return;
    if (event.origin !== expectedParentOrigin) return;
    const data = event.data;
    if (!data || data.source !== HUB_SOURCE) return;
    if (data.type !== 'LLMHUB_FILL' && data.type !== 'LLMHUB_SEND' && data.type !== 'LLMHUB_PING') {
      return;
    }

    const text = typeof data.text === 'string' ? data.text : '';

    try {
      const composer = findComposer();
      if (!composer) {
        reply(false, 'No chat input found. Sign in or open a conversation, then try again.', data.type);
        return;
      }
      if (data.type === 'LLMHUB_PING') {
        reply(true, 'ready', data.type);
        return;
      }
      fillComposer(composer, text);
      let detail = 'Prompt filled.';
      if (data.type === 'LLMHUB_SEND') {
        const how = submitComposer(composer);
        detail =
          how === 'clicked-send'
            ? 'Prompt filled and the send button was clicked.'
            : 'Prompt filled and Enter was pressed.';
      }
      reply(true, detail, data.type);
    } catch (error) {
      reply(false, error instanceof Error ? error.message : String(error), data.type);
    }
  });
})();
