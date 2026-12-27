/* Load the NetEase Cloud Music player only after the visitor asks for it.
 * The facade is a normal button, so keyboard users can activate it with Enter or Space. */
(function () {
  'use strict';

  function findButton(node) {
    while (node && node.nodeType === 1) {
      if (node.className && (' ' + node.className + ' ').indexOf(' music-player-button ') !== -1) {
        return node;
      }
      node = node.parentNode;
    }
    return null;
  }

  function setLabel(button, text) {
    var label = button.querySelector('.music-player-label');
    if (label) label.textContent = text;
  }

  function loadPlayer(button) {
    var container = button.parentNode;
    while (container && container.id !== 'player1') container = container.parentNode;
    if (!container || container.getAttribute('data-player-state')) return;

    var frame = container.querySelector('iframe.music-player-frame');
    var source = frame && frame.getAttribute('data-src');
    if (!source) return;

    container.setAttribute('data-player-state', 'loading');
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    setLabel(button, '正在加载播放器…');

    var timer = setTimeout(function () {
      if (container.getAttribute('data-player-state') !== 'loading') return;
      container.removeAttribute('data-player-state');
      button.disabled = false;
      button.removeAttribute('aria-busy');
      setLabel(button, '加载超时，点击重试');
    }, 12000);

    frame.addEventListener('load', function () {
      clearTimeout(timer);
      if (container.getAttribute('data-player-state') !== 'loading') return;
      container.setAttribute('data-player-state', 'loaded');
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.hidden = true;
    }, false);

    frame.addEventListener('error', function () {
      clearTimeout(timer);
      if (container.getAttribute('data-player-state') !== 'loading') return;
      container.removeAttribute('data-player-state');
      button.disabled = false;
      button.removeAttribute('aria-busy');
      setLabel(button, '加载失败，点击重试');
    }, false);

    frame.src = source;
  }

  document.addEventListener('click', function (event) {
    var button = findButton(event.target);
    if (!button || button.disabled) return;
    loadPlayer(button);
  }, false);
}());
