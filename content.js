// ─────────────────────────────────────────────────────────────
//  Price Drop Alerter — content.js
//  ✅ No inline scripts (CSP safe)
//  ✅ Amazon India + Flipkart support
// ─────────────────────────────────────────────────────────────

const AFFILIATE = {
  amazon:   'pricetrackr03-21',   // ← your Amazon tag
  flipkart: 'your_flipkart_id'    // ← your Flipkart ID
};

// ─── Which site are we on? ────────────────────────────────────
function getSite() {
  const h = location.hostname;
  if (h.includes('amazon'))   return 'amazon';
  if (h.includes('flipkart')) return 'flipkart';
  return null;
}

// ─── Scrape Amazon product info ───────────────────────────────
function scrapeAmazon() {
  // Title
  const title =
    document.getElementById('productTitle')?.textContent?.trim() ||
    document.querySelector('h1.a-size-large')?.textContent?.trim() ||
    null;

  // Price — try multiple selectors Amazon uses
  const priceSelectors = [
    '.a-price .a-offscreen',
    '.a-price-whole',
    '#priceblock_ourprice',
    '#priceblock_dealprice',
    '#corePrice_feature_div .a-offscreen',
    '.apexPriceToPay .a-offscreen',
    '#apex_offerDisplay_desktop .a-offscreen'
  ];

  let rawPrice = null;
  for (const sel of priceSelectors) {
    const el = document.querySelector(sel);
    if (el) {
      rawPrice = el.textContent.replace(/[^0-9]/g, '');
      if (rawPrice) break;
    }
  }
  const price = rawPrice ? parseInt(rawPrice) : null;

  // ASIN from URL
  const asinMatch = location.pathname.match(/\/dp\/([A-Z0-9]{10})/);
  const asin = asinMatch ? asinMatch[1] : null;

  // Affiliate URL
  const baseUrl = asin
    ? `https://www.amazon.in/dp/${asin}`
    : location.href.split('?')[0];
  const affiliateUrl = `${baseUrl}?tag=${AFFILIATE.amazon}`;

  // Product image
  const image =
    document.getElementById('landingImage')?.src ||
    document.querySelector('#imgTagWrapperId img')?.src ||
    document.querySelector('#main-image')?.src ||
    null;

  return { title, price, asin, affiliateUrl, image, site: 'amazon' };
}

// ─── Scrape Flipkart product info ─────────────────────────────
function scrapeFlipkart() {
  // Title — Flipkart uses several class names
  const title =
    document.querySelector('.B_NuCI')?.textContent?.trim() ||
    document.querySelector('h1.yhB1nd')?.textContent?.trim() ||
    document.querySelector('h1._35KyD6')?.textContent?.trim() ||
    document.querySelector('span.B_NuCI')?.textContent?.trim() ||
    document.querySelector('h1')?.textContent?.trim() ||
    null;

  // Price
  const priceSelectors = [
    '._30jeq3._16Jk6d',
    '._30jeq3',
    '.CEmiEU ._16Jk6d',
    '._16Jk6d',
    'div._25b18 ._30jeq3'
  ];

  let rawPrice = null;
  for (const sel of priceSelectors) {
    const el = document.querySelector(sel);
    if (el) {
      rawPrice = el.textContent.replace(/[^0-9]/g, '');
      if (rawPrice) break;
    }
  }
  const price = rawPrice ? parseInt(rawPrice) : null;

  // Affiliate URL with sub-tracking
  const cleanUrl = location.href.split('?')[0];
  const affiliateUrl =
    `${cleanUrl}?affid=${AFFILIATE.flipkart}&affExtParam1=price-drop-alert`;

  // Image
  const image =
    document.querySelector('img._396cs4')?.src ||
    document.querySelector('img._2r_T1I')?.src ||
    document.querySelector('div._3kidJX img')?.src ||
    null;

  return { title, price, affiliateUrl, image, site: 'flipkart' };
}

// ─── Inject floating "Track Price" button on page ─────────────
function injectTrackButton(product) {
  // Don't inject twice
  if (document.getElementById('pda-root')) return;

  // ✅ All styles in one injected <style> tag — no inline styles on elements
  const styleTag = document.createElement('style');
  styleTag.textContent = `
    #pda-root {
      position: fixed;
      bottom: 80px;
      right: 20px;
      z-index: 2147483647;
      font-family: 'Segoe UI', Arial, sans-serif;
    }
    #pda-btn {
      background: linear-gradient(135deg, #ff6b35, #f7931e);
      color: #fff;
      padding: 11px 20px;
      border-radius: 30px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 4px 20px rgba(255,107,53,0.5);
      display: flex;
      align-items: center;
      gap: 8px;
      border: 2px solid rgba(255,255,255,0.25);
      user-select: none;
      transition: transform 0.2s, box-shadow 0.2s;
      white-space: nowrap;
    }
    #pda-btn:hover {
      transform: scale(1.06);
      box-shadow: 0 6px 28px rgba(255,107,53,0.65);
    }
    #pda-btn.tracked {
      background: linear-gradient(135deg, #22c55e, #16a34a);
      box-shadow: 0 4px 20px rgba(34,197,94,0.4);
    }
    #pda-toast {
      background: #1a1a2e;
      color: #e0e0e0;
      padding: 10px 14px;
      border-radius: 10px;
      font-size: 12px;
      margin-top: 8px;
      border: 1px solid rgba(255,107,53,0.25);
      box-shadow: 0 4px 15px rgba(0,0,0,0.4);
      max-width: 240px;
      line-height: 1.5;
      display: none;
    }
    #pda-toast.visible { display: block; }
  `;
  document.head.appendChild(styleTag);

  // Root container
  const root = document.createElement('div');
  root.id = 'pda-root';

  // Button
  const btn = document.createElement('div');
  btn.id = 'pda-btn';
  btn.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
      stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
    </svg>
    Track Price Drop
  `;

  // Toast message
  const toast = document.createElement('div');
  toast.id = 'pda-toast';

  root.appendChild(btn);
  root.appendChild(toast);
  document.body.appendChild(root);

  // ✅ Event listener on element — NOT inline onclick
  btn.addEventListener('click', () => {
    chrome.runtime.sendMessage(
      {
        action: 'trackProduct',
        product: {
          ...product,
          url: location.href,
          trackedAt: Date.now(),
          targetDrop: 10   // alert at 10% drop
        }
      },
      (res) => {
        if (res?.already) {
          showToast('✅ Already tracking this product!', toast);
          btn.classList.add('tracked');
          btn.querySelector('svg').outerHTML; // keep icon
        } else if (res?.success) {
          showToast(
            `✅ Tracking ₹${product.price?.toLocaleString()}!\nWe'll alert when price drops.`,
            toast
          );
          btn.classList.add('tracked');
          btn.childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = ' Tracking!'; });
        } else {
          showToast('⚠️ Could not track. Try again.', toast);
        }
      }
    );
  });
}

function showToast(msg, toastEl) {
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  clearTimeout(toastEl._timer);
  toastEl._timer = setTimeout(() => toastEl.classList.remove('visible'), 3500);
}

// ─── Main entry ───────────────────────────────────────────────
function init() {
  const site = getSite();
  if (!site) return;

  const product = site === 'amazon' ? scrapeAmazon() : scrapeFlipkart();

  // Only inject button if we found a valid product
  if (!product.title || !product.price) {
    console.log('[PriceTracker] Could not detect product on this page.');
    return;
  }

  console.log(`[PriceTracker] Detected: ${product.title} @ ₹${product.price}`);
  injectTrackButton(product);
}

// Wait for page to fully render dynamic content
setTimeout(init, 1800);
