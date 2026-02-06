/**
 * IdealData — Data bundles marketplace
 * MTN, AirtelTigo, Telecel Ghana
 */

const API_BASE = '';

const state = {
  bundles: [],
  bundlesById: {},
  cart: [],
};

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const el = {
  bundlesGrid: $('#bundlesGrid'),
  loading: $('#loading'),
  emptyState: $('#emptyState'),
  carrierFilter: $('#carrierFilter'),
  validityFilter: $('#validityFilter'),
  clearFilters: $('#clearFilters'),
  cartBtn: $('#cartBtn'),
  cartCount: $('#cartCount'),
  cartDrawer: $('#cartDrawer'),
  drawerBackdrop: $('#drawerBackdrop'),
  drawerClose: $('#drawerClose'),
  cartEmpty: $('#cartEmpty'),
  cartList: $('#cartList'),
  cartFooter: $('#cartFooter'),
  cartTotal: $('#cartTotal'),
  checkoutBtn: $('#checkoutBtn'),
  checkoutModal: $('#checkoutModal'),
  modalBackdrop: $('#modalBackdrop'),
  modalClose: $('#modalClose'),
  cancelCheckout: $('#cancelCheckout'),
  checkoutForm: $('#checkoutForm'),
  checkoutStepForm: $('#checkoutStepForm'),
  checkoutStepPay: $('#checkoutStepPay'),
  checkoutPhone: $('#checkoutPhone'),
  checkoutName: $('#checkoutName'),
  checkoutEmail: $('#checkoutEmail'),
  checkoutSummary: $('#checkoutSummary'),
  placeOrderBtn: $('#placeOrderBtn'),
  payOrderId: $('#payOrderId'),
  payAmount: $('#payAmount'),
  payNowBtn: $('#payNowBtn'),
  toast: $('#toast'),
};

let lastOrder = null;

function showToast(message, isError = false) {
  el.toast.textContent = message;
  el.toast.classList.toggle('error', isError);
  el.toast.classList.remove('hidden', 'show');
  el.toast.offsetHeight;
  el.toast.classList.add('show');
  setTimeout(() => {
    el.toast.classList.remove('show');
  }, 3000);
}

function getCartCount() {
  return state.cart.reduce((n, i) => n + (i.quantity || 1), 0);
}

function renderBundles(bundles) {
  el.loading.classList.add('hidden');
  el.emptyState.classList.add('hidden');

  if (!bundles.length) {
    el.emptyState.classList.remove('hidden');
    el.bundlesGrid.innerHTML = '';
    el.bundlesGrid.appendChild(el.emptyState);
    return;
  }

  el.bundlesGrid.innerHTML = bundles
    .map(
      (b) => `
    <article class="bundle-card ${b.carrier.toLowerCase()}" data-id="${b.id}">
      <span class="bundle-carrier">${escapeHtml(b.carrier)}</span>
      <h3 class="bundle-name">${escapeHtml(b.name)}</h3>
      <p class="bundle-meta">${escapeHtml(b.data)} · ${escapeHtml(b.validity)}</p>
      <div class="bundle-footer">
        <span class="bundle-price">GHS ${b.price.toFixed(2)} <span>/ bundle</span></span>
        <button type="button" class="btn-add" data-id="${b.id}" data-carrier="${escapeHtml(b.carrier)}">Add</button>
      </div>
    </article>
  `
    )
    .join('');
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function fetchBundles() {
  const carrier = el.carrierFilter?.value || '';
  const validity = el.validityFilter?.value || '';
  const params = new URLSearchParams();
  if (carrier) params.set('carrier', carrier);
  if (validity) params.set('validity', validity);
  const qs = params.toString();
  const url = `${API_BASE}/api/bundles${qs ? '?' + qs : ''}`;

  el.loading.classList.remove('hidden');
  el.emptyState.classList.add('hidden');

  fetch(url)
    .then((r) => r.json())
    .then((data) => {
      state.bundles = data;
      data.forEach((b) => (state.bundlesById[b.id] = b));
      renderBundles(data);
    })
    .catch(() => {
      el.loading.classList.add('hidden');
      el.emptyState.classList.remove('hidden');
      el.emptyState.textContent = 'Could not load bundles. Please try again.';
      el.bundlesGrid.appendChild(el.emptyState);
      showToast('Failed to load bundles', true);
    });
}

function applyFilters() {
  fetchBundles();
}

function updateCartUI() {
  const count = getCartCount();
  el.cartCount.textContent = count;
  el.cartCount.classList.toggle('hidden', count === 0);

  const hasItems = state.cart.length > 0;
  el.cartEmpty.classList.toggle('hidden', hasItems);
  el.cartFooter.classList.toggle('hidden', !hasItems);

  if (!hasItems) {
    el.cartList.innerHTML = '';
    return;
  }

  let total = 0;
  el.cartList.innerHTML = state.cart
    .map((item) => {
      const bundle = item.name ? item : state.bundlesById[item.id] || item;
      const qty = item.quantity || 1;
      const subtotal = (bundle.price || 0) * qty;
      total += subtotal;
      return `
      <li class="cart-item" data-id="${escapeHtml(item.id)}">
        <div class="cart-item-info">
          <h4>${escapeHtml(bundle.name)}</h4>
          <span class="carrier">${escapeHtml(bundle.carrier)}</span>
        </div>
        <div class="cart-item-right">
          <div class="cart-item-qty">
            <button type="button" data-action="minus" aria-label="Decrease">−</button>
            <span>${qty}</span>
            <button type="button" data-action="plus" aria-label="Increase">+</button>
          </div>
          <span class="cart-item-price">GHS ${subtotal.toFixed(2)}</span>
          <button type="button" class="cart-item-remove" data-action="remove" aria-label="Remove">×</button>
        </div>
      </li>
    `;
    })
    .join('');

  el.cartTotal.textContent = `GHS ${total.toFixed(2)}`;

  $$('.cart-item', el.cartList).forEach((row) => {
    const id = row.dataset.id;
    row.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'minus') {
          const i = state.cart.findIndex((c) => c.id === id);
          if (i === -1) return;
          if (state.cart[i].quantity <= 1) state.cart.splice(i, 1);
          else state.cart[i].quantity--;
        } else if (action === 'plus') {
          const i = state.cart.findIndex((c) => c.id === id);
          if (i !== -1) state.cart[i].quantity = (state.cart[i].quantity || 1) + 1;
        } else if (action === 'remove') {
          state.cart = state.cart.filter((c) => c.id !== id);
        }
        updateCartUI();
      });
    });
  });
}

function openCart() {
  el.cartDrawer.setAttribute('aria-hidden', 'false');
  el.cartDrawer.classList.add('is-open');
  document.body.style.overflow = 'hidden';
}

function closeCart() {
  el.cartDrawer.setAttribute('aria-hidden', 'true');
  el.cartDrawer.classList.remove('is-open');
  document.body.style.overflow = '';
}

function showCheckoutStep(step) {
  const isForm = step === 'form';
  el.checkoutStepForm?.classList.toggle('hidden', !isForm);
  el.checkoutStepPay?.classList.toggle('hidden', isForm);
  if (isForm) el.checkoutPhone?.focus();
}

function openCheckout() {
  if (state.cart.length === 0) {
    showToast('Your cart is empty', true);
    return;
  }
  closeCart();
  lastOrder = null;
  showCheckoutStep('form');
  renderCheckoutSummary();
  el.checkoutModal?.setAttribute('aria-hidden', 'false');
  el.checkoutModal?.classList.add('is-open');
  document.body.style.overflow = 'hidden';
  el.checkoutPhone?.focus();
}

function closeCheckout() {
  el.checkoutModal?.setAttribute('aria-hidden', 'true');
  el.checkoutModal?.classList.remove('is-open');
  document.body.style.overflow = '';
  showCheckoutStep('form');
  lastOrder = null;
}

function renderCheckoutSummary() {
  let total = 0;
  const lines = state.cart.map((item) => {
    const b = item.name ? item : state.bundlesById[item.id] || item;
    const q = item.quantity || 1;
    const sub = (b.price || 0) * q;
    total += sub;
    return `${b.name} × ${q} — GHS ${sub.toFixed(2)}`;
  });
  el.checkoutSummary.innerHTML = `<strong>Order summary</strong><br>${lines.join('<br>')}<br><strong>Total: GHS ${total.toFixed(2)}</strong>`;
}

function addToCart(id) {
  const bundle = state.bundles.find((b) => b.id === id) || state.bundlesById[id];
  if (!bundle) return;
  const existing = state.cart.find((c) => c.id === id);
  if (existing) {
    existing.quantity = (existing.quantity || 1) + 1;
  } else {
    state.cart.push({
      id: bundle.id,
      name: bundle.name,
      carrier: bundle.carrier,
      data: bundle.data,
      price: bundle.price,
      quantity: 1,
    });
  }
  updateCartUI();
  showToast(`${bundle.name} added to cart`);
}

function placeOrder(e) {
  e.preventDefault();
  const phone = el.checkoutPhone?.value.trim().replace(/\s/g, '') || '';
  const name = el.checkoutName?.value.trim() || null;
  const email = el.checkoutEmail?.value.trim() || null;

  if (!phone) {
    showToast('Please enter your phone number', true);
    return;
  }

  const items = state.cart.map((c) => ({ id: c.id, quantity: c.quantity || 1 }));
  el.placeOrderBtn.disabled = true;
  el.placeOrderBtn.textContent = 'Placing order…';

  fetch(`${API_BASE}/api/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items, phone, name, email }),
  })
    .then((r) => r.json())
    .then((data) => {
      if (data.success && data.order) {
        lastOrder = data.order;
        state.cart = [];
        updateCartUI();
        el.checkoutForm?.reset();
        el.payOrderId.textContent = data.order.orderId;
        el.payAmount.textContent = 'GHS ' + (data.order.total || 0).toFixed(2);
        showCheckoutStep('pay');
        showToast('Order created. Proceed to payment.');
      } else {
        showToast(data.error || 'Order failed', true);
      }
    })
    .catch(() => {
      showToast('Network error. Please try again.', true);
    })
    .finally(() => {
      el.placeOrderBtn.disabled = false;
      el.placeOrderBtn.textContent = 'Place order';
    });
}

function payNow() {
  if (!lastOrder) return;
  const orderId = lastOrder.orderId;
  const amount = lastOrder.total;
  const email = lastOrder.email || '';

  el.payNowBtn.disabled = true;
  el.payNowBtn.textContent = 'Redirecting…';

  fetch(`${API_BASE}/api/payment/initialize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId, email, amount }),
  })
    .then((r) => r.json())
    .then((data) => {
      if (data.authorization_url) {
        window.location.href = data.authorization_url;
        return;
      }
      showToast(data.error || 'Could not start payment', true);
      el.payNowBtn.disabled = false;
      el.payNowBtn.textContent = 'Pay with Card or MoMo';
    })
    .catch(() => {
      showToast('Network error. Try again.', true);
      el.payNowBtn.disabled = false;
      el.payNowBtn.textContent = 'Pay with Card or MoMo';
    });
}

function init() {
  fetchBundles();
  updateCartUI();

  el.carrierFilter?.addEventListener('change', applyFilters);
  el.validityFilter?.addEventListener('change', applyFilters);
  el.clearFilters?.addEventListener('click', () => {
    el.carrierFilter.value = '';
    el.validityFilter.value = '';
    applyFilters();
  });

  el.cartBtn?.addEventListener('click', openCart);
  el.drawerBackdrop?.addEventListener('click', closeCart);
  el.drawerClose?.addEventListener('click', closeCart);
  el.checkoutBtn?.addEventListener('click', openCheckout);

  el.modalBackdrop?.addEventListener('click', closeCheckout);
  el.modalClose?.addEventListener('click', closeCheckout);
  el.cancelCheckout?.addEventListener('click', closeCheckout);
  el.checkoutForm?.addEventListener('submit', placeOrder);
  el.payNowBtn?.addEventListener('click', payNow);

  el.bundlesGrid?.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-add');
    if (btn) addToCart(btn.dataset.id);
  });
}

init();
