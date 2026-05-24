// ─────────────────────────────────────────────────────────────
//  Price Drop Alerter — background.js (service worker)
//  ✅ Price checking every 6 hours
//  ✅ Push notifications with affiliate links
//  ✅ Amazon + Flipkart support
// ─────────────────────────────────────────────────────────────

const AFFILIATE = {
  amazon:   'pricetrackr03-21',
  flipkart: 'your_flipkart_id'
};

// ─── Install ──────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    trackedProducts: [],
    totalDrops: 0,
    totalSaved: 0
  });
  setupAlarm();
  console.log('[PriceTracker] Extension installed ✅');
});

chrome.runtime.onStartup.addListener(setupAlarm);

function setupAlarm() {
  chrome.alarms.get('priceCheck', (alarm) => {
    if (!alarm) {
      chrome.alarms.create('priceCheck', { periodInMinutes: 360 });
    }
  });
}

// ─── Alarm handler ────────────────────────────────────────────
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'priceCheck') checkAllPrices();
});

// ─── Check all tracked products ───────────────────────────────
async function checkAllPrices() {
  const { trackedProducts = [] } = await chrome.storage.local.get('trackedProducts');
  if (!trackedProducts.length) return;

  console.log(`[PriceTracker] Checking ${trackedProducts.length} product(s)...`);

  for (const product of trackedProducts) {
    try {
      await checkSingleProduct(product);
      await sleep(3000); // Polite delay between requests
    } catch (err) {
      console.warn('[PriceTracker] Failed to check:', product.title, err.message);
    }
  }
}

// ─── Fetch and parse current price ───────────────────────────
async function checkSingleProduct(product) {
  const res = await fetch(product.url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const html = await res.text();
  const doc  = new DOMParser().parseFromString(html, 'text/html');

  let currentPrice = null;

  if (product.site === 'amazon') {
    const selectors = [
      '.a-price .a-offscreen',
      '.a-price-whole',
      '#priceblock_ourprice',
      '#priceblock_dealprice',
      '.apexPriceToPay .a-offscreen'
    ];
    for (const sel of selectors) {
      const el = doc.querySelector(sel);
      if (el) {
        const raw = el.textContent.replace(/[^0-9]/g, '');
        if (raw) { currentPrice = parseInt(raw); break; }
      }
    }
  } else if (product.site === 'flipkart') {
    const selectors = ['._30jeq3._16Jk6d', '._30jeq3', '._16Jk6d'];
    for (const sel of selectors) {
      const el = doc.querySelector(sel);
      if (el) {
        const raw = el.textContent.replace(/[^0-9]/g, '');
        if (raw) { currentPrice = parseInt(raw); break; }
      }
    }
  }

  if (!currentPrice || currentPrice <= 0) return;

  const priceDiff   = product.price - currentPrice;
  const dropPercent = (priceDiff / product.price) * 100;

  console.log(`[PriceTracker] ${product.title?.substring(0, 30)}: ₹${product.price} → ₹${currentPrice} (${dropPercent.toFixed(1)}%)`);

  if (dropPercent >= product.targetDrop) {
    await sendDropNotification(product, currentPrice, dropPercent);
    await updateStoredPrice(product, currentPrice, priceDiff);
  }
}

// ─── Send push notification ───────────────────────────────────
async function sendDropNotification(product, newPrice, dropPercent) {
  const savings   = product.price - newPrice;
  const notifId   = `drop-${Date.now()}`;

  // Store affiliate URL against notif ID so we can open on click
  await chrome.storage.session.set({ [notifId]: product.affiliateUrl });

  chrome.notifications.create(notifId, {
    type:    'basic',
    iconUrl: 'icons/icon128.png',
    title:   '💰 Price Drop Alert!',
    message: [
      (product.title || 'Product').substring(0, 60),
      `Was: ₹${product.price?.toLocaleString()}  →  Now: ₹${newPrice?.toLocaleString()}`,
      `Save ₹${savings?.toLocaleString()} (${Math.round(dropPercent)}% off!)`
    ].join('\n'),
    buttons:  [{ title: '🛒 Buy Now at Best Price' }],
    priority: 2
  });
}

// ─── Handle notification clicks ───────────────────────────────
chrome.notifications.onClicked.addListener(async (notifId) => {
  if (!notifId.startsWith('drop-')) return;
  const data = await chrome.storage.session.get(notifId);
  const url  = data[notifId];
  if (url) chrome.tabs.create({ url });
  chrome.notifications.clear(notifId);
});

chrome.notifications.onButtonClicked.addListener(async (notifId, btnIdx) => {
  if (!notifId.startsWith('drop-') || btnIdx !== 0) return;
  const data = await chrome.storage.session.get(notifId);
  const url  = data[notifId];
  if (url) chrome.tabs.create({ url });
  chrome.notifications.clear(notifId);
});

// ─── Update stored price after drop ──────────────────────────
async function updateStoredPrice(product, newPrice, savedAmount) {
  const data = await chrome.storage.local.get(['trackedProducts', 'totalDrops', 'totalSaved']);
  const trackedProducts = (data.trackedProducts || []).map(p => {
    const matchAsin = p.asin && p.asin === product.asin;
    const matchUrl  = p.url === product.url;
    if (matchAsin || matchUrl) {
      return { ...p, previousPrice: p.price, price: newPrice, lastDropAt: Date.now() };
    }
    return p;
  });

  await chrome.storage.local.set({
    trackedProducts,
    totalDrops: (data.totalDrops || 0) + 1,
    totalSaved: (data.totalSaved || 0) + savedAmount
  });
}

// ─── Message handler from content.js and popup.js ─────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  // Track a product
  if (msg.action === 'trackProduct') {
    chrome.storage.local.get('trackedProducts', ({ trackedProducts = [] }) => {
      const exists = trackedProducts.some(p =>
        (p.asin && p.asin === msg.product.asin) ||
        (p.url  && p.url  === msg.product.url)
      );
      if (exists) {
        sendResponse({ already: true });
        return;
      }
      trackedProducts.push(msg.product);
      chrome.storage.local.set({ trackedProducts }, () => {
        sendResponse({ success: true, total: trackedProducts.length });
      });
    });
    return true; // async
  }

  // Get all tracked products + stats
  if (msg.action === 'getTracked') {
    chrome.storage.local.get(
      ['trackedProducts', 'totalDrops', 'totalSaved'],
      (data) => sendResponse(data)
    );
    return true;
  }

  // Remove a product by index
  if (msg.action === 'removeProduct') {
    chrome.storage.local.get('trackedProducts', ({ trackedProducts = [] }) => {
      trackedProducts.splice(msg.index, 1);
      chrome.storage.local.set({ trackedProducts }, () => {
        sendResponse({ success: true });
      });
    });
    return true;
  }

  // Force check now (from popup)
  if (msg.action === 'checkNow') {
    checkAllPrices()
      .then(() => sendResponse({ done: true }))
      .catch(() => sendResponse({ done: true }));
    return true;
  }
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
