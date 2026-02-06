require('dotenv').config();
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const nodemailer = require('nodemailer');
const { send } = require('process');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY || '';
const GMAIL_USER = process.env.GMAIL_USER;
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD;

const adminTokens = new Map();
const userTokens = new Map();

const bundlesPath = path.join(__dirname, 'data', 'bundles.json');
const ordersPath = path.join(__dirname, 'data', 'orders.json');
const usersPath = path.join(__dirname, 'data', 'users.json');

function getUsers() {
  try {
    const raw = fs.readFileSync(usersPath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveUsers(users) {
  fs.writeFileSync(usersPath, JSON.stringify(users, null, 2), 'utf8');
}

function requireUser(req, res, next) {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token || !userTokens.has(token)) {
    return res.status(401).json({ error: 'Please sign in to continue' });
  }
  req.userId = userTokens.get(token);
  next();
}

app.use(cors());

app.post('/payment/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!PAYSTACK_SECRET) return res.sendStatus(200);

  const signature = req.headers['x-paystack-signature'];
  const hash = crypto
    .createHmac('sha512', PAYSTACK_SECRET)
    .update(req.body)
    .digest('hex');

  if (hash !== signature) return res.sendStatus(200);

  const event = JSON.parse(req.body.toString());

  if (event.event === 'charge.success') {
    const ref = event.data.reference;
    const orders = getOrders();
    const idx = orders.findIndex(o => o.orderId === ref);

    if (idx !== -1) {
      orders[idx].status = 'paid';
      orders[idx].updatedAt = new Date().toISOString();
      saveOrders(orders);

      sendPaymentEmail(orders[idx], ref);
    }
  }

  res.sendStatus(200);
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function getBundles() {
  const raw = fs.readFileSync(bundlesPath, 'utf8');
  return JSON.parse(raw);
}

function getOrders() {
  try {
    const raw = fs.readFileSync(ordersPath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveOrders(orders) {
  fs.writeFileSync(ordersPath, JSON.stringify(orders, null, 2), 'utf8');
}

function getMailer() {
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) return null;
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
  });
}

function sendOrderEmail(order) {
  const transport = getMailer();
  if (!transport) return;
  const itemsText = (order.items || [])
    .map((i) => `• ${i.name} × ${i.quantity || 1} — GHS ${((i.price || 0) * (i.quantity || 1)).toFixed(2)}`)
    .join('\n');
  const html = `
    <h2>New Order: ${order.orderId}</h2>
    <p><strong>Status:</strong> ${order.status || 'pending_payment'}</p>
    <p><strong>Customer:</strong> ${order.name || '—'}</p>
    <p><strong>Phone:</strong> ${order.phone || '—'}</p>
    <p><strong>Email:</strong> ${order.email || '—'}</p>
    <p><strong>Items:</strong></p>
    <pre>${itemsText}</pre>
    <p><strong>Total:</strong> GHS ${(order.total || 0).toFixed(2)}</p>
    <p><strong>Date:</strong> ${order.createdAt || new Date().toISOString()}</p>
  `;
  transport.sendMail({
    from: GMAIL_USER,
    to: GMAIL_USER,
    subject: `[IdealDataHub] New Order ${order.orderId}`,
    html,
  }).catch((err) => console.error('Email send error:', err.message));
}

function sendPaymentEmail(order, paymentId) {
  const transport = getMailer();
  if (!transport) return;

  const itemsText = (order.items || [])
    .map(
      i =>
        `• ${i.name} × ${i.quantity || 1} — GHS ${(
          (i.price || 0) * (i.quantity || 1)
        ).toFixed(2)}`
    )
    .join('\n');

  const adminHtml = `
    <h2>💰 Payment Received</h2>
    <p><strong>Order ID:</strong> ${order.orderId}</p>
    <p><strong>Payment Ref:</strong> ${paymentId}</p>
    <p><strong>Customer:</strong> ${order.name}</p>
    <p><strong>Phone:</strong> ${order.phone}</p>
    <p><strong>Email:</strong> ${order.email}</p>
    <pre>${itemsText}</pre>
    <p><strong>Total:</strong> GHS ${order.total.toFixed(2)}</p>
  `;

  const customerHtml = `
    <h2>✅ Payment Successful</h2>
    <p>Hello ${order.name || 'Customer'},</p>
    <p>Your payment was successful.</p>

    <p><strong>Order ID:</strong> ${order.orderId}</p>
    <p><strong>Payment Reference:</strong> ${paymentId}</p>

    <pre>${itemsText}</pre>

    <p><strong>Total Paid:</strong> GHS ${order.total.toFixed(2)}</p>
    <p>Your data will be delivered shortly. Thank you for choosing IdealDataHub.</p>
  `;

  // Admin email
  safeSendMail(transport, {
    from: GMAIL_USER,
    to: GMAIL_USER,
    subject: `[IdealDataHub] Payment Received — ${order.orderId}`,
    html: adminHtml,
  });

  // Customer email
  if (order.email) {
    safeSendMail(transport, {
      from: GMAIL_USER,
      to: order.email,
      subject: `Payment Confirmation — ${order.orderId}`,
      html: customerHtml,
    });
  }
}


function generateToken() {
  return 'tk_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token || !adminTokens.has(token)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

function optionalUser(req, res, next) {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (token && userTokens.has(token)) {
    req.userId = userTokens.get(token);
  }
  next();
}

app.get('/api/bundles', (req, res) => {
  try {
    let bundles = getBundles();
    const { carrier, validity } = req.query;
    if (carrier) bundles = bundles.filter(b => b.carrier === carrier);
    if (validity) bundles = bundles.filter(b => b.validity.toLowerCase().includes(validity.toLowerCase()));
    res.json(bundles);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load bundles' });
  }
});

app.get('/api/carriers', (_req, res) => {
  res.json(['MTN', 'AirtelTigo', 'Telecel']);
});

app.post('/api/order', optionalUser, (req, res) => {
  const { items, phone, email, name } = req.body;
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Cart is empty' });
  }
  const phoneClean = (phone || '').replace(/\s/g, '');
  if (!phoneClean || !/^0\d{9}$/.test(phoneClean)) {
    return res.status(400).json({ error: 'Valid Ghana phone number (0XXXXXXXXX) required' });
  }

  const bundles = getBundles();
  const byId = Object.fromEntries(bundles.map(b => [b.id, b]));
  let total = 0;
  const orderItems = [];

  for (const { id, quantity = 1 } of items) {
    const b = byId[id];
    if (!b) continue;
    const q = Math.max(1, Math.floor(quantity));
    orderItems.push({ ...b, quantity: q });
    total += b.price * q;
  }

  if (orderItems.length === 0) {
    return res.status(400).json({ error: 'No valid bundles in cart' });
  }

  const orderId = 'ORD-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  const order = {
    orderId,
    items: orderItems,
    total: Math.round(total * 100) / 100,
    currency: 'GHS',
    phone: phoneClean,
    email: email || null,
    name: name || null,
    status: 'pending_payment',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (req.userId) order.userId = req.userId;

  const orders = getOrders();
  orders.push(order);
  saveOrders(orders);

  sendOrderEmail(order);

  res.status(201).json({
    success: true,
    message: 'Order created. Proceed to payment.',
    order,
  });
});

// safe email sender
async function safeSendMail(transport, options) {
  try {
    await transport.sendMail(options);
    console.log('✅ Email sent:', options.subject);
  } catch (err) {
    console.error('❌ Email failed:', err.message);
  }
}

app.get('/api/orders', (req, res) => {
  const { phone } = req.query;
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const isAdmin = token && adminTokens.has(token);

  const orders = getOrders();

  if (isAdmin) {
    return res.json(orders.slice().reverse());
  }

  if (!phone || !/^0\d{9}$/.test(String(phone).replace(/\s/g, ''))) {
    return res.status(400).json({ error: 'Phone number required to view orders' });
  }
  const phoneClean = String(phone).replace(/\s/g, '');
  const userOrders = orders.filter(o => o.phone === phoneClean);
  res.json(userOrders.slice().reverse());
});

app.get('/api/account/orders', requireUser, (req, res) => {
  const userId = req.userId;
  const users = getUsers();
  const user = users.find(u => u.id === userId);
  if (!user) return res.status(401).json({ error: 'User not found' });
  const orders = getOrders();
  const userOrders = orders.filter(o => o.userId === userId || o.phone === user.phone);
  res.json(userOrders.slice().reverse());
});

app.get('/api/orders/:id', (req, res) => {
  const orders = getOrders();
  const order = orders.find(o => o.orderId === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
});

app.patch('/api/orders/:id', requireAdmin, (req, res) => {
  const { status } = req.body;
  const valid = ['pending_payment', 'pending', 'paid', 'completed', 'failed'];
  if (!status || !valid.includes(status)) {
    return res.status(400).json({ error: 'Invalid status. Use: ' + valid.join(', ') });
  }
  const orders = getOrders();
  const idx = orders.findIndex(o => o.orderId === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Order not found' });
  orders[idx].status = status;
  orders[idx].updatedAt = new Date().toISOString();
  saveOrders(orders);
  res.json(orders[idx]);
});

app.post('/api/admin/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Invalid password' });
  }
  const token = generateToken();
  adminTokens.set(token, Date.now());
  res.json({ token });
});
app.post('/api/auth/signup', (req, res) => {
  const { email, password, name, phone } = req.body || {};
  if (!email || !password || !name || !phone) {
    return res.status(400).json({ error: 'Email, password, name and phone are required' });
  }
  const emailClean = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) {
    return res.status(400).json({ error: 'Invalid email address' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  const phoneClean = String(phone).replace(/\s/g, '');
  if (!/^0\d{9}$/.test(phoneClean)) {
    return res.status(400).json({ error: 'Valid Ghana phone number (0XXXXXXXXX) required' });
  }
  const users = getUsers();
  if (users.some(u => u.email.toLowerCase() === emailClean)) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }
  if (users.some(u => u.phone === phoneClean)) {
    return res.status(409).json({ error: 'An account with this phone number already exists' });
  }
  const userId = 'usr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
  const user = {
    id: userId,
    email: emailClean,
    password: password,
    name: String(name).trim(),
    phone: phoneClean,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  saveUsers(users);
  const token = generateToken();
  userTokens.set(token, userId);
  res.status(201).json({
    token,
    user: { id: user.id, email: user.email, name: user.name, phone: user.phone },
  });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const emailClean = String(email).trim().toLowerCase();
  const users = getUsers();
  const user = users.find(u => u.email.toLowerCase() === emailClean);
  if (!user || user.password !== password) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const token = generateToken();
  userTokens.set(token, user.id);
  res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, phone: user.phone },
  });
});

app.get('/api/auth/me', (req, res) => {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token || !userTokens.has(token)) {
    return res.status(401).json({ error: 'Not signed in' });
  }
  const userId = userTokens.get(token);
  const users = getUsers();
  const user = users.find(u => u.id === userId);
  if (!user) return res.status(401).json({ error: 'User not found' });
  res.json({ user: { id: user.id, email: user.email, name: user.name, phone: user.phone } });
});

app.post('/api/contact', (req, res) => {
  const { name, email, message } = req.body || {};
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email and message are required' });
  }
  const transport = getMailer();
  if (!transport) {
    return res.status(503).json({ error: 'Contact form is not configured. Please try again later.' });
  }
  const html = `
    <h2>Contact form — IdealData</h2>
    <p><strong>From:</strong> ${String(name).trim()}</p>
    <p><strong>Email:</strong> ${String(email).trim()}</p>
    <p><strong>Message:</strong></p>
    <pre>${String(message).trim()}</pre>
  `;
  transport
    .sendMail({
      from: GMAIL_USER,
      to: GMAIL_USER,
      replyTo: String(email).trim(),
      subject: `[IdealData] Contact from ${String(name).trim()}`,
      html,
    })
    .then(() => res.json({ success: true }))
    .catch((err) => {
      console.error('Contact email error:', err.message);
      res.status(500).json({ error: 'Could not send message. Please try again.' });
    });
});

app.post('/api/payment/initialize', (req, res) => {
  const { orderId, email, amount } = req.body;
  if (!orderId || !amount || amount <= 0) {
    return res.status(400).json({ error: 'orderId and amount required' });
  }
  if (!PAYSTACK_SECRET) {
    return res.status(503).json({ error: 'Payment not configured. Set PAYSTACK_SECRET_KEY.' });
  }

  const orders = getOrders();
  const order = orders.find(o => o.orderId === orderId);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (order.status !== 'pending_payment') {
    return res.status(400).json({ error: 'Order already processed' });
  }

  let baseUrl = req.headers.origin || req.headers.referer;
  try { baseUrl = baseUrl ? new URL(baseUrl).origin : null; } catch (_) { baseUrl = null; }
  if (!baseUrl) baseUrl = `http://localhost:${PORT}`;
  const callbackUrl = `${baseUrl}/payment/callback`;

  const payload = {
    email: email || order.email || `customer-${order.phone}@idealdata.gh`,
    amount: Math.round(Number(amount) * 100),
    currency: 'GHS',
    reference: orderId,
    callback_url: callbackUrl,
    channels: ['card', 'mobile_money', 'bank'],
    metadata: { orderId, phone: order.phone },
  };

  fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${PAYSTACK_SECRET}`,
    },
    body: JSON.stringify(payload),
  })
    .then(r => r.json())
    .then(data => {
      if (!data.status) {
        return res.status(400).json({ error: data.message || 'Paystack error' });
      }
      res.json({ authorization_url: data.data.authorization_url, access_code: data.data.access_code });
    })
    .catch(err => {
      console.error('Paystack init error', err);
      res.status(502).json({ error: 'Payment service error' });
    });
});

app.get('/payment/callback', async (req, res) => {
  const ref = req.query.reference;
  if (!ref || !PAYSTACK_SECRET) {
    return res.redirect('/orders?payment=error');
  }

  try {
    const r = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(ref)}`,
      {
        headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` },
      }
    );

    const payload = await r.json();
    const tx = payload?.data;

    const orders = getOrders();
    const idx = orders.findIndex(o => o.orderId === ref);

    if (idx !== -1 && tx) {
      if (tx.status === 'success') {
        orders[idx].status = 'paid';
        orders[idx].paymentReference = tx.reference;
        orders[idx].updatedAt = new Date().toISOString();
        saveOrders(orders);
        sendOrderEmail(orders[idx]);
        // sendPaymentEmail(orders[idx], tx.reference);
      } else if (['pending', 'ongoing', 'processing'].includes(tx.status)) {
        orders[idx].status = 'pending';
        orders[idx].updatedAt = new Date().toISOString();
        saveOrders(orders);
      } else {
        orders[idx].status = 'failed';
        orders[idx].updatedAt = new Date().toISOString();
        saveOrders(orders);
      }
    }

    if (tx?.status === 'success') {
      return res.redirect(`/orders?payment=success&order=${ref}`);
    }

    if (['pending', 'ongoing', 'processing'].includes(tx?.status)) {
      return res.redirect(`/orders?payment=processing&order=${ref}`);
    }

    return res.redirect(`/orders?payment=failed&order=${ref}`);

  } catch (err) {
    console.error('Verify error:', err);
    res.redirect('/orders?payment=error');
  }
});



app.get('/orders', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'orders.html'));
});
app.get('/auth', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'auth.html'));
});
app.get('/account', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'account.html'));
});
app.get('/contact', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'contact.html'));
});
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'admin.html'));
});

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`IdealData server at http://localhost:${PORT}`);
  
});
