(function () {
  const LOGIN_KEY = 'idealdata_admin_token';
  const loginScreen = document.getElementById('loginScreen');
  const dashboardScreen = document.getElementById('dashboardScreen');
  const loginForm = document.getElementById('loginForm');
  const adminPassword = document.getElementById('adminPassword');
  const loginError = document.getElementById('loginError');
  const logoutBtn = document.getElementById('logoutBtn');
  const adminOrdersList = document.getElementById('adminOrdersList');

  function getToken() {
    return localStorage.getItem(LOGIN_KEY);
  }

  function setToken(token) {
    if (token) localStorage.setItem(LOGIN_KEY, token);
    else localStorage.removeItem(LOGIN_KEY);
  }

  function showLogin() {
    loginScreen.classList.remove('hidden');
    dashboardScreen.classList.add('hidden');
  }

  function showDashboard() {
    loginScreen.classList.add('hidden');
    dashboardScreen.classList.remove('hidden');
    fetchOrders();
  }

  function formatDate(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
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

  function fetchOrders() {
    const token = getToken();
    if (!token) return;
    fetch('/api/orders', {
      headers: { Authorization: 'Bearer ' + token },
    })
      .then((r) => {
        if (r.status === 401) {
          setToken(null);
          showLogin();
          throw new Error('Session expired');
        }
        return r.json();
      })
      .then((orders) => {
        renderOrders(Array.isArray(orders) ? orders : []);
      })
      .catch((e) => {
        if (e.message !== 'Session expired') {
          adminOrdersList.innerHTML = '<p style="color: var(--text-muted)">Failed to load orders.</p>';
        }
      });
  }

  function updateOrderStatus(orderId, status) {
    const token = getToken();
    if (!token) return;
    fetch('/api/orders/' + encodeURIComponent(orderId), {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
      },
      body: JSON.stringify({ status }),
    })
      .then((r) => {
        if (r.status === 401) {
          setToken(null);
          showLogin();
          return;
        }
        return r.json();
      })
      .then((data) => {
        if (data) fetchOrders();
      })
      .catch(() => {});
  }

  function renderOrders(orders) {
    if (!orders.length) {
      adminOrdersList.innerHTML = '<p class="orders-empty" style="color: var(--text-muted); padding: 2rem 0;">No orders yet.</p>';
      return;
    }
    const statuses = [
      { value: 'pending_payment', label: 'Awaiting payment' },
      { value: 'pending', label: 'Processing' },
      { value: 'paid', label: 'Paid' },
      { value: 'completed', label: 'Completed' },
      { value: 'failed', label: 'Failed' },
    ];
    adminOrdersList.innerHTML = orders
      .map(
        (o) => `
      <article class="admin-order-card" data-order-id="${escapeHtml(o.orderId)}">
        <div class="admin-order-header">
          <div class="admin-order-meta">
            <span><strong>${escapeHtml(o.orderId)}</strong></span>
            <span>${formatDate(o.createdAt)}</span>
            <span>${escapeHtml(o.phone)}</span>
            ${o.email ? '<span>' + escapeHtml(o.email) + '</span>' : ''}
            <span class="order-status ${escapeHtml(o.status)}">${formatStatus(o.status)}</span>
          </div>
          <div class="admin-order-actions">
            <select data-order-id="${escapeHtml(o.orderId)}" aria-label="Change status">
              ${statuses.map((s) => `<option value="${s.value}" ${o.status === s.value ? 'selected' : ''}>${s.label}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-primary btn-sm" data-action="apply" data-order-id="${escapeHtml(o.orderId)}">Update</button>
          </div>
        </div>
        <div class="admin-order-body">
          <div class="admin-order-items">
            ${(o.items || []).map((i) => `${escapeHtml(i.name)} × ${i.quantity || 1}`).join(' · ')}
          </div>
          <div class="admin-order-total">Total: GHS ${(o.total || 0).toFixed(2)}</div>
        </div>
      </article>
    `
      )
      .join('');

    adminOrdersList.querySelectorAll('[data-action="apply"]').forEach((btn) => {
      btn.addEventListener('click', function () {
        const orderId = this.dataset.orderId;
        const select = adminOrdersList.querySelector(`select[data-order-id="${orderId}"]`);
        const status = select ? select.value : null;
        if (status) updateOrderStatus(orderId, status);
      });
    });
  }

  loginForm.addEventListener('submit', function (e) {
    e.preventDefault();
    loginError.classList.add('hidden');
    const password = adminPassword.value.trim();
    fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.token) {
          setToken(data.token);
          showDashboard();
        } else {
          loginError.textContent = data.error || 'Invalid password';
          loginError.classList.remove('hidden');
        }
      })
      .catch(() => {
        loginError.textContent = 'Network error. Try again.';
        loginError.classList.remove('hidden');
      });
  });

  logoutBtn.addEventListener('click', function () {
    setToken(null);
    showLogin();
    adminPassword.value = '';
  });

  if (getToken()) {
    showDashboard();
  } else {
    showLogin();
  }
})();
