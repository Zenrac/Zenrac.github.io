// ==UserScript==
// @name         YouTube Live Chat W/L Counter
// @namespace    http://tampermonkey.net/
// @version      1.6
// @description  Counts W, L and AI/IA/slop in YTB chat with a reset button, can hide gift messages
// @author       Zenrac
// @match        https://www.youtube.com/live_chat?*
// @grant        none
// @license      MIT
// @icon         https://www.google.com/s2/favicons?sz=64&domain=youtube.com
// @updateURL    https://raw.githubusercontent.com/Zenrac/Zenrac.github.io/main/scripts/CounterLandWForYoutube.user.js
// @downloadURL  https://raw.githubusercontent.com/Zenrac/Zenrac.github.io/main/scripts/CounterLandWForYoutube.user.js
// ==/UserScript==

(function () {
  'use strict';

  let wCount = 0;
  let lCount = 0;
  let aiCount = 0;

  const seenIds = new Set();

  const GIFT_KEY = 'wlCounter.hideGifts';
  const hideStyle = document.createElement('style');
  hideStyle.textContent = `
    yt-gift-message-view-model { display: none !important; }
  `;
  document.head.appendChild(hideStyle);

  let hideGifts = true;
  try {
    hideGifts = localStorage.getItem(GIFT_KEY) !== '0';
  } catch (_) {}
  hideStyle.disabled = !hideGifts;

  const container = document.createElement('div');
  Object.assign(container.style, {
    position: 'fixed',
    top: '3px',
    left: '54%',
    transform: 'translateX(-50%)',
    zIndex: '9999',
    backgroundColor: '#000',
    color: '#0f0',
    fontSize: '18px',
    padding: '10px 15px',
    borderRadius: '8px',
    fontFamily: 'monospace',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    userSelect: 'none',
    cursor: 'grab',
    whiteSpace: 'nowrap',
  });

  const counterDisplay = document.createElement('div');

  const makeButton = label => {
    const btn = document.createElement('button');
    btn.textContent = label;
    Object.assign(btn.style, {
      cursor: 'pointer',
      fontSize: '16px',
      padding: '2px 8px',
      borderRadius: '5px',
      border: 'none',
      backgroundColor: '#0f0',
      color: '#000',
      fontWeight: 'bold',
      userSelect: 'none',
    });
    return btn;
  };

  const resetBtn = makeButton('Reset');
  const giftBtn = makeButton('');

  const updateGiftBtn = () => {
    giftBtn.textContent = hideGifts ? '🎁 off' : '🎁 on';
    giftBtn.title = hideGifts
      ? 'Messages cadeaux masqués (cliquer pour afficher)'
      : 'Messages cadeaux affichés (cliquer pour masquer)';
    giftBtn.style.opacity = hideGifts ? '1' : '0.6';
  };
  updateGiftBtn();

  const updateDisplay = () => {
    counterDisplay.textContent = `W: ${wCount} | L: ${lCount} | AI: ${aiCount}`;
  };
  updateDisplay();

  resetBtn.addEventListener('click', () => {
    wCount = 0;
    lCount = 0;
    aiCount = 0;
    updateDisplay();
  });

  giftBtn.addEventListener('click', () => {
    hideGifts = !hideGifts;
    hideStyle.disabled = !hideGifts;
    try {
      localStorage.setItem(GIFT_KEY, hideGifts ? '1' : '0');
    } catch (_) {}
    updateGiftBtn();
  });

  container.appendChild(counterDisplay);
  container.appendChild(resetBtn);
  container.appendChild(giftBtn);
  document.body.appendChild(container);

  let isDragging = false;
  let offsetX = 0;
  let offsetY = 0;

  container.addEventListener('mousedown', e => {
    if (e.target.tagName === 'BUTTON') return;
    isDragging = true;
    const rect = container.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    container.style.cursor = 'grabbing';
    container.style.left = rect.left + 'px';
    container.style.top = rect.top + 'px';
    container.style.transform = 'none';
    e.preventDefault();
  });

  window.addEventListener('mouseup', () => {
    if (isDragging) {
      isDragging = false;
      container.style.cursor = 'grab';
    }
  });

  window.addEventListener('mousemove', e => {
    if (!isDragging) return;
    let newLeft = e.clientX - offsetX;
    let newTop = e.clientY - offsetY;
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const rect = container.getBoundingClientRect();
    if (newLeft < 0) newLeft = 0;
    else if (newLeft + rect.width > winW) newLeft = winW - rect.width;
    if (newTop < 0) newTop = 0;
    else if (newTop + rect.height > winH) newTop = winH - rect.height;
    container.style.left = newLeft + 'px';
    container.style.top = newTop + 'px';
    container.style.right = 'auto';
    container.style.bottom = 'auto';
  });

  const MSG_TAG = 'yt-live-chat-text-message-renderer';

  const AI_WORDS = new Set(['ai', 'ia', 'slop']);

  const countMessage = el => {
    const id = el.id;
    if (!id || seenIds.has(id)) return;

    const textEl = el.querySelector('#message');
    if (!textEl) return;

    const raw = textEl.textContent.trim();
    if (!raw) return;

    seenIds.add(id);
    if (seenIds.size > 5000) seenIds.clear();

    const lower = raw.toLowerCase();
    const words = lower.split(/\s+/);
    const hasW = words.some(w => /^w+$/.test(w));
    const hasL = words.some(w => /^l+$/.test(w));

    const hasAI = lower
      .split(/[^\p{L}\p{N}]+/u)
      .some(w => AI_WORDS.has(w));

    let color = null;

    if (hasW) {
      wCount++;
      color = 'rgba(0,255,0,0.2)';
    } else if (hasL) {
      lCount++;
      color = 'rgba(255,0,0,0.2)';
    }

    if (hasAI) {
      aiCount++;
      if (!color) color = 'rgba(160,80,255,0.25)';
    }

    if (!color) {
      el.style.removeProperty('background-color');
      return;
    }

    el.style.setProperty('background-color', color, 'important');
    updateDisplay();
  };

  const mutationHandler = mutations => {
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') {
        const el = mutation.target.parentElement?.closest(MSG_TAG);
        if (el) countMessage(el);
        continue;
      }

      for (const node of mutation.addedNodes) {
        if (node.nodeType !== 1) {
          const el = node.parentElement?.closest?.(MSG_TAG);
          if (el) countMessage(el);
          continue;
        }
        if (node.tagName.toLowerCase() === MSG_TAG) {
          countMessage(node);
        } else {
          const parentMsg = node.closest?.(MSG_TAG);
          if (parentMsg) countMessage(parentMsg);
          node.querySelectorAll?.(MSG_TAG).forEach(countMessage);
        }
      }
    }
  };

  document.querySelectorAll(MSG_TAG).forEach(countMessage);

  new MutationObserver(mutationHandler).observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });
})();