(function () {
  const API_BASE = '';
  const AUTH_TOKEN_KEY = 'idealdata_token';
  const AUTH_USER_KEY = 'idealdata_user';

  const loginForm = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');
  const loginPanel = document.getElementById('loginPanel');
  const signupPanel = document.getElementById('signupPanel');
  const loginBtn = document.getElementById('loginBtn');
  const signupBtn = document.getElementById('signupBtn');
  const toast = document.getElementById('toast');
  const tabs = document.querySelectorAll('.auth-tab');

  function showToast(message, isError) {
    toast.textContent = message;
    toast.classList.toggle('error', !!isError);
    toast.classList.remove('hidden', 'show');
    toast.offsetHeight;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
  }

  function setTab(activeTab) {
    tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === activeTab));
    loginPanel.classList.toggle('active', activeTab === 'login');
    signupPanel.classList.toggle('active', activeTab === 'signup');
  }

  function saveAuth(token, user) {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  }

  function redirectAfterAuth() {
    const params = new URLSearchParams(window.location.search);
    const redirect = params.get('redirect');
    if (redirect === 'checkout') {
      window.location.href = '/?checkout=1';
    } else if (redirect === 'account') {
      window.location.href = '/account';
    } else {
      window.location.href = '/';
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => setTab(tab.dataset.tab));
  });

  loginForm?.addEventListener('submit', function (e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    if (!email || !password) {
      showToast('Please enter email and password', true);
      return;
    }
    loginBtn.disabled = true;
    loginBtn.textContent = 'Signing in…';
    fetch(API_BASE + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.token && data.user) {
          saveAuth(data.token, data.user);
          showToast('Welcome back!');
          redirectAfterAuth();
        } else {
          showToast(data.error || 'Sign in failed', true);
          loginBtn.disabled = false;
          loginBtn.textContent = 'Sign in';
        }
      })
      .catch(() => {
        showToast('Network error. Please try again.', true);
        loginBtn.disabled = false;
        loginBtn.textContent = 'Sign in';
      });
  });

  signupForm?.addEventListener('submit', function (e) {
    e.preventDefault();
    const name = document.getElementById('signupName').value.trim();
    const email = document.getElementById('signupEmail').value.trim().toLowerCase();
    const phone = document.getElementById('signupPhone').value.replace(/\s/g, '');
    const password = document.getElementById('signupPassword').value;
    if (!name || !email || !phone || !password) {
      showToast('Please fill in all fields', true);
      return;
    }
    if (password.length < 6) {
      showToast('Password must be at least 6 characters', true);
      return;
    }
    if (!/^0\d{9}$/.test(phone)) {
      showToast('Please enter a valid Ghana phone number (0XXXXXXXXX)', true);
      return;
    }
    signupBtn.disabled = true;
    signupBtn.textContent = 'Creating account…';
    fetch(API_BASE + '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, phone, password }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.token && data.user) {
          saveAuth(data.token, data.user);
          showToast('Account created! Welcome.');
          redirectAfterAuth();
        } else {
          showToast(data.error || 'Sign up failed', true);
          signupBtn.disabled = false;
          signupBtn.textContent = 'Create account';
        }
      })
      .catch(() => {
        showToast('Network error. Please try again.', true);
        signupBtn.disabled = false;
        signupBtn.textContent = 'Create account';
      });
  });

  const params = new URLSearchParams(window.location.search);
  if (params.get('tab') === 'signup') setTab('signup');

  if (localStorage.getItem('idealdata_token')) {
    redirectAfterAuth();
  }
})();
