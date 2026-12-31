const crypto = require('crypto');
const { createInitialStore, addNotification, filterStateForRole } = require('./seed');
const { readStore, writeStore } = require('./store');

const PROTOCOL_COLLECTIONS = new Set(['medicines', 'diseases', 'fees', 'emergencies']);

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function isValidPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function validateProtocolPayload(collection, body) {
  if (collection === 'medicines') {
    if (!String(body.name || '').trim()) return 'Medicine name & potency is required.';
    if (!String(body.dosage || '').trim()) return 'Dosage is required.';
    if (!String(body.timing || '').trim()) return 'Schedule timing is required.';
  } else if (collection === 'diseases') {
    if (!String(body.title || '').trim()) return 'Condition name is required.';
    if (!String(body.summary || '').trim()) return 'Plain-language summary is required.';
  } else if (collection === 'fees') {
    if (!String(body.service || '').trim()) return 'Service name is required.';
    const amt = Number(body.amount);
    if (!Number.isFinite(amt) || amt <= 0) return 'Fee amount must be a positive number.';
  } else if (collection === 'emergencies') {
    if (!String(body.condition || '').trim()) return 'Critical situation title is required.';
    if (!Array.isArray(body.steps) || body.steps.length === 0) return 'At least one emergency step is required.';
  }
  return null;
}

/**
 * Shared framework-agnostic API router used by the Node server, Vercel, and Netlify functions.
 */
async function routeApiRequest({ method, pathname, query = {}, body = {}, onWrite }) {
  const normalizedMethod = String(method || 'GET').toUpperCase();

  if (normalizedMethod === 'GET' && pathname === '/api/health') {
    return { status: 200, data: { status: 'ok', service: 'OXYGEN', timestamp: new Date().toISOString() } };
  }

  if (normalizedMethod === 'GET' && pathname === '/api/state') {
    const role = query.role || 'patient';
    const store = readStore();
    return { status: 200, data: filterStateForRole(store, role) };
  }

  const store = readStore();

  // Doctor-controlled protocol CRUD: /api/protocols/:collection
  const protocolMatch = pathname.match(/^\/api\/protocols\/([a-z]+)(?:\/([^/]+))?$/);
  if (protocolMatch) {
    const [, collection, itemId] = protocolMatch;
    if (!PROTOCOL_COLLECTIONS.has(collection)) {
      return { status: 404, data: { error: 'Unknown protocol category' } };
    }

    if (normalizedMethod === 'POST') {
      const validationError = validateProtocolPayload(collection, body);
      if (validationError) return { status: 400, data: { error: validationError } };

      const id = `${collection.slice(0, 3)}-${crypto.randomUUID().slice(0, 6)}`;
      const entry = { id, ...body };
      if (collection === 'fees') {
        entry.amount = Number(body.amount);
        entry.currency = 'INR';
      }
      store[collection].push(entry);

      if (collection === 'medicines') {
        store.reminders.push({
          id: `rem-${crypto.randomUUID().slice(0, 6)}`,
          medicineId: id,
          medicineName: entry.name,
          dosage: entry.dosage,
          scheduledTime: String(entry.timing || '09:00').split(',')[0].trim(),
          status: 'pending',
          updatedAt: null,
        });
        addNotification(store, 'patient', `New homeopathic remedy added by ${store.clinic.doctorName}: ${entry.name}.`);
      }

      writeStore(store, onWrite);
      return { status: 201, data: entry };
    }

    if (normalizedMethod === 'PUT' && itemId) {
      const idx = store[collection].findIndex((item) => item.id === itemId);
      if (idx === -1) return { status: 404, data: { error: 'Item not found' } };

      const validationError = validateProtocolPayload(collection, { ...store[collection][idx], ...body });
      if (validationError) return { status: 400, data: { error: validationError } };

      store[collection][idx] = { ...store[collection][idx], ...body, id: itemId };
      if (collection === 'fees') {
        store[collection][idx].amount = Number(store[collection][idx].amount);
        store[collection][idx].currency = 'INR';
        store.appointments.forEach((apt) => {
          if (apt.serviceId === itemId && apt.paymentStatus === 'Pending') {
            apt.feeAmount = Number(store[collection][idx].amount);
            apt.serviceName = store[collection][idx].service;
          }
        });
      }

      if (collection === 'medicines') {
        store.reminders.forEach((rem) => {
          if (rem.medicineId === itemId) {
            rem.medicineName = store[collection][idx].name;
            rem.dosage = store[collection][idx].dosage;
            rem.scheduledTime = String(store[collection][idx].timing || rem.scheduledTime).split(',')[0].trim();
          }
        });
      }

      writeStore(store, onWrite);
      return { status: 200, data: store[collection][idx] };
    }

    if (normalizedMethod === 'DELETE' && itemId) {
      const before = store[collection].length;
      store[collection] = store[collection].filter((item) => item.id !== itemId);
      if (store[collection].length === before) {
        return { status: 404, data: { error: 'Item not found' } };
      }
      if (collection === 'medicines') {
        store.reminders = store.reminders.filter((rem) => rem.medicineId !== itemId);
      }
      writeStore(store, onWrite);
      return { status: 200, data: { deleted: itemId } };
    }
  }

  // Doctor slot availability toggle
  const slotMatch = pathname.match(/^\/api\/slots\/([^/]+)\/toggle$/);
  if (normalizedMethod === 'POST' && slotMatch) {
    const slot = store.slots.find((s) => s.id === slotMatch[1]);
    if (!slot) return { status: 404, data: { error: 'Slot not found' } };
    slot.available = !slot.available;
    writeStore(store, onWrite);
    return { status: 200, data: slot };
  }

  // Patient medication reminder action (Taken / Snooze / Reset)
  const reminderMatch = pathname.match(/^\/api\/reminders\/([^/]+)$/);
  if (normalizedMethod === 'POST' && reminderMatch) {
    const reminder = store.reminders.find((r) => r.id === reminderMatch[1]);
    if (!reminder) return { status: 404, data: { error: 'Reminder not found' } };
    const allowed = new Set(['taken', 'snoozed', 'pending']);
    reminder.status = allowed.has(body.status) ? body.status : 'snoozed';
    reminder.updatedAt = new Date().toISOString();
    writeStore(store, onWrite);
    return { status: 200, data: reminder };
  }

  // Book appointment with full patient validation
  if (normalizedMethod === 'POST' && pathname === '/api/appointments') {
    const patientName = String(body.patientName || store.patient.name || '').trim();
    const patientPhone = String(body.patientPhone || store.patient.phone || '').trim();
    const patientEmail = String(body.patientEmail || store.patient.email || '').trim();
    const notes = String(body.notes || '').trim().slice(0, 240);

    if (patientName.length < 2) return { status: 400, data: { error: 'Please enter a valid patient name (at least 2 characters).' } };
    if (!isValidPhone(patientPhone)) return { status: 400, data: { error: 'Please enter a valid contact phone number.' } };
    if (patientEmail && !isValidEmail(patientEmail)) return { status: 400, data: { error: 'Please enter a valid email address.' } };

    const slot = store.slots.find((s) => s.id === body.slotId && s.available);
    const fee = store.fees.find((f) => f.id === body.serviceId) || store.fees[0];
    if (!slot) return { status: 400, data: { error: 'Selected time slot is unavailable. Please pick an open slot.' } };
    if (!fee) return { status: 400, data: { error: 'No consultation service configured.' } };

    slot.available = false;
    store.patient.name = patientName;
    store.patient.phone = patientPhone;
    if (patientEmail) store.patient.email = patientEmail;

    const appointment = {
      id: `apt-${crypto.randomUUID().slice(0, 6)}`,
      patientName,
      patientPhone,
      patientEmail,
      notes,
      serviceId: fee.id,
      serviceName: fee.service,
      feeAmount: Number(fee.amount),
      date: slot.date,
      time: slot.time,
      slotId: slot.id,
      status: 'Confirmed',
      paymentStatus: 'Pending',
      receiptId: null,
    };
    store.appointments.unshift(appointment);

    addNotification(store, 'doctor', `New booking: ${appointment.patientName} for ${appointment.serviceName} (${slot.date}, ${slot.time}).`);
    addNotification(store, 'patient', `Confirmed: ${appointment.serviceName} with ${store.clinic.doctorName} on ${slot.date} at ${slot.time}.`);

    writeStore(store, onWrite);
    return { status: 201, data: appointment };
  }

  // Cancel, reschedule, or pay appointment
  const aptActionMatch = pathname.match(/^\/api\/appointments\/([^/]+)\/(cancel|reschedule|pay)$/);
  if (normalizedMethod === 'POST' && aptActionMatch) {
    const [, aptId, action] = aptActionMatch;
    const apt = store.appointments.find((a) => a.id === aptId);
    if (!apt) return { status: 404, data: { error: 'Appointment not found' } };

    if (action === 'cancel') {
      apt.status = 'Cancelled';
      const slot = store.slots.find((s) => s.id === apt.slotId);
      if (slot) slot.available = true;
      addNotification(store, 'doctor', `Cancelled: ${apt.patientName} released ${apt.date} at ${apt.time}.`);
      addNotification(store, 'patient', `Appointment on ${apt.date} at ${apt.time} has been cancelled.`);
      writeStore(store, onWrite);
      return { status: 200, data: apt };
    }

    if (action === 'reschedule') {
      if (apt.status !== 'Confirmed') {
        return { status: 400, data: { error: 'Only confirmed appointments can be rescheduled.' } };
      }
      const nextSlot = store.slots.find((s) => s.id === body.slotId && s.available);
      if (!nextSlot) return { status: 400, data: { error: 'Selected new slot is unavailable.' } };

      const oldSlot = store.slots.find((s) => s.id === apt.slotId);
      if (oldSlot) oldSlot.available = true;
      nextSlot.available = false;

      apt.slotId = nextSlot.id;
      apt.date = nextSlot.date;
      apt.time = nextSlot.time;

      addNotification(store, 'doctor', `Rescheduled: ${apt.patientName} moved visit to ${nextSlot.date} at ${nextSlot.time}.`);
      addNotification(store, 'patient', `Appointment rescheduled to ${nextSlot.date} at ${nextSlot.time}.`);
      writeStore(store, onWrite);
      return { status: 200, data: apt };
    }

    if (action === 'pay') {
      if (apt.paymentStatus === 'Paid') return { status: 200, data: { appointment: apt } };
      const receiptId = `RCP-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      apt.paymentStatus = 'Paid';
      apt.receiptId = receiptId;
      const payment = {
        id: `pay-${crypto.randomUUID().slice(0, 6)}`,
        receiptId,
        appointmentId: apt.id,
        serviceName: apt.serviceName,
        amount: apt.feeAmount,
        currency: 'INR',
        method: body.method || 'UPI / QR Direct Pay',
        paidAt: new Date().toISOString(),
      };
      store.payments.unshift(payment);
      addNotification(store, 'doctor', `QR payment received (₹${apt.feeAmount}) for ${apt.serviceName} (${receiptId}).`);
      addNotification(store, 'patient', `Payment receipt ${receiptId} saved for ₹${apt.feeAmount}.`);
      writeStore(store, onWrite);
      return { status: 200, data: { appointment: apt, payment } };
    }
  }

  // Contact / clinic inquiry form
  if (normalizedMethod === 'POST' && pathname === '/api/contact') {
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const phone = String(body.phone || '').trim();
    const subject = String(body.subject || 'General Inquiry').trim().slice(0, 100);
    const message = String(body.message || '').trim();

    if (name.length < 2) return { status: 400, data: { error: 'Please enter your full name.' } };
    if (!isValidEmail(email)) return { status: 400, data: { error: 'Please enter a valid email address.' } };
    if (!isValidPhone(phone)) return { status: 400, data: { error: 'Please enter a valid phone number.' } };
    if (message.length < 10) return { status: 400, data: { error: 'Message must be at least 10 characters long.' } };

    const entry = {
      id: `msg-${crypto.randomUUID().slice(0, 6)}`,
      name,
      email,
      phone,
      subject,
      message: message.slice(0, 600),
      status: 'Open',
      createdAt: new Date().toISOString(),
    };
    if (!store.contactMessages) store.contactMessages = [];
    store.contactMessages.unshift(entry);
    addNotification(store, 'doctor', `New clinic inquiry from ${name}: ${subject}`);
    addNotification(store, 'patient', `We received your inquiry ("${subject}"). The clinic will reply shortly.`);
    writeStore(store, onWrite);
    return { status: 201, data: entry };
  }

  const contactResolveMatch = pathname.match(/^\/api\/contact\/([^/]+)\/resolve$/);
  if (normalizedMethod === 'POST' && contactResolveMatch) {
    const entry = (store.contactMessages || []).find((m) => m.id === contactResolveMatch[1]);
    if (!entry) return { status: 404, data: { error: 'Inquiry not found' } };
    entry.status = 'Resolved';
    writeStore(store, onWrite);
    return { status: 200, data: entry };
  }

  // Opt-in counseling consent & private request
  if (normalizedMethod === 'POST' && pathname === '/api/counseling/opt-in') {
    store.patient.counselingOptIn = Boolean(body.optIn);
    writeStore(store, onWrite);
    return { status: 200, data: { counselingOptIn: store.patient.counselingOptIn } };
  }

  if (normalizedMethod === 'POST' && pathname === '/api/counseling/request') {
    if (!store.patient.counselingOptIn) {
      return { status: 403, data: { error: 'Please opt in to counseling support first' } };
    }
    const preferredSlot = String(body.preferredSlot || '').trim();
    if (!preferredSlot) return { status: 400, data: { error: 'Please specify a preferred time window.' } };
    const entry = {
      id: `cns-${crypto.randomUUID().slice(0, 6)}`,
      topic: String(body.topic || 'General Support').slice(0, 80),
      preferredSlot: preferredSlot.slice(0, 60),
      note: String(body.note || '').slice(0, 280),
      status: 'Scheduled Privately',
      createdAt: new Date().toISOString(),
    };
    store.counselingRequests.unshift(entry);
    addNotification(store, 'patient', `Confidential counseling request confirmed (${entry.preferredSlot}).`);
    writeStore(store, onWrite);
    return { status: 201, data: entry };
  }

  if (normalizedMethod === 'POST' && pathname === '/api/notifications/read') {
    const target = body.target || 'patient';
    store.notifications.forEach((n) => {
      if (n.target === target) n.read = true;
    });
    writeStore(store, onWrite);
    return { status: 200, data: { ok: true } };
  }

  if (normalizedMethod === 'POST' && pathname === '/api/reset') {
    const initial = createInitialStore();
    writeStore(initial, onWrite);
    return { status: 200, data: { reset: true } };
  }

  return { status: 404, data: { error: 'Endpoint not found' } };
}

module.exports = {
  routeApiRequest,
};
