// ─────────────────────────────────────────────────────────────
//  Price Drop Alerter — popup.js
//  ✅ No inline onclick handlers (CSP safe)
//  ✅ Event delegation for dynamic buttons
//  ✅ Amazon + Flipkart affiliate support
// ─────────────────────────────────────────────────────────────

const AFFILIATE = {
  amazon:   'pricetrackr03-21',
  flipkart: 'your_flipkart_id'
};

// ─── Safe HTML escape ─────────────────────────────────────────
function esc(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ─── Format rupees ────────────────────────────────────────────
function rupee(n) {
  return n ? '₹' + Number(n).toLocaleString('en-IN') : '₹?';
}

// ─── Render product list ──────────────────────────────────────
function renderProducts(products) {
  const list = document.getElementById('productList');

  if (!products || products.length === 0) {
    list.innerHTML = `
      <div class="empty">
        <div class="empty-icon">🔔</div>
        <h3>No products tracked yet</h3>
        <div class="step">
          <div class="step-dot">1</div>
          <p>Open Amazon.in or Flipkart.com</p>
        </div>
        <div class="step">
          <div class="step-dot">2</div>
          <p>Go to any product page</p>
        </div>
        <div class="step">
          <div class="step-dot">3</div>
          <p>Click the orange "Track Price Drop" button</p>
        </div>
      </div>`;
    return;
  }

  list.innerHTML = products.map((p, i) => {
    const imgHtml = p.image
      ? `<img class="product-img" src="${esc(p.image)}" alt="product">`
      : `<div class="product-img-placeholder">${p.site === 'amazon' ? '🛒' : '🏪'}</div>`;

    const prevPriceHtml = p.previousPrice
      ? `<span class="prev-price">${rupee(p.previousPrice)}</span>`
      : '';

    const siteBadge = p.site === 'amazon'
      ? `<span class="site-badge site-amazon">Amazon</span>`
      : `<span class="site-badge site-flipkart">Flipkart</span>`;

    return `
      <div class="product-card">
        <div class="product-img-wrap">${imgHtml}</div>
        <div class="product-info">
          <div class="product-name" title="${esc(p.title)}">${esc(p.title || 'Unknown product')}</div>
          <div class="price-row">
            <span class="product-price">${rupee(p.price)}</span>
            ${prevPriceHtml}
            ${siteBadge}
          </div>
          <div class="btn-row">
            <button class="buy-btn"    data-action="buy"    data-index="${i}">🛒 Buy Now</button>
            <button class="remove-btn" data-action="remove" data-index="${i}">✕ Remove</button>
          </div>
        </div>
      </div>`;
  }).join('');
}

// ─── Update stats bar ─────────────────────────────────────────
function updateStats(products, totalDrops, totalSaved) {
  document.getElementById('statTracked').textContent = products.length;
  document.getElementById('statDrops').textContent   = totalDrops || 0;
  document.getElementById('statSaved').textContent   =
    totalSaved > 0 ? '₹' + Number(totalSaved).toLocaleString('en-IN') : '₹0';
  document.getElementById('countBadge').textContent  =
    products.length + (products.length === 1 ? ' item' : ' items');
}

// ─── Load everything from storage ─────────────────────────────
function loadAll() {
  chrome.runtime.sendMessage({ action: 'getTracked' }, (data) => {
    if (chrome.runtime.lastError) {
      console.error('[Popup] Error:', chrome.runtime.lastError.message);
      return;
    }
    const products   = data?.trackedProducts || [];
    const totalDrops = data?.totalDrops || 0;
    const totalSaved = data?.totalSaved  || 0;
    updateStats(products, totalDrops, totalSaved);
    renderProducts(products);
  });
}

// ─── Buy Now action ───────────────────────────────────────────
function buyNow(index) {
  chrome.runtime.sendMessage({ action: 'getTracked' }, (data) => {
    const product = (data?.trackedProducts || [])[index];
    if (!product) return;

    // Use stored affiliate URL (built by content.js with correct tag)
    const url = product.affiliateUrl;
    if (url) chrome.tabs.create({ url });
  });
}

// ─── Remove product ───────────────────────────────────────────
function removeProduct(index) {
  chrome.runtime.sendMessage({ action: 'removeProduct', index }, (res) => {
    if (res?.success) loadAll();
  });
}

// ─────────────────────────────────────────────────────────────
//  ✅ EVENT DELEGATION — one listener handles ALL product buttons
//  This is CSP-safe because no inline onclick="" is used
// ─────────────────────────────────────────────────────────────
document.getElementById('productList').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;

  const action = btn.dataset.action;
  const index  = parseInt(btn.dataset.index, 10);

  if (isNaN(index)) return;

  if (action === 'buy')    buyNow(index);
  if (action === 'remove') removeProduct(index);
});

// ─── Check Now button ─────────────────────────────────────────
document.getElementById('btnCheckNow').addEventListener('click', function () {
  this.textContent = '⏳ Checking...';
  this.disabled = true;

  chrome.runtime.sendMessage({ action: 'checkNow' }, () => {
    this.textContent = '✅ Done!';
    setTimeout(() => {
      this.textContent = '🔄 Check now';
      this.disabled = false;
      loadAll(); // Refresh list after check
    }, 2000);
  });
});

// ─── Shop & Earn button ───────────────────────────────────────
document.getElementById('btnShop').addEventListener('click', () => {
  // Opens Amazon with your affiliate tag — any purchase earns commission
  chrome.tabs.create({
    url: `https://www.amazon.in/?tag=${AFFILIATE.amazon}`
  });
});

// ─── Init ─────────────────────────────────────────────────────
loadAll();
