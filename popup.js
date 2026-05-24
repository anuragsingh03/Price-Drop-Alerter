const AFFILIATE = {
  amazon:   'yourtag-21',
  flipkart: 'your_flipkart_id'
};

function loadProducts() {
  chrome.runtime.sendMessage({ action: 'getTracked' }, (data) => {
    const products   = data?.trackedProducts || [];
    const totalDrops = data?.totalDrops || 0;
    const totalSaved = data?.totalSaved || 0;

    document.getElementById('totalTracked').textContent = products.length;
    document.getElementById('totalDrops').textContent   = totalDrops;
    document.getElementById('totalSaved').textContent   = totalSaved > 0
      ? '₹' + totalSaved.toLocaleString()
      : '₹0';
    document.getElementById('countBadge').textContent = products.length + ' item' + (products.length !== 1 ? 's' : '');

    const list = document.getElementById('productList');

    if (products.length === 0) {
      list.innerHTML = `
        <div class="empty">
          <div class="empty-icon">🔔</div>
          <h3>No products tracked yet</h3>
          <div class="step"><div class="step-dot">1</div><p>Go to Amazon or Flipkart</p></div>
          <div class="step"><div class="step-dot">2</div><p>Open any product page</p></div>
          <div class="step"><div class="step-dot">3</div><p>Click the orange "Track Price Drop" button</p></div>
        </div>`;
      return;
    }

    list.innerHTML = products.map((p, i) => `
      <div class="product-card">
        <div class="product-img-wrap">
          ${p.image
            ? `<img class="product-img" src="${p.image}" onerror="this.parentElement.innerHTML='<div class=product-img-placeholder>${p.site === 'amazon' ? '🛒' : '🏪'}</div>'">`
            : `<div class="product-img-placeholder">${p.site === 'amazon' ? '🛒' : '🏪'}</div>`
          }
        </div>
        <div class="product-info">
          <div class="product-name" title="${p.title || ''}">${p.title || 'Unknown product'}</div>
          <div class="product-price-row">
            <span class="product-price">₹${p.price?.toLocaleString() || '?'}</span>
            <span class="product-site ${p.site === 'amazon' ? 'site-amazon' : 'site-flipkart'}">
              ${p.site === 'amazon' ? 'Amazon' : 'Flipkart'}
            </span>
          </div>
          <div class="btn-row">
            <button class="buy-btn" onclick="buyNow(${i})">🛒 Buy Now</button>
            <button class="remove-btn" onclick="removeProduct(${i})">✕ Remove</button>
          </div>
        </div>
      </div>
    `).join('');
  });
}

function buyNow(index) {
  chrome.runtime.sendMessage({ action: 'getTracked' }, (data) => {
    const p = (data?.trackedProducts || [])[index];
    if (p?.affiliateUrl) chrome.tabs.create({ url: p.affiliateUrl });
  });
}

function removeProduct(index) {
  chrome.runtime.sendMessage({ action: 'removeProduct', index }, () => loadProducts());
}

document.getElementById('checkNowBtn').addEventListener('click', () => {
  const btn = document.getElementById('checkNowBtn');
  btn.textContent = '⏳ Checking...';
  btn.disabled = true;
  chrome.runtime.sendMessage({ action: 'checkNow' }, () => {
    btn.textContent = '✅ Done!';
    setTimeout(() => {
      btn.textContent = '🔄 Check now';
      btn.disabled = false;
      loadProducts();
    }, 2000);
  });
});

document.getElementById('goShopBtn').addEventListener('click', () => {
  chrome.tabs.create({ url: `https://www.amazon.in?tag=${AFFILIATE.amazon}` });
});

window.buyNow = buyNow;
window.removeProduct = removeProduct;

loadProducts();