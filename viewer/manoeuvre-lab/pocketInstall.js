// Install support is opt-in; the normal feedback library never registers a worker.

export const POCKET_HOSTED_PWA_URL = 'https://chewy1177.github.io/ksm-simulator/';

export function detectPocketInstallPlatform({
  locationHref = '',
  userAgent = '',
  isSecureContext = false,
  hasServiceWorker = false,
  isStandalone = false,
  hasDeferredPrompt = false,
} = {}) {
  if (isStandalone) return 'installed';
  if (hasDeferredPrompt) return 'native-prompt';
  const href = String(locationHref || '');
  const isLocalFile = /^(?:file|content|blob|data):/i.test(href);
  if (isLocalFile) return 'local-file';
  const ua = String(userAgent || '');
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isIosNonSafari = isIos && /CriOS|FxiOS|EdgiOS|OPiOS|OPT\//i.test(ua);
  const isAndroid = /Android/i.test(ua);
  if (isIosNonSafari) return 'ios-other-browser';
  if (isIos) return 'ios-safari';
  if (!isSecureContext) return 'insecure-http';
  if (isAndroid) return hasServiceWorker ? 'android-chrome' : 'insecure-http';
  return 'desktop';
}

function buildInstallGuide(platform, doc, win, { swReady = false } = {}) {
  const sheet = doc.createElement('div');
  sheet.className = 'pk-install-guide-inner';
  const title = doc.createElement('p');
  title.className = 'pk-install-guide-title';
  const list = doc.createElement('ol');
  list.className = 'pk-install-guide-steps';
  const addStep = (text) => {
    const li = doc.createElement('li');
    li.textContent = text;
    list.append(li);
  };

  if (platform === 'ios-other-browser') {
    title.textContent = 'Open in Safari to add to Home Screen';
    addStep('iPhone and iPad only install Home Screen apps from Safari.');
    addStep(
      'Tap Copy Link below, open Safari, paste the link, then tap Share → Add to Home Screen.',
    );
    const copyBtn = doc.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'pk-install-copy-btn';
    copyBtn.textContent = 'Copy Link for Safari';
    copyBtn.onclick = () => {
      const shareUrl = win.location?.href || '';
      const done = () => {
        copyBtn.textContent = 'Copied! Paste into Safari';
      };
      if (win.navigator?.clipboard?.writeText) {
        win.navigator.clipboard
          .writeText(shareUrl)
          .then(done)
          .catch(() => {
            win.prompt?.('Copy this link and open it in Safari:', shareUrl);
          });
      } else {
        win.prompt?.('Copy this link and open it in Safari:', shareUrl);
      }
    };
    sheet.append(title, list, copyBtn);
    return sheet;
  }

  if (platform === 'ios-safari') {
    title.textContent = 'Add Pocket Knife to iPhone / iPad';
    addStep('Tap the Share button (square with up arrow) at the bottom of Safari.');
    addStep('Scroll down and tap "Add to Home Screen", then tap "Add".');
    addStep('Open the Home Screen icon once on Wi-Fi to keep it ready offline.');
    sheet.append(title, list);
    return sheet;
  }

  if (platform === 'android-chrome') {
    title.textContent = 'Add Pocket Knife to Android Home Screen';
    addStep('Tap Chrome’s ⋮ menu in the top-right corner.');
    addStep('Tap "Add to Home screen", then tap "Install" (or "Add").');
    addStep(
      swReady
        ? 'Offline 3D assets are cached on your phone so the icon runs with zero signal.'
        : 'Open the icon once on Wi-Fi on the exported app so the offline 3D cache finishes saving.',
    );
    sheet.append(title, list);
    return sheet;
  }

  if (platform === 'local-file') {
    title.textContent = 'Saved Standalone HTML · Home Screen Options';
    addStep('This HTML file already runs 100% offline right where it is saved.');
    addStep(
      'Chrome disables web "Install app" on local downloaded files. On Samsung Galaxy, open My Files → Downloads → long-press KSM-Simulator.html → ⋮ More → Add to Home screen.',
    );
    addStep(
      'For a full-screen standalone Home Screen app icon, open the hosted KSM Simulator web link once in Chrome or Safari and tap Install on Home Screen.',
    );
    const liveLink = doc.createElement('a');
    liveLink.className = 'pk-install-copy-btn';
    liveLink.href = POCKET_HOSTED_PWA_URL;
    liveLink.target = '_blank';
    liveLink.rel = 'noopener noreferrer';
    liveLink.textContent = 'Open Live Web App to Install';
    sheet.append(title, list, liveLink);
    return sheet;
  }

  if (platform === 'insecure-http') {
    title.textContent = 'Install Requires HTTPS or Localhost';
    addStep('Browsers block Home Screen PWA installation over plain network HTTP addresses.');
    addStep('Open Pocket Knife over HTTPS or localhost to install the offline Home Screen app.');
    sheet.append(title, list);
    return sheet;
  }

  title.textContent = 'Install Pocket Knife on Desktop';
  addStep('Click the Install app icon on the right side of the browser address bar.');
  addStep('Or open the browser menu → Cast, save, and share → Install page as app.');
  sheet.append(title, list);
  return sheet;
}

export async function registerPocketPwa({
  window: win = globalThis.window,
  document: doc = globalThis.document,
  host,
} = {}) {
  if (!win || !doc) return { mode: 'unavailable' };
  let url;
  try {
    url = new URL(win.location.href, 'http://127.0.0.1/');
  } catch {
    url = new URL('http://127.0.0.1/');
  }
  const forcedPocket = Boolean(
    win.__FORCE_POCKET_APP__ || doc.documentElement?.classList?.contains?.('pocket-app'),
  );
  if (url.searchParams.get('app') !== 'pocket' && !forcedPocket) return { mode: 'library' };
  const safeAssetUrl = (fn, fallback) => {
    try {
      return fn();
    } catch {
      return fallback;
    }
  };
  const link = (rel, href, extra = {}) => {
    let node = doc.querySelector(`link[rel="${rel}"]`);
    if (!node) {
      node = doc.createElement('link');
      node.rel = rel;
      doc.head.append(node);
    }
    Object.assign(node, { href, ...extra });
  };
  link(
    'manifest',
    safeAssetUrl(
      () => new URL('./pocket.webmanifest', import.meta.url).href,
      './pocket.webmanifest',
    ),
  );
  link(
    'apple-touch-icon',
    safeAssetUrl(
      () => new URL('./pocket-icons/icon-180.png', import.meta.url).href,
      './pocket-icons/icon-180.png',
    ),
  );
  for (const [name, content] of [
    ['theme-color', '#eef1eb'],
    ['apple-mobile-web-app-capable', 'yes'],
    ['apple-mobile-web-app-title', 'KSM Simulator'],
  ]) {
    let node = doc.querySelector(`meta[name="${name}"]`);
    if (!node) {
      node = doc.createElement('meta');
      node.name = name;
      doc.head.append(node);
    }
    node.content = content;
  }

  let card = doc.getElementById('pk-install-card');
  let btn = doc.getElementById('pk-install-btn');
  let status = doc.getElementById('pocket-install-status');
  let sheet = doc.getElementById('pk-install-sheet');

  if (!card) {
    const target =
      host ??
      doc.querySelector('#pocket-ksm-3dial') ??
      doc.querySelector('#pocket-app-panel') ??
      doc.querySelector('#animation-main aside');
    card = doc.createElement('div');
    card.id = 'pk-install-card';
    card.className = 'pk-install-card';
    btn = doc.createElement('button');
    btn.id = 'pk-install-btn';
    btn.type = 'button';
    btn.className = 'pk-install-btn';
    btn.textContent = '📲 Install on Home Screen';
    status = doc.createElement('p');
    status.id = 'pocket-install-status';
    status.className = 'pk-install-status';
    status.setAttribute('role', 'status');
    sheet = doc.createElement('div');
    sheet.id = 'pk-install-sheet';
    sheet.className = 'pk-install-sheet';
    sheet.hidden = true;
    card.append(btn, status, sheet);
    const footer = target?.querySelector?.('#pk-version-footer');
    if (footer) footer.before(card);
    else target?.append(card);
  }
  card.hidden = false;

  let swReady = Boolean(win.navigator?.serviceWorker?.controller);
  const set = (text) => {
    const liveStatus = doc.getElementById('pocket-install-status') ?? status;
    if (liveStatus) liveStatus.textContent = text;
  };
  const isStandaloneMode = () =>
    Boolean(
      win.__POCKET_INSTALLED__ ||
      win.navigator?.standalone === true ||
      win.matchMedia?.('(display-mode: standalone)')?.matches,
    );

  const currentPlatform = () =>
    detectPocketInstallPlatform({
      locationHref: win.location?.href || '',
      userAgent: win.navigator?.userAgent || '',
      isSecureContext: Boolean(win.isSecureContext),
      hasServiceWorker: Boolean(win.navigator && 'serviceWorker' in win.navigator),
      isStandalone: isStandaloneMode(),
      hasDeferredPrompt: Boolean(win.__POCKET_DEFERRED_PROMPT__),
    });

  const installedStatusText = () =>
    swReady
      ? 'Installed on Home Screen. Offline 3D playback is ready.'
      : 'Installed on Home Screen. Open once on Wi-Fi on the exported app for offline use.';

  const renderSheet = (platform) => {
    const liveSheet = doc.getElementById('pk-install-sheet') ?? sheet;
    const liveBtn = doc.getElementById('pk-install-btn') ?? btn;
    if (!liveSheet) return;
    liveSheet.replaceChildren();
    liveSheet.append(buildInstallGuide(platform, doc, win, { swReady }));
    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pk-install-sheet-close';
    closeBtn.textContent = 'Got it';
    closeBtn.onclick = () => {
      liveSheet.hidden = true;
      liveBtn?.setAttribute('aria-expanded', 'false');
      liveBtn?.focus?.();
    };
    liveSheet.append(closeBtn);
  };

  const syncInstallButton = () => {
    const liveBtn = doc.getElementById('pk-install-btn') ?? btn;
    const liveSheet = doc.getElementById('pk-install-sheet') ?? sheet;
    if (!liveBtn) return;
    const platform = currentPlatform();
    if (platform === 'installed') {
      liveBtn.textContent = swReady
        ? '✓ Installed on Home Screen · Offline Ready'
        : '✓ Installed on Home Screen';
      liveBtn.dataset.installState = 'installed';
      liveBtn.disabled = true;
      liveBtn.removeAttribute('aria-expanded');
      if (liveSheet) liveSheet.hidden = true;
      return;
    }
    liveBtn.disabled = false;
    liveBtn.textContent = '📲 Install on Home Screen';
    liveBtn.dataset.installState = platform === 'native-prompt' ? 'prompt' : 'guide';
    if (platform === 'native-prompt') {
      liveBtn.removeAttribute('aria-expanded');
      if (liveSheet) liveSheet.hidden = true;
    } else if (liveSheet) {
      liveBtn.setAttribute('aria-expanded', String(!liveSheet.hidden));
    }
  };

  if (btn && !btn.dataset.pkInstallBound) {
    btn.dataset.pkInstallBound = '1';
    btn.addEventListener('click', async () => {
      if (isStandaloneMode()) {
        syncInstallButton();
        return;
      }
      const promptEvent = win.__POCKET_DEFERRED_PROMPT__;
      if (promptEvent && typeof promptEvent.prompt === 'function') {
        try {
          btn.disabled = true;
          await promptEvent.prompt();
          const choice = await promptEvent.userChoice;
          win.__POCKET_DEFERRED_PROMPT__ = null;
          if (choice?.outcome === 'accepted') {
            win.__POCKET_INSTALLED__ = true;
            set(installedStatusText());
          } else {
            set('Install dismissed. Tap Install on Home Screen anytime.');
          }
        } catch {
          win.__POCKET_DEFERRED_PROMPT__ = null;
          const fallbackPlatform = currentPlatform();
          renderSheet(fallbackPlatform);
          if (sheet) sheet.hidden = false;
        }
        syncInstallButton();
        return;
      }
      const platform = currentPlatform();
      if (sheet) {
        if (sheet.hidden) {
          renderSheet(platform);
          sheet.hidden = false;
        } else {
          sheet.hidden = true;
        }
        btn.setAttribute('aria-expanded', String(!sheet.hidden));
      }
    });
  }

  if (!win.__POCKET_INSTALL_EVENTS_BOUND__) {
    win.__POCKET_INSTALL_EVENTS_BOUND__ = true;
    win.addEventListener?.('beforeinstallprompt', (event) => {
      event.preventDefault?.();
      win.__POCKET_DEFERRED_PROMPT__ = event;
      syncInstallButton();
      set('Ready to install. Tap Install on Home Screen above.');
    });
    win.addEventListener?.('pocket-install-ready', () => {
      syncInstallButton();
      set('Ready to install. Tap Install on Home Screen above.');
    });
    win.addEventListener?.('appinstalled', () => {
      win.__POCKET_DEFERRED_PROMPT__ = null;
      win.__POCKET_INSTALLED__ = true;
      syncInstallButton();
      set(installedStatusText());
    });
    win.addEventListener?.('pocket-app-installed', () => {
      syncInstallButton();
      set(installedStatusText());
    });
  }

  syncInstallButton();

  const initialPlatform = currentPlatform();
  if (initialPlatform === 'installed') {
    set(installedStatusText());
  } else if (initialPlatform === 'local-file') {
    set('Saved offline HTML. Tap above for Home Screen shortcut steps.');
  } else if (initialPlatform === 'insecure-http') {
    set('Install requires HTTPS or localhost. Local preview keeps all movement controls active.');
  } else {
    set('Tap Install on Home Screen above to add to your phone or desktop.');
  }

  if (!win.isSecureContext || !('serviceWorker' in win.navigator)) {
    return { mode: 'online' };
  }
  try {
    // Only the explicit static export has this generated closure. The live Lab
    // stays online and never installs a worker over the development library.
    const response = await win.fetch(new URL('./pocket-assets.json', import.meta.url), {
      cache: 'no-store',
    });
    if (!response.ok) {
      set('Online preview ready. Tap Install on Home Screen for steps.');
      return { mode: 'development' };
    }
    const registration = await win.navigator.serviceWorker.register(
      new URL('./pocket-sw.js', import.meta.url),
      { scope: new URL('./', import.meta.url).pathname, updateViaCache: 'none' },
    );
    const ready = () => {
      swReady = Boolean(registration.active || win.navigator?.serviceWorker?.controller);
      syncInstallButton();
      set(
        registration.waiting
          ? 'Update ready. Close all Pocket Knife tabs and reopen when you finish tuning.'
          : isStandaloneMode()
            ? installedStatusText()
            : 'Offline cache ready. Tap Install on Home Screen above.',
      );
    };
    if (registration.active) ready();
    else if (registration.installing) {
      registration.installing.addEventListener('statechange', () => {
        if (registration.installing?.state === 'activated' || registration.active) ready();
      });
      set('Preparing Pocket Knife for offline use…');
    }
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      installing?.addEventListener('statechange', () => {
        if (installing.state === 'installed' && registration.active)
          set('Update ready. Close all Pocket Knife tabs and reopen when you finish tuning.');
      });
    });
    return { mode: 'export', registration };
  } catch {
    set('Online playback is ready. Tap Install on Home Screen for steps.');
    return { mode: 'online' };
  }
}
