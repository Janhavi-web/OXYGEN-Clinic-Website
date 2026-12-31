const OFFLINE_EMERGENCY_KEY = 'oxygen_offline_emergency_v1';

const state = {
  role: 'patient',
  tab: 'home',
  privacyMask: false,
  selectedSlotId: null,
  selectedServiceId: null,
  selectedEmergencyId: null,
  editingItem: null, // { collection, id }
  bookingFeedback: null, // { type: 'success'|'error', text, fields?: {} }
  bookingDraft: null,
  contactFeedback: null, // { type: 'success'|'error', text, fields?: {} }
  contactDraft: null,
  counselingFeedback: null,
  protocolFeedback: null,
  data: null,
};

const ROLE_TABS = {
  doctor: [
    { id: 'overview', label: 'Overview & Schedule' },
    { id: 'medicines', label: 'Medicines' },
    { id: 'diseases', label: 'Diseases' },
    { id: 'fees', label: 'Fees' },
    { id: 'emergencies', label: 'Emergency Protocols' },
    { id: 'inquiries', label: 'Patient Inquiries' },
  ],
  patient: [
    { id: 'home', label: 'Home' },
    { id: 'booking', label: 'Book Visit' },
    { id: 'payments', label: 'Pay via QR' },
    { id: 'emergency', label: 'Emergency Guide', emergency: true },
    { id: 'counseling', label: 'Opt-In Counseling' },
    { id: 'contact', label: 'Contact Clinic' },
  ],
  admin: [
    { id: 'admin-overview', label: 'Service & Billing Overview' },
  ],
};

// Unified metadata drives Doctor CRUD forms and lists without duplicated logic.
const PROTOCOL_CONFIG = {
  medicines: {
    title: 'Homeopathic Medicines',
    singular: 'Medicine',
    fields: [
      { key: 'name', label: 'Remedy Name & Potency', placeholder: 'e.g. Arsenicum Album 30C', required: true },
      { key: 'dosage', label: 'Dosage', placeholder: 'e.g. 4 globules twice daily', required: true },
      { key: 'timing', label: 'Schedule Time(s)', placeholder: 'e.g. 08:00, 20:00', required: true },
      { key: 'category', label: 'Category', placeholder: 'e.g. Immunity & Respiratory' },
      { key: 'instructions', label: 'Patient Instructions', type: 'textarea', placeholder: 'Dissolve under tongue 15 mins before meals.' },
    ],
  },
  diseases: {
    title: 'Disease & Homeopathic Care Guides',
    singular: 'Disease Guide',
    fields: [
      { key: 'title', label: 'Condition Name', placeholder: 'e.g. Allergic Rhinitis', required: true },
      { key: 'summary', label: 'Plain-Language Care Summary', type: 'textarea', placeholder: 'Clear daily steps for the patient', required: true },
      { key: 'warningSigns', label: 'When to Contact Doctor', placeholder: 'e.g. Persistent wheezing or high fever' },
    ],
  },
  fees: {
    title: 'Consultation Fee Schedule (INR)',
    singular: 'Fee Item',
    fields: [
      { key: 'service', label: 'Service Name', placeholder: 'e.g. Follow-Up Visit', required: true },
      { key: 'amount', label: 'Fee Amount (₹ INR)', type: 'number', placeholder: '300', required: true },
      { key: 'description', label: 'Description', placeholder: 'Remedy review and potency adjustment' },
    ],
  },
  emergencies: {
    title: 'Emergency Response Protocols',
    singular: 'Emergency Protocol',
    fields: [
      { key: 'condition', label: 'Critical Situation', placeholder: 'e.g. Sudden Dizziness', required: true },
      { key: 'severity', label: 'Severity Level', type: 'select', options: ['Urgent', 'Critical'] },
      { key: 'steps', label: 'Step-by-Step Instructions (one per line)', type: 'textarea', placeholder: 'Sit or lie down flat.\nCall emergency line if symptoms continue.', required: true },
    ],
  },
};

function formatINR(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeTel(phone) {
  return String(phone || '').replace(/[^\d+]/g, '');
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function isValidPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function showToast(message) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3400);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const text = await res.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { error: 'Unexpected server response' };
  }
  if (!res.ok) throw new Error(payload.error || 'Request failed');
  return payload;
}

function updateSyncBadge(online) {
  const badge = document.getElementById('syncStatus');
  if (!badge) return;
  badge.classList.toggle('offline', !online);
  badge.innerHTML = `<span class="sync-dot" aria-hidden="true"></span> ${online ? 'Live' : 'Offline'}`;
}

async function loadState() {
  try {
    state.data = await api(`/api/state?role=${encodeURIComponent(state.role)}`);
    updateSyncBadge(true);
    if (state.data.emergencies) {
      localStorage.setItem(
        OFFLINE_EMERGENCY_KEY,
        JSON.stringify({
          clinic: state.data.clinic,
          emergencies: state.data.emergencies,
        })
      );
    }
    render();
  } catch (err) {
    updateSyncBadge(false);
    const cached = localStorage.getItem(OFFLINE_EMERGENCY_KEY);
    if (cached && state.role === 'patient') {
      const parsed = JSON.parse(cached);
      state.data = {
        clinic: parsed.clinic,
        emergencies: parsed.emergencies,
        notifications: [],
        reminders: [],
        appointments: [],
        medicines: [],
        diseases: [],
        fees: [],
        slots: [],
        contactMessages: [],
        patient: { name: 'Patient', counselingOptIn: false },
      };
      state.tab = 'emergency';
      render();
      showToast('Offline mode: Emergency Guide loaded from device cache.');
    } else {
      showToast(err.message);
    }
  }
}

function syncHash(role, tab) {
  const targetHash = `#${role}/${tab}`;
  if (window.location.hash !== targetHash) {
    history.replaceState(null, '', targetHash);
  }
}

function applyRouteFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  if (!raw) return;
  const [role, tab] = raw.split('/');
  if (!ROLE_TABS[role]) return;
  state.role = role;
  const validTab = ROLE_TABS[role].find((t) => t.id === tab);
  state.tab = validTab ? validTab.id : ROLE_TABS[role][0].id;
  document.querySelectorAll('.role-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.role === state.role);
  });
}

function navigate(role, tab, shouldScroll = true) {
  const roleChanged = role !== state.role;
  state.role = ROLE_TABS[role] ? role : 'patient';
  const tabs = ROLE_TABS[state.role];
  state.tab = tabs.some((t) => t.id === tab) ? tab : tabs[0].id;
  state.editingItem = null;
  state.protocolFeedback = null;
  document.querySelectorAll('.role-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.role === state.role);
  });
  syncHash(state.role, state.tab);
  if (shouldScroll) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (roleChanged) {
    loadState();
  } else {
    render();
  }
}

function setRole(role) {
  navigate(role, ROLE_TABS[role]?.[0]?.id);
}

function setTab(tabId) {
  navigate(state.role, tabId);
}

function buildQrSvg(payloadText) {
  const size = 21;
  const cells = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (ox, oy) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const border = x === 0 || x === 6 || y === 0 || y === 6;
        const inner = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        cells[oy + y][ox + x] = border || inner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);

  let seed = 2166136261;
  for (let i = 0; i < payloadText.length; i++) {
    seed ^= payloadText.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inTopLeft = x < 8 && y < 8;
      const inTopRight = x >= size - 8 && y < 8;
      const inBottomLeft = x < 8 && y >= size - 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      seed = Math.imul(seed ^ (x * 31 + y * 17), 16777619);
      cells[y][x] = (seed >>> 28) % 2 === 0;
    }
  }

  const rects = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (cells[y][x]) {
        rects.push(`<rect x="${x + 2}" y="${y + 2}" width="1" height="1" fill="#0f172a"/>`);
      }
    }
  }
  return `<svg viewBox="0 0 ${size + 4} ${size + 4}" width="164" height="164" role="img" aria-label="UPI Payment QR Code" style="background:#fff;border-radius:10px;border:1px solid #dce5ef">${rects.join('')}</svg>`;
}

function renderNotifications() {
  const list = document.getElementById('notifList');
  const badge = document.getElementById('notifBadge');
  const notifs = state.data?.notifications || [];
  const unread = notifs.filter((n) => !n.read).length;

  badge.textContent = unread;
  badge.classList.toggle('hidden', unread === 0);

  if (!notifs.length) {
    list.innerHTML = '<li class="notif-item">No alerts right now.</li>';
    return;
  }

  list.innerHTML = notifs
    .map(
      (n) => `
      <li class="notif-item ${n.read ? '' : 'unread'}">
        ${escapeHtml(n.message)}
        <span class="notif-time">${new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
      </li>`
    )
    .join('');
}

function renderClinicChrome() {
  const clinic = state.data.clinic;
  if (!clinic) return;
  document.getElementById('clinicName').textContent = clinic.name;
  const footerName = document.getElementById('footerClinicName');
  const footerAddress = document.getElementById('footerClinicAddress');
  const footerPhone = document.getElementById('footerPhoneLink');
  const footerEmail = document.getElementById('footerEmailLink');

  if (footerName) footerName.textContent = clinic.name;
  if (footerAddress) footerAddress.textContent = `${clinic.address || ''} · ${clinic.hours || ''}`;
  if (footerPhone) {
    footerPhone.textContent = `Call ${clinic.urgentLine}`;
    footerPhone.href = `tel:${sanitizeTel(clinic.urgentLine)}`;
  }
  if (footerEmail && clinic.email) {
    footerEmail.textContent = clinic.email;
    footerEmail.href = `mailto:${clinic.email}`;
  }
}

function renderPrivacyBanner() {
  const banner = document.getElementById('privacyBanner');
  if (state.role === 'doctor') {
    banner.innerHTML = `
      <div><strong>Doctor Control Mode:</strong> Edits to homeopathic remedies, diseases, fees, and emergency protocols sync immediately to patients.</div>
      <span class="pill pill-teal">${escapeHtml(state.data.clinic.doctorName)}</span>`;
  } else if (state.role === 'admin') {
    banner.innerHTML = `
      <div><strong>Administrator Privacy Boundary:</strong> Operational billing &amp; scheduling only. Private counseling notes and clinical edits are restricted.</div>
      <span class="pill">Read-Only Oversight</span>`;
  } else {
    banner.innerHTML = `
      <div><strong>Patient Care Hub (${escapeHtml(state.data.patient.name)}):</strong> Lock-screen alerts mask remedy names unless unlocked.</div>
      <button type="button" class="btn btn-sm" id="togglePrivacyMask">${state.privacyMask ? 'Show Remedy Names' : 'Preview Lock-Screen Mask'}</button>`;
    document.getElementById('togglePrivacyMask').onclick = () => {
      state.privacyMask = !state.privacyMask;
      render();
    };
  }
}

function renderSubnav() {
  const subnav = document.getElementById('subnav');
  const inquiryCount =
    state.role === 'doctor'
      ? (state.data.contactMessages || []).filter((m) => m.status !== 'Resolved').length
      : 0;

  subnav.innerHTML = ROLE_TABS[state.role]
    .map((t) => {
      const badge = t.id === 'inquiries' && inquiryCount > 0 ? ` (${inquiryCount})` : '';
      return `
      <button type="button" class="subnav-btn ${t.emergency ? 'emergency-tab' : ''} ${state.tab === t.id ? 'active' : ''}" data-tab="${t.id}">
        ${escapeHtml(t.label)}${badge}
      </button>`;
    })
    .join('');

  subnav.querySelectorAll('.subnav-btn').forEach((btn) => {
    btn.onclick = () => setTab(btn.dataset.tab);
  });
}

function renderDoctorOverview() {
  const { appointments, notifications, fees, emergencies, slots } = state.data;
  const activeApts = appointments.filter((a) => a.status !== 'Cancelled');
  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Today's Appointments</h2>
          <span class="pill pill-teal">${activeApts.length} Active</span>
        </div>
        <div class="list-stack">
          ${appointments
            .map(
              (a) => `
            <div class="item-row">
              <div>
                <h4>${escapeHtml(a.patientName)} — ${escapeHtml(a.serviceName)}</h4>
                <p>${escapeHtml(a.date)} at ${escapeHtml(a.time)} · Fee: ${formatINR(a.feeAmount)}</p>
                ${a.patientPhone ? `<p><a class="contact-link" href="tel:${escapeHtml(sanitizeTel(a.patientPhone))}">${escapeHtml(a.patientPhone)}</a>${a.patientEmail ? ` · <a class="contact-link" href="mailto:${escapeHtml(a.patientEmail)}">${escapeHtml(a.patientEmail)}</a>` : ''}</p>` : ''}
                ${a.notes ? `<p>Note: ${escapeHtml(a.notes)}</p>` : ''}
              </div>
              <div class="row-actions">
                <span class="pill ${a.status === 'Cancelled' ? 'pill-danger' : 'pill-teal'}">${escapeHtml(a.status)}</span>
                <span class="pill ${a.paymentStatus === 'Paid' ? 'pill-success' : 'pill-warn'}">${escapeHtml(a.paymentStatus)}</span>
              </div>
            </div>`
            )
            .join('') || '<p class="muted">No appointments scheduled.</p>'}
        </div>

        <div class="card-head" style="margin-top:20px;">
          <h3 class="card-title" style="font-size:15px;">Clinic Slot Availability</h3>
          <span class="muted">Tap to open or block</span>
        </div>
        <div class="slot-grid">
          ${slots
            .map(
              (s) => `
            <button type="button" class="slot-card ${s.available ? 'selected' : ''}" data-toggle-slot="${s.id}">
              <strong>${escapeHtml(s.date)}</strong><br/>
              <span class="muted">${escapeHtml(s.time)} · ${s.available ? 'Open' : 'Blocked/Booked'}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Quick Clinic Summary &amp; Alerts</h2>
          <span class="pill">${notifications.length} Alerts</span>
        </div>
        <div class="list-stack" style="margin-bottom:14px;">
          <div class="item-row">
            <div>
              <h4>Active Fee Items</h4>
              <p>${fees.map((f) => `${escapeHtml(f.service)} (₹${f.amount})`).join(' · ')}</p>
            </div>
            <button type="button" class="btn btn-sm" data-nav-tab="fees">Edit Fees</button>
          </div>
          <div class="item-row">
            <div>
              <h4>Emergency Protocols Published</h4>
              <p>${emergencies.length} condition guides synced for offline patient access.</p>
            </div>
            <button type="button" class="btn btn-sm" data-nav-tab="emergencies">Edit Guides</button>
          </div>
        </div>
        <div class="list-stack">
          ${notifications.slice(0, 4).map((n) => `<div class="notif-item ${n.read ? '' : 'unread'}">${escapeHtml(n.message)}</div>`).join('') || '<p class="muted">No recent alerts.</p>'}
        </div>
      </div>
    </div>`;
}

function renderDoctorInquiries() {
  const inquiries = state.data.contactMessages || [];
  return `
    <div class="card">
      <div class="card-head">
        <h2 class="card-title">Patient Contact Inquiries</h2>
        <span class="pill pill-teal">${inquiries.filter((i) => i.status !== 'Resolved').length} Open</span>
      </div>
      <div class="list-stack">
        ${
          inquiries.length
            ? inquiries
                .map(
                  (m) => `
              <div class="item-row">
                <div>
                  <h4>${escapeHtml(m.subject)} — ${escapeHtml(m.name)}</h4>
                  <p>${escapeHtml(m.message)}</p>
                  <p style="margin-top:6px;">
                    <a class="contact-link" href="tel:${escapeHtml(sanitizeTel(m.phone))}">${escapeHtml(m.phone)}</a> ·
                    <a class="contact-link" href="mailto:${escapeHtml(m.email)}">${escapeHtml(m.email)}</a> ·
                    <span>${new Date(m.createdAt).toLocaleString()}</span>
                  </p>
                </div>
                <div class="row-actions">
                  <span class="pill ${m.status === 'Resolved' ? 'pill-success' : 'pill-warn'}">${escapeHtml(m.status)}</span>
                  ${m.status !== 'Resolved' ? `<button type="button" class="btn btn-sm btn-primary" data-resolve-inquiry="${m.id}">Mark Resolved</button>` : ''}
                </div>
              </div>`
                )
                .join('')
            : '<p class="muted">No patient inquiries received yet. Messages sent from the Patient Contact form appear here.</p>'
        }
      </div>
    </div>`;
}

function renderDoctorCrud(collection) {
  const config = PROTOCOL_CONFIG[collection];
  const items = state.data[collection] || [];
  const editing = state.editingItem?.collection === collection
    ? items.find((i) => i.id === state.editingItem.id)
    : null;

  const formHtml = config.fields
    .map((f) => {
      let val = editing ? editing[f.key] : '';
      if (f.key === 'steps' && Array.isArray(val)) val = val.join('\n');

      if (f.type === 'textarea') {
        return `<label>${escapeHtml(f.label)}<textarea name="${f.key}" rows="3" placeholder="${escapeHtml(f.placeholder || '')}" ${f.required ? 'required' : ''}>${escapeHtml(val)}</textarea></label>`;
      }
      if (f.type === 'select') {
        return `<label>${escapeHtml(f.label)}<select name="${f.key}">${f.options.map((opt) => `<option value="${opt}" ${val === opt ? 'selected' : ''}>${opt}</option>`).join('')}</select></label>`;
      }
      return `<label>${escapeHtml(f.label)}<input type="${f.type || 'text'}" name="${f.key}" value="${escapeHtml(val)}" placeholder="${escapeHtml(f.placeholder || '')}" ${f.type === 'number' ? 'min="1" step="1"' : ''} ${f.required ? 'required' : ''} /></label>`;
    })
    .join('');

  const listHtml = items
    .map((item) => {
      let title = item.name || item.title || item.service || item.condition;
      let subtitle = '';
      if (collection === 'medicines') subtitle = `${item.dosage} · Time: ${item.timing} · ${item.instructions || ''}`;
      if (collection === 'diseases') subtitle = `${item.summary} Warning: ${item.warningSigns || 'N/A'}`;
      if (collection === 'fees') subtitle = `${formatINR(item.amount)} — ${item.description || ''}`;
      if (collection === 'emergencies') subtitle = `[${item.severity}] ${(item.steps || []).length} action steps`;

      return `
        <div class="item-row">
          <div>
            <h4>${escapeHtml(title)}</h4>
            <p>${escapeHtml(subtitle)}</p>
          </div>
          <div class="row-actions">
            <button type="button" class="btn btn-sm" data-edit="${item.id}">Edit</button>
            <button type="button" class="btn btn-sm" data-delete="${item.id}">Delete</button>
          </div>
        </div>`;
    })
    .join('');

  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">${escapeHtml(config.title)}</h2>
          <span class="pill pill-teal">${items.length} Saved</span>
        </div>
        <div class="list-stack">${listHtml || '<p class="muted">No items yet.</p>'}</div>
      </div>

      <div class="card">
        <div class="card-head">
          <h2 class="card-title">${editing ? `Edit ${config.singular}` : `Add ${config.singular}`}</h2>
          ${editing ? '<button type="button" class="link-btn" id="cancelEditBtn">Cancel Edit</button>' : ''}
        </div>
        ${state.protocolFeedback ? `<div class="form-alert ${state.protocolFeedback.type}" style="margin-bottom:12px;">${escapeHtml(state.protocolFeedback.text)}</div>` : ''}
        <form id="protocolForm" class="form-grid" novalidate>
          ${formHtml}
          <button type="submit" class="btn btn-primary">${editing ? 'Save & Sync Changes' : `Add ${config.singular}`}</button>
        </form>
      </div>
    </div>`;
}

function bindDoctorEvents() {
  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    btn.onclick = () => setTab(btn.dataset.navTab);
  });

  document.querySelectorAll('[data-toggle-slot]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/slots/${btn.dataset.toggleSlot}/toggle`, { method: 'POST', body: '{}' });
        showToast('Slot availability updated.');
        loadState();
      } catch (err) {
        showToast(err.message);
      }
    };
  });

  document.querySelectorAll('[data-resolve-inquiry]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/contact/${btn.dataset.resolveInquiry}/resolve`, { method: 'POST', body: '{}' });
        showToast('Inquiry marked resolved.');
        loadState();
      } catch (err) {
        showToast(err.message);
      }
    };
  });
}

function bindDoctorCrudEvents(collection) {
  const form = document.getElementById('protocolForm');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const payload = {};
      for (const field of PROTOCOL_CONFIG[collection].fields) {
        let value = String(fd.get(field.key) || '').trim();
        if (field.required && !value) {
          state.protocolFeedback = { type: 'error', text: `${field.label} is required.` };
          render();
          return;
        }
        if (field.type === 'number') {
          value = Number(value);
          if (!Number.isFinite(value) || value <= 0) {
            state.protocolFeedback = { type: 'error', text: `${field.label} must be greater than 0.` };
            render();
            return;
          }
        }
        if (field.key === 'steps') {
          value = value.split('\n').map((s) => s.trim()).filter(Boolean);
          if (!value.length) {
            state.protocolFeedback = { type: 'error', text: 'Please add at least one action step.' };
            render();
            return;
          }
        }
        payload[field.key] = value;
      }

      try {
        const isEditing = state.editingItem?.collection === collection;
        const endpoint = isEditing
          ? `/api/protocols/${collection}/${state.editingItem.id}`
          : `/api/protocols/${collection}`;
        await api(endpoint, { method: isEditing ? 'PUT' : 'POST', body: JSON.stringify(payload) });
        state.editingItem = null;
        state.protocolFeedback = { type: 'success', text: `${PROTOCOL_CONFIG[collection].singular} saved & synced to patients.` };
        showToast(`${PROTOCOL_CONFIG[collection].singular} synced to patients.`);
        loadState();
      } catch (err) {
        state.protocolFeedback = { type: 'error', text: err.message };
        render();
      }
    };
  }

  const cancelBtn = document.getElementById('cancelEditBtn');
  if (cancelBtn) {
    cancelBtn.onclick = () => {
      state.editingItem = null;
      state.protocolFeedback = null;
      render();
    };
  }

  document.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.onclick = () => {
      state.editingItem = { collection, id: btn.dataset.edit };
      state.protocolFeedback = null;
      render();
    };
  });

  document.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/protocols/${collection}/${btn.dataset.delete}`, { method: 'DELETE' });
        showToast('Item removed.');
        loadState();
      } catch (err) {
        showToast(err.message);
      }
    };
  });
}

function renderPatientHome() {
  const { reminders, appointments, diseases, medicines } = state.data;
  const upcoming = appointments.find((a) => a.status === 'Confirmed');

  return `
    <div class="grid-2">
      <div class="list-stack">
        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Medication Schedule</h2>
            <span class="pill pill-teal">${reminders.length} Daily</span>
          </div>
          <div class="list-stack">
            ${reminders
              .map(
                (r) => `
              <div class="item-row">
                <div>
                  <h4>${state.privacyMask ? 'Scheduled Remedy (Locked)' : escapeHtml(r.medicineName)}</h4>
                  <p>${state.privacyMask ? 'Unlock app to view dosage details' : `${escapeHtml(r.dosage)} · Due at ${escapeHtml(r.scheduledTime)}`}</p>
                </div>
                <div class="row-actions">
                  ${
                    r.status === 'taken'
                      ? `<span class="pill pill-success">Taken</span>
                         <button type="button" class="btn btn-sm" data-rem="${r.id}" data-status="pending">Undo</button>`
                      : `<button type="button" class="btn btn-primary btn-sm" data-rem="${r.id}" data-status="taken">Taken</button>
                         <button type="button" class="btn btn-sm" data-rem="${r.id}" data-status="snoozed">${r.status === 'snoozed' ? 'Snoozed' : 'Snooze'}</button>`
                  }
                </div>
              </div>`
              )
              .join('') || '<p class="muted">No active reminders.</p>'}
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Prescribed Homeopathic Remedies</h2>
            <span class="pill">${(medicines || []).length} Active</span>
          </div>
          <div class="list-stack">
            ${(medicines || [])
              .map(
                (m) => `
              <div class="item-row">
                <div>
                  <h4>${state.privacyMask ? 'Protected Remedy' : escapeHtml(m.name)}</h4>
                  <p>${state.privacyMask ? 'Mask active' : `${escapeHtml(m.dosage)} · ${escapeHtml(m.instructions || '')}`}</p>
                </div>
                <span class="pill pill-teal">${escapeHtml(m.category || 'Homeopathy')}</span>
              </div>`
              )
              .join('') || '<p class="muted">No remedies prescribed yet.</p>'}
          </div>
        </div>
      </div>

      <div class="list-stack">
        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Upcoming Appointment</h2>
            <button type="button" class="btn btn-sm btn-primary" data-nav-tab="booking">Book New</button>
          </div>
          ${
            upcoming
              ? `<div class="item-row">
                  <div>
                    <h4>${escapeHtml(upcoming.serviceName)}</h4>
                    <p>${escapeHtml(upcoming.date)} at ${escapeHtml(upcoming.time)} · ${escapeHtml(state.data.clinic.doctorName)}</p>
                  </div>
                  <div class="row-actions">
                    ${upcoming.paymentStatus === 'Pending' ? `<button type="button" class="btn btn-primary btn-sm" data-nav-tab="payments">Pay ₹${upcoming.feeAmount}</button>` : '<span class="pill pill-success">Paid</span>'}
                    <button type="button" class="btn btn-sm" data-reschedule-apt="${upcoming.id}">Reschedule</button>
                    <button type="button" class="btn btn-sm" data-cancel-apt="${upcoming.id}">Cancel</button>
                  </div>
                </div>`
              : '<p class="muted">No upcoming visit booked. Tap Book New to choose a slot.</p>'
          }
        </div>

        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Doctor Care Guides</h2>
            <span class="pill">Updated by Doctor</span>
          </div>
          <div class="list-stack">
            ${diseases
              .map(
                (d) => `
              <div class="item-row">
                <div>
                  <h4>${escapeHtml(d.title)}</h4>
                  <p>${escapeHtml(d.summary)}</p>
                  ${d.warningSigns ? `<p style="margin-top:4px;"><strong>Contact doctor if:</strong> ${escapeHtml(d.warningSigns)}</p>` : ''}
                </div>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>`;
}

function renderPatientBooking() {
  const { fees, slots, appointments, patient } = state.data;
  if (!state.selectedServiceId && fees.length) state.selectedServiceId = fees[0].id;
  const fields = state.bookingFeedback?.fields || {};
  const draft = state.bookingDraft || {};

  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Book an Appointment</h2>
          <span class="pill pill-teal">Instant Doctor Alert</span>
        </div>
        ${state.bookingFeedback ? `<div class="form-alert ${state.bookingFeedback.type}" role="alert" style="margin-bottom:12px;">${escapeHtml(state.bookingFeedback.text)}</div>` : ''}
        <form id="bookingForm" class="form-grid" novalidate>
          <div class="form-row-2">
            <label>Patient Full Name *
              <input type="text" name="patientName" id="bookingName" class="${fields.patientName ? 'input-error' : ''}" value="${escapeHtml(draft.patientName ?? patient.name ?? '')}" placeholder="e.g. Arjun Rao" required />
              ${fields.patientName ? `<span class="field-error">${escapeHtml(fields.patientName)}</span>` : ''}
            </label>
            <label>Phone Number *
              <input type="tel" name="patientPhone" id="bookingPhone" class="${fields.patientPhone ? 'input-error' : ''}" value="${escapeHtml(draft.patientPhone ?? patient.phone ?? '')}" placeholder="e.g. +91-98201-44510" required />
              ${fields.patientPhone ? `<span class="field-error">${escapeHtml(fields.patientPhone)}</span>` : ''}
            </label>
          </div>
          <div class="form-row-2">
            <label>Email Address
              <input type="email" name="patientEmail" id="bookingEmail" class="${fields.patientEmail ? 'input-error' : ''}" value="${escapeHtml(draft.patientEmail ?? patient.email ?? '')}" placeholder="you@example.in" />
              ${fields.patientEmail ? `<span class="field-error">${escapeHtml(fields.patientEmail)}</span>` : ''}
            </label>
            <label>Visit Type *
              <select id="bookingServiceSelect" name="serviceId">
                ${fees.map((f) => `<option value="${f.id}" ${state.selectedServiceId === f.id ? 'selected' : ''}>${escapeHtml(f.service)} — ${formatINR(f.amount)}</option>`).join('')}
              </select>
            </label>
          </div>
          <div>
            <div style="font-size:13px;font-weight:600;margin-bottom:8px;">Select Available Time Slot *</div>
            <div class="slot-grid">
              ${slots
                .map(
                  (s) => `
                <button type="button" class="slot-card ${state.selectedSlotId === s.id ? 'selected' : ''}" data-slot="${s.id}" ${s.available ? '' : 'disabled'}>
                  <strong>${escapeHtml(s.date)}</strong><br/>
                  <span class="muted">${escapeHtml(s.time)} ${s.available ? '' : '(Booked)'}</span>
                </button>`
                )
                .join('')}
            </div>
            ${fields.slotId ? `<div class="field-error" id="slotFieldError" style="margin-top:6px;">${escapeHtml(fields.slotId)}</div>` : ''}
          </div>
          <label>Symptoms or Reason for Visit (Optional)
            <textarea name="notes" id="bookingNotes" rows="2" placeholder="Briefly describe what you would like to discuss">${escapeHtml(draft.notes ?? '')}</textarea>
          </label>
          <button type="submit" class="btn btn-primary" id="confirmBookingBtn">Confirm Appointment</button>
        </form>
      </div>

      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Your Appointments</h2>
        </div>
        <div class="list-stack">
          ${appointments
            .map(
              (a) => `
            <div class="item-row">
              <div>
                <h4>${escapeHtml(a.serviceName)}</h4>
                <p>${escapeHtml(a.date)} at ${escapeHtml(a.time)} · ${formatINR(a.feeAmount)}</p>
                ${a.notes ? `<p>Reason: ${escapeHtml(a.notes)}</p>` : ''}
              </div>
              <div class="row-actions">
                <span class="pill ${a.status === 'Cancelled' ? 'pill-danger' : 'pill-teal'}">${escapeHtml(a.status)}</span>
                ${a.status === 'Confirmed' ? `<button type="button" class="btn btn-sm" data-reschedule-apt="${a.id}">Reschedule</button><button type="button" class="btn btn-sm" data-cancel-apt="${a.id}">Cancel</button>` : ''}
              </div>
            </div>`
            )
            .join('') || '<p class="muted">No appointments booked yet.</p>'}
        </div>
      </div>
    </div>`;
}

function renderPatientPayments() {
  const pending = state.data.appointments.filter((a) => a.status === 'Confirmed' && a.paymentStatus === 'Pending');
  const paid = state.data.appointments.filter((a) => a.paymentStatus === 'Paid');

  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Direct QR Checkout</h2>
          <span class="pill pill-teal">Zero Counter Wait</span>
        </div>
        ${
          pending.length
            ? pending
                .map((apt) => {
                  const qrPayload = `upi://pay?pa=oxygenclinic@upi&pn=CityCareHomeopathy&am=${apt.feeAmount}&cu=INR&tn=${apt.id}`;
                  return `
                  <div class="qr-box" style="margin-bottom:14px;">
                    <div>
                      <strong>${escapeHtml(apt.serviceName)}</strong>
                      <div class="muted">${escapeHtml(apt.date)} at ${escapeHtml(apt.time)} · ${escapeHtml(state.data.clinic.doctorName)}</div>
                    </div>
                    <div class="stat-value">${formatINR(apt.feeAmount)}</div>
                    ${buildQrSvg(qrPayload)}
                    <div class="muted">Scan with UPI / QR wallet or complete direct payment below</div>
                    <button type="button" class="btn btn-primary" data-pay-apt="${apt.id}">Scan &amp; Pay ${formatINR(apt.feeAmount)} Now</button>
                  </div>`;
                })
                .join('')
            : '<p class="muted">All confirmed visits are settled. No pending QR invoices.</p>'
        }
      </div>

      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Digital Receipts</h2>
          <span class="pill pill-success">${paid.length} Paid</span>
        </div>
        <div class="list-stack">
          ${
            paid.length
              ? paid
                  .map(
                    (a) => `
                  <div class="item-row">
                    <div>
                      <h4>${escapeHtml(a.serviceName)} — ${formatINR(a.feeAmount)}</h4>
                      <p>Receipt: ${escapeHtml(a.receiptId)} · ${escapeHtml(a.date)}</p>
                    </div>
                    <button type="button" class="btn btn-sm" data-download-receipt="${a.id}">Download Receipt</button>
                  </div>`
                  )
                  .join('')
              : '<p class="muted">Completed receipts will appear here immediately after payment.</p>'
          }
        </div>
      </div>
    </div>`;
}

function renderPatientEmergency() {
  const { emergencies, clinic } = state.data;
  if (!state.selectedEmergencyId && emergencies.length) {
    state.selectedEmergencyId = emergencies[0].id;
  }
  const active = emergencies.find((e) => e.id === state.selectedEmergencyId) || emergencies[0];

  return `
    <div class="emergency-shell">
      <div class="card-head">
        <div>
          <h2 class="card-title" style="color:var(--danger);">Emergency Response Guide</h2>
          <span class="muted">Curated by ${escapeHtml(clinic.doctorName)}</span>
        </div>
        <span class="pill pill-success">Offline Cached</span>
      </div>

      <label style="max-width:420px;margin-bottom:14px;">Select Critical Situation
        <select id="emergencySelect">
          ${emergencies.map((e) => `<option value="${e.id}" ${active?.id === e.id ? 'selected' : ''}>${escapeHtml(e.condition)} (${escapeHtml(e.severity)})</option>`).join('')}
        </select>
      </label>

      ${
        active
          ? `<ol class="emergency-steps">${active.steps.map((step) => `<li><strong>${escapeHtml(step)}</strong></li>`).join('')}</ol>`
          : '<p class="muted">No emergency guides available.</p>'
      }

      <div class="row-actions">
        <button type="button" class="btn btn-danger" id="callEmergencyBtn">Call Emergency Services (${escapeHtml(clinic.emergencyLine)})</button>
        <button type="button" class="btn" id="callClinicBtn">Call Clinic Urgent Line (${escapeHtml(clinic.urgentLine)})</button>
      </div>
    </div>`;
}

function renderPatientCounseling() {
  const { patient, counselingRequests } = state.data;

  if (!patient.counselingOptIn) {
    return `
      <div class="card" style="max-width:680px;">
        <div class="card-head">
          <h2 class="card-title">Confidential Counseling Support (Opt-In)</h2>
          <span class="pill pill-teal">Private by Default</span>
        </div>
        <p>OXYGEN offers optional mental health and lifestyle counseling support. Participation is strictly voluntary:</p>
        <ul class="muted" style="margin-bottom:18px;">
          <li>Your consent is required before any counseling tools activate.</li>
          <li>Counseling notes and session topics are hidden from general clinic administrators.</li>
          <li>You may opt out at any time with one tap.</li>
        </ul>
        <button type="button" class="btn btn-primary" id="optInCounselingBtn">Opt In to Confidential Counseling</button>
      </div>`;
  }

  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Request Private Session</h2>
          <button type="button" class="btn btn-sm" id="optOutCounselingBtn">Opt Out</button>
        </div>
        ${state.counselingFeedback ? `<div class="form-alert ${state.counselingFeedback.type}" role="alert" style="margin-bottom:12px;">${escapeHtml(state.counselingFeedback.text)}</div>` : ''}
        <form id="counselingForm" class="form-grid" novalidate>
          <label>Support Topic
            <select name="topic">
              <option>Stress &amp; Anxiety Management</option>
              <option>Chronic Care Adjustment</option>
              <option>Sleep &amp; Lifestyle Coaching</option>
            </select>
          </label>
          <label>Preferred Time *
            <input name="preferredSlot" value="Weekday Afternoon" required />
          </label>
          <label>Private Note (Encrypted &amp; Restricted)
            <textarea name="note" rows="3" placeholder="Optional context for your counselor only"></textarea>
          </label>
          <button type="submit" class="btn btn-primary">Submit Confidential Request</button>
        </form>
      </div>

      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Your Private Requests</h2>
          <span class="pill pill-success">Isolated View</span>
        </div>
        <div class="list-stack">
          ${
            counselingRequests.length
              ? counselingRequests
                  .map(
                    (c) => `
                  <div class="item-row">
                    <div>
                      <h4>${escapeHtml(c.topic)}</h4>
                      <p>${escapeHtml(c.preferredSlot)} · ${escapeHtml(c.status)}</p>
                    </div>
                    <span class="pill pill-teal">Private</span>
                  </div>`
                  )
                  .join('')
              : '<p class="muted">No counseling requests submitted yet.</p>'
          }
        </div>
      </div>
    </div>`;
}

function renderPatientContact() {
  const { clinic, patient, contactMessages } = state.data;
  const fields = state.contactFeedback?.fields || {};

  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Contact the Clinic</h2>
          <span class="pill pill-teal">Direct Doctor Inbox</span>
        </div>
        ${state.contactFeedback ? `<div class="form-alert ${state.contactFeedback.type}" role="alert" style="margin-bottom:12px;">${escapeHtml(state.contactFeedback.text)}</div>` : ''}
        <form id="contactForm" class="form-grid" novalidate>
          <div class="form-row-2">
            <label>Your Name *
              <input type="text" name="name" class="${fields.name ? 'input-error' : ''}" value="${escapeHtml(patient.name || '')}" placeholder="Full name" required />
              ${fields.name ? `<span class="field-error">${escapeHtml(fields.name)}</span>` : ''}
            </label>
            <label>Phone Number *
              <input type="tel" name="phone" class="${fields.phone ? 'input-error' : ''}" value="${escapeHtml(patient.phone || '')}" placeholder="+91-98..." required />
              ${fields.phone ? `<span class="field-error">${escapeHtml(fields.phone)}</span>` : ''}
            </label>
          </div>
          <div class="form-row-2">
            <label>Email Address *
              <input type="email" name="email" class="${fields.email ? 'input-error' : ''}" value="${escapeHtml(patient.email || '')}" placeholder="you@example.in" required />
              ${fields.email ? `<span class="field-error">${escapeHtml(fields.email)}</span>` : ''}
            </label>
            <label>Subject
              <input type="text" name="subject" placeholder="e.g. Remedy dosage question" />
            </label>
          </div>
          <label>Message *
            <textarea name="message" rows="4" class="${fields.message ? 'input-error' : ''}" placeholder="Write your question for Dr. Patel or the clinic desk (min 10 characters)" required></textarea>
            ${fields.message ? `<span class="field-error">${escapeHtml(fields.message)}</span>` : ''}
          </label>
          <button type="submit" class="btn btn-primary">Send Message to Clinic</button>
        </form>
      </div>

      <div class="list-stack">
        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Direct Clinic Channels</h2>
            <span class="pill pill-success">Click to Reach</span>
          </div>
          <div class="list-stack">
            <div class="item-row">
              <div>
                <h4>Clinic Urgent &amp; Reception Line</h4>
                <p><a class="contact-link" href="tel:${escapeHtml(sanitizeTel(clinic.urgentLine))}">${escapeHtml(clinic.urgentLine)}</a></p>
              </div>
              <a class="btn btn-sm" href="tel:${escapeHtml(sanitizeTel(clinic.urgentLine))}">Call Now</a>
            </div>
            <div class="item-row">
              <div>
                <h4>Clinic Email</h4>
                <p><a class="contact-link" href="mailto:${escapeHtml(clinic.email)}">${escapeHtml(clinic.email)}</a></p>
              </div>
              <a class="btn btn-sm" href="mailto:${escapeHtml(clinic.email)}?subject=OXYGEN%20Clinic%20Inquiry">Email Us</a>
            </div>
            <div class="item-row">
              <div>
                <h4>Location &amp; Hours</h4>
                <p>${escapeHtml(clinic.address)}</p>
                <p style="margin-top:4px;">${escapeHtml(clinic.hours)}</p>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <h2 class="card-title">Recent Sent Messages</h2>
            <span class="pill">${(contactMessages || []).length}</span>
          </div>
          <div class="list-stack">
            ${
              (contactMessages || []).length
                ? contactMessages
                    .slice(0, 3)
                    .map(
                      (m) => `
                  <div class="item-row">
                    <div>
                      <h4>${escapeHtml(m.subject)}</h4>
                      <p>${escapeHtml(m.message)}</p>
                    </div>
                    <span class="pill ${m.status === 'Resolved' ? 'pill-success' : 'pill-warn'}">${escapeHtml(m.status)}</span>
                  </div>`
                    )
                    .join('')
                : '<p class="muted">Messages you send appear here with live clinic status.</p>'
            }
          </div>
        </div>
      </div>
    </div>`;
}

function renderAdminOverview() {
  const { metrics, fees, appointments } = state.data;
  return `
    <div class="grid-3" style="margin-bottom:18px;">
      <div class="card">
        <div class="muted">Confirmed Appointments</div>
        <div class="stat-value">${metrics.confirmedCount}</div>
        <div class="muted">${metrics.totalAppointments} total bookings logged</div>
      </div>
      <div class="card">
        <div class="muted">QR Payments Collected</div>
        <div class="stat-value">${formatINR(metrics.totalCollected)}</div>
        <div class="muted">${metrics.paidCount} settled digital invoices</div>
      </div>
      <div class="card">
        <div class="muted">Counseling Opt-Ins (Count Only)</div>
        <div class="stat-value">${metrics.counselingOptInCount}</div>
        <div class="muted">Open inquiries: ${metrics.openInquiriesCount ?? 0} · Privacy enforced</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Service Delivery &amp; Settlement</h2>
          <span class="pill">De-Identified View</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Service</th><th>Slot</th><th>Fee</th><th>Status</th><th>Payment</th></tr></thead>
            <tbody>
              ${appointments
                .map(
                  (a) => `
                <tr>
                  <td>${escapeHtml(a.serviceName)}</td>
                  <td>${escapeHtml(a.date)} ${escapeHtml(a.time)}</td>
                  <td>${formatINR(a.feeAmount)}</td>
                  <td>${escapeHtml(a.status)}</td>
                  <td>${escapeHtml(a.paymentStatus)}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <h2 class="card-title">Doctor-Approved Fee Schedule</h2>
          <span class="pill">Read-Only</span>
        </div>
        <div class="list-stack">
          ${fees
            .map(
              (f) => `
            <div class="item-row">
              <div>
                <h4>${escapeHtml(f.service)}</h4>
                <p>${escapeHtml(f.description || '')}</p>
              </div>
              <strong>${formatINR(f.amount)}</strong>
            </div>`
            )
            .join('')}
        </div>
      </div>
    </div>`;
}

function openEmergencyModal(title, number) {
  const backdrop = document.getElementById('modalBackdrop');
  const content = document.getElementById('modalContent');
  content.innerHTML = `
    <h3 id="modalTitle" style="margin-top:0;color:var(--danger);">${escapeHtml(title)}</h3>
    <p>In a live mobile deployment, tapping below places a direct call to <strong>${escapeHtml(number)}</strong> and shares your clinic location if enabled.</p>
    <div class="row-actions" style="justify-content:flex-end;margin-top:16px;">
      <a class="btn btn-danger" href="tel:${escapeHtml(sanitizeTel(number))}">Dial ${escapeHtml(number)}</a>
      <button type="button" class="btn" id="closeModalBtn">Close</button>
    </div>`;
  backdrop.classList.remove('hidden');
  document.getElementById('closeModalBtn').onclick = () => backdrop.classList.add('hidden');
}

function openRescheduleModal(aptId) {
  const openSlots = (state.data.slots || []).filter((s) => s.available);
  const backdrop = document.getElementById('modalBackdrop');
  const content = document.getElementById('modalContent');

  content.innerHTML = `
    <h3 id="modalTitle" style="margin-top:0;">Reschedule Appointment</h3>
    ${
      openSlots.length
        ? `<form id="rescheduleForm" class="form-grid">
            <label>Choose a new open slot
              <select name="slotId" required>
                ${openSlots.map((s) => `<option value="${s.id}">${escapeHtml(s.date)} at ${escapeHtml(s.time)}</option>`).join('')}
              </select>
            </label>
            <div class="row-actions" style="justify-content:flex-end;margin-top:8px;">
              <button type="button" class="btn" id="closeModalBtn">Cancel</button>
              <button type="submit" class="btn btn-primary">Confirm Reschedule</button>
            </div>
          </form>`
        : `<p class="muted">No other open slots are currently available.</p>
           <div class="row-actions" style="justify-content:flex-end;">
             <button type="button" class="btn" id="closeModalBtn">Close</button>
           </div>`
    }`;

  backdrop.classList.remove('hidden');
  document.getElementById('closeModalBtn').onclick = () => backdrop.classList.add('hidden');

  const form = document.getElementById('rescheduleForm');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const slotId = new FormData(form).get('slotId');
      try {
        await api(`/api/appointments/${aptId}/reschedule`, {
          method: 'POST',
          body: JSON.stringify({ slotId }),
        });
        backdrop.classList.add('hidden');
        showToast('Appointment rescheduled; doctor notified.');
        loadState();
      } catch (err) {
        showToast(err.message);
      }
    };
  }
}

function bindPatientEvents() {
  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    btn.onclick = () => setTab(btn.dataset.navTab);
  });

  document.querySelectorAll('[data-rem]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/reminders/${btn.dataset.rem}`, {
          method: 'POST',
          body: JSON.stringify({ status: btn.dataset.status }),
        });
        const label =
          btn.dataset.status === 'taken'
            ? 'Remedy marked as taken.'
            : btn.dataset.status === 'pending'
              ? 'Reminder reset to pending.'
              : 'Reminder snoozed for 30 minutes.';
        showToast(label);
        loadState();
      } catch (err) {
        showToast(err.message);
      }
    };
  });

  document.querySelectorAll('[data-cancel-apt]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/appointments/${btn.dataset.cancelApt}/cancel`, { method: 'POST', body: '{}' });
        showToast('Appointment cancelled; doctor notified.');
        loadState();
      } catch (err) {
        showToast(err.message);
      }
    };
  });

  document.querySelectorAll('[data-reschedule-apt]').forEach((btn) => {
    btn.onclick = () => openRescheduleModal(btn.dataset.rescheduleApt);
  });

  const serviceSelect = document.getElementById('bookingServiceSelect');
  if (serviceSelect) {
    serviceSelect.onchange = () => {
      state.selectedServiceId = serviceSelect.value;
    };
  }

  document.querySelectorAll('[data-slot]').forEach((btn) => {
    btn.onclick = () => {
      state.selectedSlotId = btn.dataset.slot;
      document.querySelectorAll('[data-slot]').forEach((el) => {
        el.classList.toggle('selected', el.dataset.slot === state.selectedSlotId);
      });
      if (state.bookingFeedback?.fields?.slotId) {
        delete state.bookingFeedback.fields.slotId;
      }
      const slotErr = document.getElementById('slotFieldError');
      if (slotErr) slotErr.remove();
    };
  });

  const bookingForm = document.getElementById('bookingForm');
  if (bookingForm) {
    bookingForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(bookingForm);
      const patientName = String(fd.get('patientName') || '').trim();
      const patientPhone = String(fd.get('patientPhone') || '').trim();
      const patientEmail = String(fd.get('patientEmail') || '').trim();
      const serviceId = String(fd.get('serviceId') || state.selectedServiceId || '');
      const notes = String(fd.get('notes') || '').trim();

      state.bookingDraft = { patientName, patientPhone, patientEmail, notes };

      const fields = {};
      if (patientName.length < 2) fields.patientName = 'Enter at least 2 characters.';
      if (!isValidPhone(patientPhone)) fields.patientPhone = 'Enter a valid 7–15 digit phone number.';
      if (patientEmail && !isValidEmail(patientEmail)) fields.patientEmail = 'Enter a valid email address.';
      if (!state.selectedSlotId) fields.slotId = 'Please select an available time slot.';

      if (Object.keys(fields).length) {
        state.bookingFeedback = { type: 'error', text: 'Please fix the highlighted booking fields.', fields };
        render();
        return;
      }

      try {
        await api('/api/appointments', {
          method: 'POST',
          body: JSON.stringify({
            patientName,
            patientPhone,
            patientEmail,
            notes,
            slotId: state.selectedSlotId,
            serviceId,
          }),
        });
        state.selectedSlotId = null;
        state.bookingDraft = null;
        state.bookingFeedback = { type: 'success', text: 'Appointment confirmed! Notifications sent to both doctor and patient.' };
        showToast('Appointment confirmed!');
        loadState();
      } catch (err) {
        state.bookingFeedback = { type: 'error', text: err.message };
        render();
      }
    };
  }

  document.querySelectorAll('[data-pay-apt]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/appointments/${btn.dataset.payApt}/pay`, {
          method: 'POST',
          body: JSON.stringify({ method: 'UPI / QR Direct Pay' }),
        });
        showToast('QR payment completed! Digital receipt saved.');
        loadState();
      } catch (err) {
        showToast(err.message);
      }
    };
  });

  document.querySelectorAll('[data-download-receipt]').forEach((btn) => {
    btn.onclick = () => {
      const apt = state.data.appointments.find((a) => a.id === btn.dataset.downloadReceipt);
      if (!apt) return;
      const receiptText = [
        'OXYGEN DIGITAL PAYMENT RECEIPT',
        '------------------------------',
        `Receipt ID: ${apt.receiptId}`,
        `Clinic: ${state.data.clinic.name}`,
        `Doctor: ${state.data.clinic.doctorName}`,
        `Patient: ${apt.patientName}`,
        `Service: ${apt.serviceName}`,
        `Appointment: ${apt.date} at ${apt.time}`,
        `Amount Paid: INR ${Number(apt.feeAmount).toFixed(2)}`,
        'Status: PAID',
      ].join('\n');
      const blob = new Blob([receiptText], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${apt.receiptId || 'oxygen-receipt'}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    };
  });

  const emgSelect = document.getElementById('emergencySelect');
  if (emgSelect) {
    emgSelect.onchange = () => {
      state.selectedEmergencyId = emgSelect.value;
      render();
    };
  }

  const callEmg = document.getElementById('callEmergencyBtn');
  if (callEmg) {
    callEmg.onclick = () => openEmergencyModal('Call Emergency Services', state.data.clinic.emergencyLine);
  }

  const callClinic = document.getElementById('callClinicBtn');
  if (callClinic) {
    callClinic.onclick = () => openEmergencyModal('Call Clinic Urgent Line', state.data.clinic.urgentLine);
  }

  const optInBtn = document.getElementById('optInCounselingBtn');
  if (optInBtn) {
    optInBtn.onclick = async () => {
      await api('/api/counseling/opt-in', { method: 'POST', body: JSON.stringify({ optIn: true }) });
      state.counselingFeedback = null;
      showToast('You have opted into confidential counseling.');
      loadState();
    };
  }

  const optOutBtn = document.getElementById('optOutCounselingBtn');
  if (optOutBtn) {
    optOutBtn.onclick = async () => {
      await api('/api/counseling/opt-in', { method: 'POST', body: JSON.stringify({ optIn: false }) });
      state.counselingFeedback = null;
      showToast('Counseling support opted out.');
      loadState();
    };
  }

  const cForm = document.getElementById('counselingForm');
  if (cForm) {
    cForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(cForm);
      const preferredSlot = String(fd.get('preferredSlot') || '').trim();
      if (!preferredSlot) {
        state.counselingFeedback = { type: 'error', text: 'Please enter a preferred time window.' };
        render();
        return;
      }
      try {
        await api('/api/counseling/request', {
          method: 'POST',
          body: JSON.stringify({
            topic: fd.get('topic'),
            preferredSlot,
            note: fd.get('note'),
          }),
        });
        state.counselingFeedback = { type: 'success', text: 'Confidential counseling request scheduled privately.' };
        showToast('Confidential counseling request submitted.');
        loadState();
      } catch (err) {
        state.counselingFeedback = { type: 'error', text: err.message };
        render();
      }
    };
  }

  const contactForm = document.getElementById('contactForm');
  if (contactForm) {
    contactForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(contactForm);
      const name = String(fd.get('name') || '').trim();
      const phone = String(fd.get('phone') || '').trim();
      const email = String(fd.get('email') || '').trim();
      const subject = String(fd.get('subject') || '').trim() || 'General Clinic Inquiry';
      const message = String(fd.get('message') || '').trim();

      const fields = {};
      if (name.length < 2) fields.name = 'Please enter your name.';
      if (!isValidPhone(phone)) fields.phone = 'Please enter a valid phone number.';
      if (!isValidEmail(email)) fields.email = 'Please enter a valid email address.';
      if (message.length < 10) fields.message = 'Please write at least 10 characters.';

      if (Object.keys(fields).length) {
        state.contactFeedback = { type: 'error', text: 'Please correct the highlighted contact fields.', fields };
        render();
        return;
      }

      try {
        await api('/api/contact', {
          method: 'POST',
          body: JSON.stringify({ name, phone, email, subject, message }),
        });
        state.contactFeedback = { type: 'success', text: 'Thank you! Your message has been sent directly to the clinic.' };
        showToast('Inquiry sent to the clinic.');
        loadState();
      } catch (err) {
        state.contactFeedback = { type: 'error', text: err.message };
        render();
      }
    };
  }
}

function render() {
  if (!state.data) return;
  renderClinicChrome();
  renderNotifications();
  renderPrivacyBanner();
  renderSubnav();

  const workspace = document.getElementById('workspace');

  if (state.role === 'doctor') {
    if (state.tab === 'overview') {
      workspace.innerHTML = renderDoctorOverview();
      bindDoctorEvents();
    } else if (state.tab === 'inquiries') {
      workspace.innerHTML = renderDoctorInquiries();
      bindDoctorEvents();
    } else {
      workspace.innerHTML = renderDoctorCrud(state.tab);
      bindDoctorCrudEvents(state.tab);
    }
    return;
  }

  if (state.role === 'admin') {
    workspace.innerHTML = renderAdminOverview();
    return;
  }

  if (state.tab === 'home') workspace.innerHTML = renderPatientHome();
  else if (state.tab === 'booking') workspace.innerHTML = renderPatientBooking();
  else if (state.tab === 'payments') workspace.innerHTML = renderPatientPayments();
  else if (state.tab === 'emergency') workspace.innerHTML = renderPatientEmergency();
  else if (state.tab === 'counseling') workspace.innerHTML = renderPatientCounseling();
  else if (state.tab === 'contact') workspace.innerHTML = renderPatientContact();

  bindPatientEvents();
}

function setupWelcomeScreen() {
  const welcome = document.getElementById('welcomeScreen');
  const brandHome = document.getElementById('brandHome');
  if (!welcome) return;

  let timer = setTimeout(() => welcome.classList.add('dismissed'), 1800);
  const dismiss = () => {
    clearTimeout(timer);
    welcome.classList.add('dismissed');
  };

  welcome.onclick = dismiss;
  welcome.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      dismiss();
    }
  };

  if (brandHome) {
    brandHome.onclick = () => {
      welcome.classList.remove('dismissed');
      clearTimeout(timer);
      timer = setTimeout(() => welcome.classList.add('dismissed'), 1800);
    };
  }
}

function setupLiveUpdates() {
  if (typeof EventSource === 'undefined') return;
  try {
    const events = new EventSource('/api/events');
    events.onmessage = (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.type === 'sync') loadState();
    };
    // Close cleanly in serverless environments (Vercel/Netlify) where SSE is unsupported.
    events.onerror = () => {
      events.close();
    };
  } catch {
    // Polling/refresh on user actions remains active.
  }
}

function init() {
  setupWelcomeScreen();
  applyRouteFromHash();

  window.addEventListener('hashchange', () => {
    applyRouteFromHash();
    loadState();
  });

  document.querySelectorAll('.role-btn').forEach((btn) => {
    btn.onclick = () => setRole(btn.dataset.role);
  });

  document.querySelectorAll('[data-route-role]').forEach((link) => {
    link.onclick = (e) => {
      e.preventDefault();
      navigate(link.dataset.routeRole, link.dataset.routeTab);
    };
  });

  const notifToggle = document.getElementById('notifToggle');
  const notifPopover = document.getElementById('notifPopover');
  notifToggle.onclick = () => {
    const isHidden = notifPopover.classList.toggle('hidden');
    notifToggle.setAttribute('aria-expanded', String(!isHidden));
  };

  document.getElementById('markReadBtn').onclick = async () => {
    await api('/api/notifications/read', { method: 'POST', body: JSON.stringify({ target: state.role }) });
    loadState();
  };

  document.getElementById('resetDemoBtn').onclick = async () => {
    await api('/api/reset', { method: 'POST', body: '{}' });
    state.bookingFeedback = null;
    state.contactFeedback = null;
    state.counselingFeedback = null;
    state.protocolFeedback = null;
    showToast('Demo data restored.');
    loadState();
  };

  const modalBackdrop = document.getElementById('modalBackdrop');
  modalBackdrop.onclick = (e) => {
    if (e.target.id === 'modalBackdrop') modalBackdrop.classList.add('hidden');
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      modalBackdrop.classList.add('hidden');
      notifPopover.classList.add('hidden');
      notifToggle.setAttribute('aria-expanded', 'false');
    }
  });

  setupLiveUpdates();
  loadState();
}

init();
