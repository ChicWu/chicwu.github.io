/* Persistent in-site navigation for the 117blog theme.
 *
 * Only #content is replaced when a visitor follows a normal internal link.
 * The header, sidebar, and the native <audio> element stay in the same document,
 * so playback continues without reloading or restarting. History entries, titles,
 * page classes, TOC, share widget, code highlighting wrappers and motion are
 * restored on each visit. Unsupported browsers, downloads, modified clicks,
 * external links, and assets simply keep native browser navigation. */
(function () {
  'use strict';

  if (!window.history || typeof history.pushState !== 'function' || !window.fetch ||
      !window.DOMParser || !window.Promise || !window.URL || !window.Element) return;

  function onReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }

  onReady(function () {
    var root = document.querySelector('.container');
    var content = document.getElementById('content');
    var sidebar = document.getElementById('sidebar');
    if (!root || !content || !sidebar || !sidebar.querySelector('.site-overview-wrap')) return;

    var $ = window.jQuery;
    var docEl = document.documentElement;
    var cache = {};
    var cacheKeys = [];
    var MAX_CACHE = 16;
    var serial = 0;
    var controller = null;
    var currentBase = location.href.split('#')[0];
    var assetPattern = /\.(?:css|js|json|xml|txt|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|otf|pdf|zip|gz|mp3|mp4|webm)$/i;

    var progress = document.createElement('div');
    progress.id = 'pjax-progress';
    progress.setAttribute('aria-hidden', 'true');
    document.body.appendChild(progress);

    try { history.scrollRestoration = 'manual'; } catch (ignored) {}
    try {
      var initial = copyState(history.state);
      initial.__persistentNav = true;
      initial.scrollY = window.pageYOffset || 0;
      history.replaceState(initial, '', location.href);
    } catch (ignored) {}

    function copyState(state) {
      var out = {};
      if (state && typeof state === 'object') {
        for (var key in state) if (Object.prototype.hasOwnProperty.call(state, key)) out[key] = state[key];
      }
      return out;
    }

    function saveScroll() {
      try {
        var state = copyState(history.state);
        state.__persistentNav = true;
        state.scrollY = window.pageYOffset || 0;
        history.replaceState(state, '', location.href);
      } catch (ignored) {}
    }

    function remember(key, item) {
      if (!cache[key]) cacheKeys.push(key);
      cache[key] = item;
      while (cacheKeys.length > MAX_CACHE) delete cache[cacheKeys.shift()];
    }

    function requestPage(url) {
      var key = url.href.split('#')[0];
      if (cache[key]) return Promise.resolve(cache[key]);
      var options = { credentials: 'same-origin', headers: { 'X-Persistent-Nav': '1' } };
      if (typeof window.AbortController === 'function') {
        if (controller) controller.abort();
        controller = new AbortController();
        options.signal = controller.signal;
      }
      return fetch(key, options).then(function (response) {
        if (!response.ok) throw new Error('Navigation request failed: ' + response.status);
        var finalUrl = response.url || key;
        if (new URL(finalUrl, location.href).origin !== location.origin) throw new Error('Cross-origin redirect');
        return response.text().then(function (html) {
          var item = { html: html, finalUrl: finalUrl };
          remember(key, item);
          return item;
        });
      });
    }

    function initTheme() {
      if (!$) return;
      try {
        $('.menu-item-active').removeClass('menu-item-active');
        if (window.NexT && NexT.utils) {
          NexT.utils.addActiveClassToMenuItem();
          if ($.fn.lazyload) NexT.utils.lazyLoadPostsImages();
          if (window.CONFIG && CONFIG.fancybox && $.fn.fancybox) NexT.utils.wrapImageWithFancyBox();
          NexT.utils.embeddedVideoTransformer();
        }
      } catch (error) {
        if (window.console) console.error('Persistent navigation: theme setup failed', error);
      }

      // theme CSS keeps posts, headers, and archive headings transparent until motion runs
      try {
        if (window.NexT && NexT.motion && NexT.motion.middleWares &&
            window.CONFIG && CONFIG.motion && CONFIG.motion.enable && $.fn.velocity) {
          NexT.motion.middleWares.postList({ next: function () {} });
        } else {
          var nodes = content.querySelectorAll('.post-block, .post-header, .post-body, .pagination, .collection-title, .archive-year, .comments');
          for (var i = 0; i < nodes.length; i++) {
            nodes[i].style.opacity = '1';
            nodes[i].style.transform = 'none';
          }
        }
      } catch (error) {
        if (window.console) console.error('Persistent navigation: motion failed', error);
      }
    }

    function syncSidebar(doc) {
      if (!$) return;
      var inner = sidebar.querySelector('.sidebar-inner');
      var overview = inner.querySelector('.site-overview-wrap');
      if (!overview) return;

      var oldToc = inner.querySelector('.post-toc-wrap');
      var oldNav = inner.querySelector('.sidebar-nav');
      var keepToc = !!(oldToc && oldToc.classList.contains('sidebar-panel-active'));
      if (oldNav) oldNav.parentNode.removeChild(oldNav);
      if (oldToc) oldToc.parentNode.removeChild(oldToc);

      var nextToc = doc.querySelector('#sidebar .post-toc-wrap');
      var nextNav = doc.querySelector('#sidebar .sidebar-nav');
      var isOpen = sidebar.classList.contains('sidebar-active');

      if (!nextToc) {
        overview.classList.add('sidebar-panel-active');
        overview.style.display = 'block';
        if (isOpen) overview.style.opacity = '1';
        return;
      }

      var toc = document.importNode(nextToc, true);
      var nav = nextNav ? document.importNode(nextNav, true) : null;
      if (nav) inner.insertBefore(nav, overview);
      inner.appendChild(toc);

      if (keepToc) {
        overview.classList.remove('sidebar-panel-active');
        overview.style.display = 'none';
        toc.classList.add('sidebar-panel-active');
        toc.style.display = 'block';
        if (isOpen) {
          toc.style.opacity = '1';
          if (nav) nav.style.opacity = '1';
        }
      } else {
        if (nav) {
          var tocTab = nav.querySelector('.sidebar-nav-toc');
          var overviewTab = nav.querySelector('.sidebar-nav-overview');
          if (tocTab) tocTab.classList.remove('sidebar-nav-active');
          if (overviewTab) overviewTab.classList.add('sidebar-nav-active');
          if (isOpen) nav.style.opacity = '1';
        }
        toc.classList.remove('sidebar-panel-active', 'motion-element');
        toc.style.display = 'none';
        overview.classList.add('sidebar-panel-active');
        overview.style.display = 'block';
        if (isOpen) overview.style.opacity = '1';
      }

      bindSidebarTabs();
      initTocTracking();
    }

    function switchPanel(item) {
      if (!$(item).length || $(item).hasClass('sidebar-nav-active')) return;
      if (!sidebar.classList.contains('sidebar-active')) return;
      var toc = sidebar.querySelector('.post-toc-wrap');
      var overview = sidebar.querySelector('.site-overview-wrap');
      if (!toc || !overview) return;
      var target = $(item).data('target');
      $(item).siblings().removeClass('sidebar-nav-active');
      $(item).addClass('sidebar-nav-active');
      if (target === 'post-toc-wrap') {
        $(overview).stop(true, true).removeClass('sidebar-panel-active').css({ display: 'none' });
        $(toc).stop(true, true).addClass('sidebar-panel-active').css({ display: 'block', opacity: 1 });
      } else {
        $(toc).stop(true, true).removeClass('sidebar-panel-active').css({ display: 'none' });
        $(overview).stop(true, true).addClass('sidebar-panel-active').css({ display: 'block', opacity: 1 });
      }
      var spy = $('body').data('bs.scrollspy');
      if (spy) window.setTimeout(function () { spy.refresh(); spy.process(); }, 0);
    }

    function bindSidebarTabs() {
      if (!$) return;
      $('#sidebar .sidebar-nav').off('click.persistentNav').on('click.persistentNav', 'li', function () {
        switchPanel(this);
      });
      $('#sidebar .post-toc a').off('click.persistentNav').on('click.persistentNav', function (event) {
        var href = this.getAttribute('href');
        if (!href || href.charAt(0) !== '#') return;
        var target = document.getElementById(href.slice(1));
        if (!target) return;
        event.preventDefault();
        var top = target.getBoundingClientRect().top + window.pageYOffset;
        try { window.scrollTo({ top: top, behavior: 'smooth' }); }
        catch (ignored) { window.scrollTo(0, top); }
      });
    }

    function initTocTracking() {
      if (!$) return;
      var $toc = $('#sidebar .post-toc');
      var spy = $('body').data('bs.scrollspy');
      if (!$toc.length) {
        if (spy) {
          spy.clear();
          spy.activeTarget = null;
          spy.targets = [];
          spy.offsets = [];
        }
        return;
      }
      function clearCurrent() {
        $toc.find('.active-current').removeClass('active-current');
      }
      $toc.off('.persistentNav')
        .on('activate.bs.scrollspy.persistentNav', function () {
          var current = $toc.find('.active').last();
          clearCurrent();
          if (!current.length) return;
          current.addClass('active-current');
          $toc.scrollTop(current.offset().top - $toc.offset().top + $toc.scrollTop() - ($toc.height() / 2));
        })
        .on('clear.bs.scrollspy.persistentNav', clearCurrent);
      if (!spy) {
        $('body').scrollspy({ target: '.post-toc' });
        spy = $('body').data('bs.scrollspy');
      }
      if (spy) {
        spy.refresh();
        spy.process();
      }
    }

    function runPageScripts(container) {
      var scripts = Array.prototype.slice.call(container.querySelectorAll('script'));
      for (var i = 0; i < scripts.length; i++) {
        var old = scripts[i];
        if (old.src || (old.type && !/^(?:text|application)\/(?:javascript|ecmascript)$/i.test(old.type))) continue;
        var script = document.createElement('script');
        for (var j = 0; j < old.attributes.length; j++) {
          script.setAttribute(old.attributes[j].name, old.attributes[j].value);
        }
        script.text = old.textContent;
        old.parentNode.replaceChild(script, old);
      }
    }

    function render(doc, url, mode, savedY) {
      var nextRoot = doc.querySelector('.container');
      var nextContent = doc.getElementById('content');
      var nextInner = doc.querySelector('#sidebar .sidebar-inner');
      if (!nextRoot || !nextContent || !nextInner) throw new Error('Unexpected page structure');

      root.className = nextRoot.className;
      content.className = nextContent.className;
      content.innerHTML = nextContent.innerHTML;
      document.title = doc.title;
      syncSidebar(doc);
      runPageScripts(content);
      initTheme();

      if (url.hash) {
        var id = url.hash.slice(1);
        try { id = decodeURIComponent(id); } catch (ignored) {}
        var target = id && document.getElementById(id);
        if (target) target.scrollIntoView();
        else window.scrollTo(0, 0);
      } else {
        window.scrollTo(0, mode === 'pop' ? (savedY || 0) : 0);
      }
      currentBase = url.href.split('#')[0];
    }

    function load(url, options) {
      var id = ++serial;
      var mode = options && options.mode || 'push';
      docEl.classList.add('pjax-loading');
      requestPage(url).then(function (page) {
        if (id !== serial) return;
        var finalUrl = new URL(page.finalUrl, location.href);
        if (finalUrl.origin !== location.origin) throw new Error('Unexpected redirect origin');
        var doc = new DOMParser().parseFromString(page.html, 'text/html');
        if (!doc.querySelector('.container') || !doc.getElementById('content') ||
            !doc.querySelector('#sidebar .site-overview-wrap')) throw new Error('Not a navigable page');
        if (mode === 'push') {
          saveScroll();
          history.pushState({ __persistentNav: true, scrollY: 0 }, '', finalUrl.href);
        } else if (mode === 'replace') {
          history.replaceState({ __persistentNav: true, scrollY: options.scrollY || 0 }, '', finalUrl.href);
        }
        docEl.classList.remove('pjax-loading');
        render(doc, finalUrl, mode, options && options.scrollY);
      }).catch(function (error) {
        if (error && error.name === 'AbortError') return;
        if (id !== serial) return;
        docEl.classList.remove('pjax-loading');
        window.location.href = url.href;
      });
    }

    document.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var anchor = event.target;
      while (anchor && anchor.nodeType === 1 && anchor.tagName !== 'A') anchor = anchor.parentNode;
      if (!anchor || anchor.nodeType !== 1) return;
      if (anchor.hasAttribute('download')) return;
      var target = anchor.getAttribute('target');
      if (target && target !== '_self') return;
      var rawHref = anchor.getAttribute('href');
      if (!rawHref || rawHref.charAt(0) === '#') return;
      var url;
      try { url = new URL(anchor.href, location.href); } catch (ignored) { return; }
      if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      if (assetPattern.test(url.pathname)) return;
      event.preventDefault();
      load(url, { mode: 'push' });
    }, false);

    window.addEventListener('popstate', function (event) {
      if (location.href.split('#')[0] === currentBase) return;
      load(new URL(location.href), { mode: 'pop', scrollY: event.state && event.state.scrollY || 0 });
    }, false);

    // On pages without the inline share initializer, create one reusable instance.
    // It queries by selector on demand, so the same listener also serves later posts.
    window.setTimeout(function () {
      if (typeof window.pbOptions === 'undefined' && typeof window.needShareButton === 'function') {
        window.pbOptions = {
          iconStyle: 'box', boxForm: 'horizontal', position: 'bottomCenter',
          networks: 'Weibo,Wechat,Douban,QQZone,Twitter,Facebook'
        };
        try { new window.needShareButton('#needsharebutton-postbottom', window.pbOptions); } catch (ignored) {}
      }
    }, 0);
  });
}());
