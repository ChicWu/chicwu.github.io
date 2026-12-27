/* Lazy NetEase Cloud Music player. Nothing is requested until the visitor clicks.
 * The first click sets the stream URL and calls play() synchronously in that same
 * user gesture, so playback starts right away with the browser's native controls. */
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

  function setBusy(button, busy) {
    button.disabled = busy;
    if (busy) button.setAttribute('aria-busy', 'true');
    else button.removeAttribute('aria-busy');
  }

  function loadPlayer(button) {
    var container = button.parentNode;
    while (container && container.id !== 'player1') container = container.parentNode;
    if (!container || container.getAttribute('data-player-state')) return;

    var audio = container.querySelector('audio.music-player-audio');
    var source = audio && audio.getAttribute('data-src');
    if (!audio || !source) return;

    var settled = false;
    var timer;

    function onPlaying() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      container.setAttribute('data-player-state', 'loaded');
      setBusy(button, false);
      button.hidden = true;
    }

    function onFailure(message) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      audio.removeEventListener('playing', onPlaying, false);
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch (ignored) {}
      container.removeAttribute('data-player-state');
      setBusy(button, false);
      setLabel(button, message);
    }

    container.setAttribute('data-player-state', 'loading');
    setBusy(button, true);
    setLabel(button, '正在加载并准备播放…');
    timer = setTimeout(function () { onFailure('加载超时，点击重试'); }, 15000);

    audio.addEventListener('playing', onPlaying, false);
    audio.addEventListener('error', function () { onFailure('加载失败，点击重试'); }, false);

    try {
      audio.autoplay = true;
      audio.src = source;
      audio.load();
      var playback = audio.play();
      if (playback && typeof playback.then === 'function') {
        playback.then(onPlaying, function (error) {
          onFailure(error && error.name === 'NotAllowedError' ? '播放未开始，点击重试' : '加载失败，点击重试');
        });
      }
    } catch (error) {
      onFailure('播放未开始，点击重试');
    }
  }

  document.addEventListener('click', function (event) {
    var button = findButton(event.target);
    if (!button || button.disabled) return;
    loadPlayer(button);
  }, false);
}());
