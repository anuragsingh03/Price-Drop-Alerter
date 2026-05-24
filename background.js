chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ trackedProducts: [], totalDrops: 0, totalSaved: 0 });
  chrome.alarms.create('priceCheck', { periodInMinutes: 360 });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create('priceCheck', { periodInMinutes: 360 });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'priceCheck') checkAllPrices();
});

async function checkAllPrices() {
  const { trackedProducts = [] } = await chrome.storage.local.get('trackedProducts');
  if (!trackedProducts.length) return;
  for (const product of trackedProducts) {
    try {
      await checkSingleProduct(product);
      await sleep(3000);
    } catch (e) {
      console.error('[PriceTracker] Error:', e);
    }
  }
}

async function checkSingleProduct(product) {
  const response = await fetch(product.url, { headers: { 'User-Agent': navigator.userAgent } });
  const html = await response.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');

  let currentPrice = null;
  if (product.site === 'amazon') {
    const el = doc.querySelector('.a-price-whole');
    if (el) currentPrice = parseInt(el.textContent.replace(/[^0-9]/g, ''));
  } else {
    const el = doc.querySelector('._30jeq3._16Jk6d, ._30jeq3');
    if (el) currentPrice = parseInt(el.textContent.replace(/[^0-9]/g, ''));
  }

  if (!currentPrice) return;
  const dropPercent = ((product.price - currentPrice) / product.price) * 100;
  if (dropPercent >= product.targetDrop) {
    notifyPriceDrop(product, currentPrice, dropPercent);
    await updateProductPrice(product, currentPrice, product.price - currentPrice);
  }
}

function notifyPriceDrop(product, newPrice, dropPercent) {
  const savings = product.price - newPrice;
  chrome.notifications.create(`drop-${product.asin || Date.now()}`, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: '💰 Price Drop Alert!',
    message: `${product.title?.substring(0, 60)}...\nWas: ₹${product.price?.toLocaleString()} → Now: ₹${newPrice?.toLocaleString()}\nSave ₹${savings?.toLocaleString()} (${Math.round(dropPercent)}% off!)`,
    buttons: [{ title: '🛒 Buy Now — Best Price!' }],
    priority: 2
  });

  chrome.notifications.onButtonClicked.addListener((id, btn) => {
    if (id.startsWith('drop-') && btn === 0) chrome.tabs.create({ url: product.affiliateUrl });
  });
  chrome.notifications.onClicked.addListener((id) => {
    if (id.startsWith('drop-')) chrome.tabs.create({ url: product.affiliateUrl });
  });
}

async function updateProductPrice(product, newPrice, saved) {
  const data = await chrome.storage.local.get(['trackedProducts', 'totalDrops', 'totalSaved']);
  const updated = (data.trackedProducts || []).map(p =>
    ((p.asin && p.asin === product.asin) || p.url === product.url)
      ? { ...p, price: newPrice, lastUpdated: Date.now() }
      : p
  );
  chrome.storage.local.set({
    trackedProducts: updated,
    totalDrops: (data.totalDrops || 0) + 1,
    totalSaved: (data.totalSaved || 0) + saved
  });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'trackProduct') {
    chrome.storage.local.get('trackedProducts', ({ trackedProducts = [] }) => {
      const exists = trackedProducts.some(p =>
        (p.asin && p.asin === msg.product.asin) || p.url === msg.product.url
      );
      if (exists) { sendResponse({ already: true }); return; }
      trackedProducts.push(msg.product);
      chrome.storage.local.set({ trackedProducts }, () => sendResponse({ success: true }));
    });
    return true;
  }
  if (msg.action === 'getTracked') {
    chrome.storage.local.get(['trackedProducts', 'totalDrops', 'totalSaved'], (data) => {
      sendResponse(data);
    });
    return true;
  }
  if (msg.action === 'removeProduct') {
    chrome.storage.local.get('trackedProducts', ({ trackedProducts = [] }) => {
      trackedProducts.splice(msg.index, 1);
      chrome.storage.local.set({ trackedProducts }, () => sendResponse({ success: true }));
    });
    return true;
  }
  if (msg.action === 'checkNow') {
    checkAllPrices().then(() => sendResponse({ done: true }));
    return true;
  }
});

const sleep = ms => new Promise(r => setTimeout(r, ms));