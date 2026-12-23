// Cart, shop filters and WhatsApp checkout for the static site.
// The cart is kept in this browser as {productId: quantity}.
(() => {
  const KEY = 'cattleya-cart';
  const shop = JSON.parse(document.getElementById('shop-data').textContent);
  const money = amount => `Ugx. ${amount.toLocaleString('en-US')}`;

  function readCart() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* start empty */ }
    // Drop anything no longer sold, and anything that is not a real quantity.
    return Object.fromEntries(Object.entries(saved).filter(
      ([id, quantity]) => shop.products[id] && Number.isInteger(quantity) && quantity > 0));
  }

  function writeCart(cart) {
    localStorage.setItem(KEY, JSON.stringify(cart));
  }

  function cartLines() {
    return Object.entries(readCart()).map(([id, quantity]) => {
      const product = shop.products[id];
      return { id, quantity, ...product, subtotal: product.price * quantity };
    });
  }

  const totalOf = lines => lines.reduce((sum, line) => sum + line.subtotal, 0);

  function renderBadge() {
    const count = Object.values(readCart()).reduce((sum, quantity) => sum + quantity, 0);
    document.querySelectorAll('header a[href="/cart/"]').forEach(link => {
      let badge = link.querySelector('[data-cart-count]');
      if (!badge) {
        badge = document.createElement('span');
        badge.dataset.cartCount = '';
        badge.className = 'absolute -top-1 -right-2 bg-emerald-600 text-white text-[10px] w-5 h-5 rounded-full flex items-center justify-center font-medium';
        link.append(badge);
      }
      badge.textContent = count;
      badge.style.display = count ? '' : 'none';
    });
  }

  function fillRow(template, line) {
    const row = template.content.firstElementChild.cloneNode(true);
    const set = (name, text) => {
      const element = row.querySelector(`[data-${name}]`);
      if (element) element.textContent = text;
    };
    set('name', `${line.category} - ${line.name}`);
    set('quantity', line.quantity);
    set('subtotal', money(line.subtotal));
    return row;
  }

  function renderCart() {
    const list = document.getElementById('cart-items');
    if (!list) return;
    const lines = cartLines();
    document.getElementById('cart-filled').hidden = !lines.length;
    document.getElementById('cart-empty').hidden = lines.length > 0;
    document.getElementById('cart-summary').textContent =
      `You have ${lines.length} item${lines.length === 1 ? '' : 's'} in your cart.`;
    document.getElementById('cart-total').textContent = money(totalOf(lines));
    list.replaceChildren(...lines.map(line => {
      const row = fillRow(document.getElementById('cart-row'), line);
      row.querySelector('[data-price]').textContent = money(line.price);
      row.querySelector('[data-image]').src = line.image;
      row.querySelector('[data-image]').alt = line.name;
      row.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', () => {
        const cart = readCart();
        if (button.dataset.action === 'increase') cart[line.id] += 1;
        if (button.dataset.action === 'decrease' && cart[line.id] > 1) cart[line.id] -= 1;
        if (button.dataset.action === 'remove') delete cart[line.id];
        writeCart(cart);
        renderCart();
        renderBadge();
      }));
      return row;
    }));
  }

  function renderCheckout() {
    const list = document.getElementById('checkout-items');
    if (!list) return;
    const lines = cartLines();
    if (!lines.length) {
      location.replace('/cart/');
      return;
    }
    list.replaceChildren(...lines.map(line => {
      const row = fillRow(document.getElementById('checkout-row'), line);
      row.querySelector('[data-price]').textContent = `${line.quantity} × ${money(line.price)}`;
      return row;
    }));
    document.getElementById('checkout-total').textContent = money(totalOf(lines));
    const message = [
      "Hello Cattleya's Coffee 👋",
      'I would like to order the following:',
      '',
      ...lines.map(line => `• ${line.quantity} × ${line.name} — ${money(line.subtotal)}`),
      '',
      `Total: ${money(totalOf(lines))}`,
      '',
      "Thank you! I'll be waiting for your confirmation.",
    ].join('\n');
    document.getElementById('whatsapp-link').href =
      `https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(message)}`;
  }

  function setUpShopFilters() {
    const grid = document.getElementById('products-grid');
    if (!grid) return;
    const params = new URLSearchParams(location.search);
    const category = params.get('category') || '';
    const input = document.getElementById('searchInput');
    input.value = params.get('q') || '';

    const cards = [...grid.querySelectorAll('article')].map(card => {
      const id = card.querySelector('form').getAttribute('action').match(/\/cart\/add\/(\d+)\//)[1];
      return { card, product: shop.products[id] };
    });
    const none = document.createElement('p');
    none.className = 'col-span-full p-10 text-lg text-gray-600 text-center';
    none.textContent = 'No products found.';
    grid.append(none);

    function apply() {
      const query = input.value.trim().toLowerCase();
      let shown = 0;
      cards.forEach(({ card, product }) => {
        const match = (!category || product.category === category)
          && `${product.name} ${product.category}`.toLowerCase().includes(query);
        card.hidden = !match;
        shown += match;
      });
      none.hidden = shown > 0;
      document.getElementById('results-text').textContent = `Showing ${shown} result${shown === 1 ? '' : 's'}`;
    }

    document.querySelectorAll('a[href^="?category="]').forEach(link => {
      if (new URLSearchParams(link.getAttribute('href')).get('category') === category) {
        link.classList.add('text-emerald-600', 'font-bold');
      }
    });
    document.getElementById('searchForm').addEventListener('submit', event => {
      event.preventDefault();
      apply();
    });
    input.addEventListener('input', apply);
    apply();
  }

  document.addEventListener('submit', event => {
    const match = (event.target.getAttribute('action') || '').match(/^\/cart\/add\/(\d+)\/$/);
    if (!match) return;
    event.preventDefault();
    const cart = readCart();
    cart[match[1]] = (cart[match[1]] || 0) + 1;
    writeCart(cart);
    location.href = '/cart/';
  });

  renderBadge();
  renderCart();
  renderCheckout();
  setUpShopFilters();
  // Browsers restore old pages on Back, so refresh the numbers then too.
  window.addEventListener('pageshow', () => { renderBadge(); renderCart(); });
})();
