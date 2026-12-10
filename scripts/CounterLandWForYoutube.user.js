// ==UserScript==
// @name         YouTube Live Chat W/L Counter
// @namespace    http://tampermonkey.net/
// @version      1.4
// @description  Counts W and L in YTB chat with a reset button
// @author       Zenrac
// @match        https://www.youtube.com/live_chat?*
// @grant        none
// @license      MIT
// @icon         https://www.google.com/s2/favicons?sz=64&domain=youtube.com
// ==/UserScript==

(function () {
  'use strict';

  let wCount = 0;
  let lCount = 0;

  // IDs des messages déjà comptés (YouTube recycle les éléments DOM,
  // donc on se base sur l'id du message et non sur un flag posé sur l'élément)
  const seenIds = new Set();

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
  counterDisplay.textContent = 'W: 0 | L: 0';

  const resetBtn = document.createElement('button');
  resetBtn.textContent = 'Reset';
  Object.assign(resetBtn.style, {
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

  const updateDisplay = () => {
    counterDisplay.textContent = `W: ${wCount} | L: ${lCount}`;
  };

  resetBtn.addEventListener('click', () => {
    wCount = 0;
    lCount = 0;
    updateDisplay();
  });

  container.appendChild(counterDisplay);
  container.appendChild(resetBtn);
  document.body.appendChild(container);

  // ---------- Drag & drop ----------
  let isDragging = false;
  let offsetX = 0;
  let offsetY = 0;

  container.addEventListener('mousedown', e => {
    if (e.target === resetBtn) return;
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

  // ---------- Comptage ----------
  const MSG_TAG = 'yt-live-chat-text-message-renderer';

  const countMessage = el => {
    const id = el.id;
    if (!id || seenIds.has(id)) return;

    const textEl = el.querySelector('#message');
    if (!textEl) return;

    const raw = textEl.textContent.trim();
    if (!raw) return; // texte pas encore rendu : on réessaiera à la prochaine mutation

    seenIds.add(id);
    if (seenIds.size > 5000) seenIds.clear(); // évite une croissance infinie

    const words = raw.toLowerCase().split(/\s+/);
    const hasW = words.some(w => /^w+$/.test(w));
    const hasL = words.some(w => /^l+$/.test(w));

    if (hasW) {
      wCount++;
      el.style.setProperty('background-color', 'rgba(0,255,0,0.2)', 'important');
    } else if (hasL) {
      lCount++;
      el.style.setProperty('background-color', 'rgba(255,0,0,0.2)', 'important');
    } else {
      return;
    }
    updateDisplay();
  };

  const mutationHandler = mutations => {
    for (const mutation of mutations) {
      // Le texte du message peut arriver après l'insertion de l'élément
      if (mutation.type === 'characterData') {
        const el = mutation.target.parentElement?.closest(MSG_TAG);
        if (el) countMessage(el);
        continue;
      }

      for (const node of mutation.addedNodes) {
        if (node.nodeType !== 1) {
          // Nœud texte ajouté dans un message déjà présent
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

  const waitForItems = () => {
    const items = document.querySelector('#items');
    if (items) {
      // Messages déjà affichés au chargement du script
      items.querySelectorAll(MSG_TAG).forEach(countMessage);

      new MutationObserver(mutationHandler).observe(items, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    } else {
      setTimeout(waitForItems, 500);
    }
  };

  waitForItems();
})();