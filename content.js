const AFFILIATE = {
  amazon:   'yourtag-21',
  flipkart: 'your_flipkart_id'
};

function getSite() {
  const host = location.hostname;
  if (host.includes('amazon'))   return 'amazon';
  if (host.includes('flipkart')) return 'flipkart';
  return null;
}

function scrapeAmazon() {
  const title = document.getElementById('productTitle')?.textContent?.trim();
  const priceWhole = document.querySelector('.a-price-whole')?.textContent?.replace(/[^0-9]/g, '');
  const altPrice = document.querySelector('#priceblock_ourprice, #priceblock_dealprice')?.textContent?.replace(/[^0-9]/g, '');
  const price = priceWhole || altPrice ? parseInt(priceWhole || altPrice) : null;
  const asinMatch = location.pathname.match(/\/dp\/([A-Z0-9]{10})/);
  const asin = asinMatch ? asinMatch[1] : null;
  const affiliateUrl = asin
    ? `https://www.amazon.in/dp/${asin}?tag=${AFFILIATE.amazon}`
    : `${location.href.split('?')[0]}?tag=${AFFILIATE.amazon}`;
  const image = document.getElementById('landingImage')?.src ||
                document.querySelector('#imgTagWrapperId img')?.src;
  return { title, price, asin, affiliateUrl, image, site: 'amazon' };
}

function scrapeFlipkart() {
  const title = document.querySelector('.B_NuCI, h1.yhB1nd, ._35KyD6')?.textContent?.trim();
  const priceEl = document.querySelector('._30jeq3._16Jk6d, ._30jeq3');
  const price = priceEl ? parseInt(priceEl.textContent.replace(/[^0-9]/g, '')) : null;
  const affiliateUrl = `${location.href.split('?')[0]}?affid=${AFFILIATE.flipkart}`;
  const image = document.querySelector('._396cs4, img._2r_T1I')?.src;
  return { title, price, affiliateUrl, image, site: 'flipkart' };
}

function extractProductInfo() {
  const site = getSite();
  if (!site) return;
  const info = site === 'amazon' ? scrapeAmazon() : scrapeFlipkart();
  if (!info.title || !info.price) return;
  chrome.runtime.sendMessage({ action: 'productDetected', product: { ...info, url: location.href, detectedAt: Date.now() } });
  injectTrackButton(info);
}

function injectTrackButton(info) {
  if (document.getElementById('pda-track-btn')) return;

  const btn = document.createElement('div');
  btn.id = 'pda-track-btn';
  btn.innerHTML = `
    <style>
      #pda-track-btn { position: fixed; bottom: 80px; right: 20px; z-index: 999999; font-family: 'Segoe UI', sans-serif; }
      #pda-inner {
        background: linear-gradient(135deg, #ff6b35, #f7931e);
        color: white; padding: 10px 18px; border-radius: 25px;
        cursor: pointer; font-size: 13px; font-weight: 700;
        box-shadow: 0 4px 20px rgba(255,107,53,0.5);
        display: flex; align-items: center; gap: 8px;
        transition: transform 0.2s, box-shadow 0.2s;
        white-space: nowrap; border: 2px solid rgba(255,255,255,0.3);
      }
      #pda-inner:hover { transform: scale(1.07); box-shadow: 0 6px 25px rgba(255,107,53,0.6); }
      #pda-inner img { width: 20px; height: 20px; border-radius: 4px; }
      #pda-toast {
        background: #1a1a2e; color: #fff; padding: 10px 14px;
        border-radius: 10px; font-size: 12px; margin-top: 8px;
        display: none; max-width: 230px;
        border: 1px solid rgba(255,107,53,0.3);
        box-shadow: 0 4px 15px rgba(0,0,0,0.3);
      }
    </style>
    <div id="pda-inner">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
      Track Price Drop
    </div>
    <div id="pda-toast"></div>
  `;

  document.body.appendChild(btn);

  btn.querySelector('#pda-inner').addEventListener('click', () => {
    chrome.runtime.sendMessage({
      action: 'trackProduct',
      product: { ...info, url: location.href, trackedAt: Date.now(), targetDrop: 10 }
    }, (res) => {
      const toast = btn.querySelector('#pda-toast');
      toast.style.display = 'block';
      toast.textContent = res?.already
        ? '✅ Already tracking this!'
        : `✅ Tracking ₹${info.price?.toLocaleString()}. Alert on drop!`;
      setTimeout(() => toast.style.display = 'none', 3000);
    });
  });
}

setTimeout(extractProductInfo, 1500);