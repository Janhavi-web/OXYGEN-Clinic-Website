const assert = require('assert');
const { routeApiRequest } = require('../lib/apiRouter');

async function runTests() {
  // Always start from clean demo seed
  const resetStart = await routeApiRequest({ method: 'POST', pathname: '/api/reset' });
  assert.strictEqual(resetStart.status, 200);

  // 1. Health & Initial Role States
  const health = await routeApiRequest({ method: 'GET', pathname: '/api/health' });
  assert.strictEqual(health.status, 200);
  assert.strictEqual(health.data.status, 'ok');

  const docState = await routeApiRequest({ method: 'GET', pathname: '/api/state', query: { role: 'doctor' } });
  assert.strictEqual(docState.status, 200);
  assert.strictEqual(docState.data.clinic.name, 'City Care Homeopathic Clinic');
  assert.strictEqual(docState.data.fees[0].currency, 'INR');

  // 2. Doctor Protocol Validation & CRUD
  const badFee = await routeApiRequest({
    method: 'POST',
    pathname: '/api/protocols/fees',
    body: { service: 'Invalid Fee', amount: -50 },
  });
  assert.strictEqual(badFee.status, 400);

  const addedMed = await routeApiRequest({
    method: 'POST',
    pathname: '/api/protocols/medicines',
    body: {
      name: 'Rhus Tox 30C',
      dosage: '4 globules twice daily',
      timing: '08:30',
      category: 'Joint Care',
      instructions: 'Dissolve under tongue',
    },
  });
  assert.strictEqual(addedMed.status, 201);
  assert.ok(addedMed.data.id.startsWith('med-'));

  // 3. Slot toggle
  const toggled = await routeApiRequest({ method: 'POST', pathname: '/api/slots/slot-2/toggle' });
  assert.strictEqual(toggled.status, 200);
  assert.strictEqual(toggled.data.available, false);
  await routeApiRequest({ method: 'POST', pathname: '/api/slots/slot-2/toggle' });

  // 4. Appointment Booking Validation, Booking, Reschedule & Payment
  const badBooking = await routeApiRequest({
    method: 'POST',
    pathname: '/api/appointments',
    body: { patientName: 'A', patientPhone: '12', slotId: 'slot-1', serviceId: 'fee-1' },
  });
  assert.strictEqual(badBooking.status, 400);

  const goodBooking = await routeApiRequest({
    method: 'POST',
    pathname: '/api/appointments',
    body: {
      patientName: 'Meera Nair',
      patientPhone: '+91-9876543210',
      patientEmail: 'meera@example.in',
      notes: 'Seasonal allergy check',
      slotId: 'slot-1',
      serviceId: 'fee-1',
    },
  });
  assert.strictEqual(goodBooking.status, 201);
  assert.strictEqual(goodBooking.data.feeAmount, 500);

  const resched = await routeApiRequest({
    method: 'POST',
    pathname: `/api/appointments/${goodBooking.data.id}/reschedule`,
    body: { slotId: 'slot-4' },
  });
  assert.strictEqual(resched.status, 200);
  assert.strictEqual(resched.data.slotId, 'slot-4');

  const payment = await routeApiRequest({
    method: 'POST',
    pathname: `/api/appointments/${goodBooking.data.id}/pay`,
    body: { method: 'UPI / QR Direct Pay' },
  });
  assert.strictEqual(payment.status, 200);
  assert.strictEqual(payment.data.payment.currency, 'INR');
  assert.ok(payment.data.payment.receiptId.startsWith('RCP-'));

  // 5. Contact Form Validation, Submission & Doctor Resolve
  const badContact = await routeApiRequest({
    method: 'POST',
    pathname: '/api/contact',
    body: { name: 'R', email: 'not-email', phone: '123', message: 'short' },
  });
  assert.strictEqual(badContact.status, 400);

  const goodContact = await routeApiRequest({
    method: 'POST',
    pathname: '/api/contact',
    body: {
      name: 'Meera Nair',
      email: 'meera@example.in',
      phone: '+91-9876543210',
      subject: 'Remedy Storage Question',
      message: 'Should I store Belladonna drops away from sunlight?',
    },
  });
  assert.strictEqual(goodContact.status, 201);

  const resolvedContact = await routeApiRequest({
    method: 'POST',
    pathname: `/api/contact/${goodContact.data.id}/resolve`,
  });
  assert.strictEqual(resolvedContact.status, 200);
  assert.strictEqual(resolvedContact.data.status, 'Resolved');

  // 6. Opt-In Counseling & Admin Privacy Boundary
  const blockedCounseling = await routeApiRequest({
    method: 'POST',
    pathname: '/api/counseling/request',
    body: { topic: 'Stress', preferredSlot: 'Morning', note: 'Private detail' },
  });
  assert.strictEqual(blockedCounseling.status, 403);

  await routeApiRequest({ method: 'POST', pathname: '/api/counseling/opt-in', body: { optIn: true } });
  const allowedCounseling = await routeApiRequest({
    method: 'POST',
    pathname: '/api/counseling/request',
    body: { topic: 'Stress', preferredSlot: 'Afternoon', note: 'Confidential note' },
  });
  assert.strictEqual(allowedCounseling.status, 201);

  const adminState = await routeApiRequest({ method: 'GET', pathname: '/api/state', query: { role: 'admin' } });
  assert.strictEqual(adminState.status, 200);
  assert.strictEqual(adminState.data.counselingRequests, undefined);
  assert.strictEqual(adminState.data.metrics.totalCollected, 500);

  // Restore clean initial demo data after tests
  const resetEnd = await routeApiRequest({ method: 'POST', pathname: '/api/reset' });
  assert.strictEqual(resetEnd.status, 200);

  console.log('All OXYGEN automated API & privacy tests passed (6/6 suites).');
}

runTests().catch((err) => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
