(function () {
  const AUTH_TOKEN_KEY = 'idealdata_token';
  const API_BASE = '';

  const accountLoading = document.getElementById('accountLoading');
  const accountContent = document.getElementById('accountContent');
  const accountError = document.getElementById('accountError');
  const profileName = document.getElementById('profileName');
  const profileEmail = document.getElementById('profileEmail');
  const profilePhone = document.getElementById('profilePhone');
  const accountOrdersList = document.getElementById('accountOrdersList');
  const accountOrdersEmpty = document.getElementById('accountOrdersEmpty');
  const navLogout = document.getElementById('navLogout');

  function getToken() {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  }

  function authHeaders() {
    const token = getToken();
    return token ? { Authorization: 'Bearer ' + token } : {};
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  }

  function formatStatus(s) {
    const map = {
      pending_payment: 'Awaiting payment',
      pending: 'Processing',
      paid: 'Paid',
      completed: 'Completed',
      failed: 'Failed',
    };
    return map[s] || s;
  }

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  function renderOrders(orders) {
    if (!orders || orders.length === 0) {
      accountOrdersList.classList.add('hidden');
      accountOrdersEmpty.classList.remove('hidden');
      return;
    }
    accountOrdersEmpty.classList.add('hidden');
    accountOrdersList.classList.remove('hidden');
    accountOrdersList.innerHTML = orders
      .map(
        (o) => `
      <article class="order-card" data-order-id="${escapeHtml(o.orderId)}">
        <div class="order-card-header">
          <div>
            <span class="order-id">${escapeHtml(o.orderId)}</span>
            <span class="order-date">${formatDate(o.createdAt)}</span>
          </div>
          <span class="order-status ${escapeHtml(o.status)}">${formatStatus(o.status)}</span>
        </div>
        <div class="order-card-body">
          <div class="order-items">
            ${(o.items || [])
              .map((i) => `${escapeHtml(i.name)} × ${i.quantity || 1}`)
              .join(' · ')}
          </div>
          <div class="order-total">Total: GHS ${(o.total || 0).toFixed(2)}</div>
        </div>
      </article>
    `
      )
      .join('');
  }

  function showContent() {
    accountLoading.classList.add('hidden');
    accountError.classList.add('hidden');
    accountContent.classList.remove('hidden');
  }

  function showError() {
    accountLoading.classList.add('hidden');
    accountContent.classList.add('hidden');
    accountError.classList.remove('hidden');
  }

  function loadAccount() {
    const token = getToken();
    if (!token) {
      showError();
      return;
    }

    Promise.all([
      fetch(API_BASE + '/api/auth/me', { headers: authHeaders() }).then((r) => r.json()),
      fetch(API_BASE + '/api/account/orders', { headers: authHeaders() }).then((r) => r.json()),
    ])
      .then(([meData, ordersData]) => {
        if (meData.error || !meData.user) {
          showError();
          return;
        }
        const user = meData.user;
        profileName.textContent = user.name || '—';
        profileEmail.textContent = user.email || '—';
        profilePhone.textContent = user.phone || '—';
        renderOrders(Array.isArray(ordersData) ? ordersData : []);
        showContent();
      })
      .catch(() => {
        showError();
      });
  }

  navLogout?.addEventListener('click', function (e) {
    e.preventDefault();
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem('idealdata_user');
    window.location.href = '/';
  });

  loadAccount();
})();
