const crypto = require('crypto');

function createInitialStore() {
  return {
    clinic: {
      name: 'City Care Homeopathic Clinic',
      doctorName: 'Dr. Maya Patel, BHMS, MD (Hom.)',
      specialty: 'Classical Homeopathy',
      urgentLine: '+91-98765-01990',
      emergencyLine: '112',
      email: 'care@oxygenhomeopathy.in',
      address: '24 Harmony Health Avenue, Indiranagar, Bengaluru 560038',
      hours: 'Mon–Sat: 9:00 AM – 7:00 PM IST',
    },
    medicines: [
      {
        id: 'med-1',
        name: 'Arsenicum Album 30C',
        dosage: '4 globules twice daily',
        timing: '08:00, 20:00',
        instructions: 'Dissolve under the tongue 15 minutes before meals. Avoid coffee or mint nearby.',
        category: 'Immunity & Respiratory',
      },
      {
        id: 'med-2',
        name: 'Nux Vomica 200C',
        dosage: '4 globules at bedtime',
        timing: '21:30',
        instructions: 'Place dry globules directly on a clean tongue before sleep.',
        category: 'Digestive Care',
      },
      {
        id: 'med-3',
        name: 'Belladonna 30C',
        dosage: '3 drops in water as directed',
        timing: '09:00',
        instructions: 'Mix in one spoon of pure water; store away from strong odors.',
        category: 'Acute & Fever Care',
      },
    ],
    diseases: [
      {
        id: 'dis-1',
        title: 'Allergic Rhinitis & Sinus Care',
        summary: 'Take homeopathic globules on a clean palate 15 minutes away from food, camphor, or coffee. Stay hydrated with lukewarm water.',
        warningSigns: 'Persistent wheezing, high fever, or difficulty breathing.',
      },
      {
        id: 'dis-2',
        title: 'Digestive & Acidity Balance',
        summary: 'Follow light warm meals, avoid late-night spicy food, and take prescribed potency doses consistently.',
        warningSigns: 'Severe abdominal pain, persistent vomiting, or dizziness.',
      },
    ],
    fees: [
      { id: 'fee-1', service: 'Standard Consultation', amount: 500, currency: 'INR', description: 'In-clinic 20-minute homeopathic case taking' },
      { id: 'fee-2', service: 'Follow-Up Visit', amount: 300, currency: 'INR', description: 'Remedy review and potency adjustment' },
      { id: 'fee-3', service: 'Urgent Same-Day Care', amount: 700, currency: 'INR', description: 'Priority acute consultation' },
    ],
    emergencies: [
      {
        id: 'emg-1',
        condition: 'Sudden Dizziness or Fainting',
        severity: 'Urgent',
        steps: [
          'Sit or lie down immediately on a flat surface.',
          'Loosen tight collars, belts, or scarves.',
          'Sip cool water slowly if fully alert.',
          'If symptoms persist beyond 5 minutes, call the clinic urgent line or emergency services.',
        ],
      },
      {
        id: 'emg-2',
        condition: 'Chest Tightness or Shortness of Breath',
        severity: 'Critical',
        steps: [
          'Stop all physical activity immediately and rest upright.',
          'Do not drive yourself to the hospital.',
          'Tap Call Emergency Services below right away.',
          'Unlock your front door if alone so responders can enter safely.',
        ],
      },
      {
        id: 'emg-3',
        condition: 'Severe Allergic Reaction (Swelling / Hives)',
        severity: 'Critical',
        steps: [
          'Use prescribed emergency epinephrine if available.',
          'Lie flat with legs slightly raised unless breathing is difficult.',
          'Call emergency services immediately even if symptoms improve briefly.',
        ],
      },
    ],
    patient: {
      id: 'pat-1',
      name: 'Arjun Rao',
      phone: '+91-98201-44510',
      email: 'arjun.rao@example.in',
      counselingOptIn: false,
    },
    reminders: [
      {
        id: 'rem-1',
        medicineId: 'med-1',
        medicineName: 'Arsenicum Album 30C',
        dosage: '4 globules before breakfast',
        scheduledTime: '08:00',
        status: 'pending',
        updatedAt: null,
      },
      {
        id: 'rem-2',
        medicineId: 'med-2',
        medicineName: 'Nux Vomica 200C',
        dosage: '4 globules at bedtime',
        scheduledTime: '21:30',
        status: 'pending',
        updatedAt: null,
      },
    ],
    slots: [
      { id: 'slot-1', date: 'Tomorrow', time: '09:30 AM', available: true },
      { id: 'slot-2', date: 'Tomorrow', time: '11:00 AM', available: true },
      { id: 'slot-3', date: 'Tomorrow', time: '02:30 PM', available: false },
      { id: 'slot-4', date: 'Friday', time: '10:00 AM', available: true },
      { id: 'slot-5', date: 'Friday', time: '04:00 PM', available: true },
    ],
    appointments: [
      {
        id: 'apt-1',
        patientName: 'Arjun Rao',
        patientPhone: '+91-98201-44510',
        patientEmail: 'arjun.rao@example.in',
        notes: 'Seasonal sinus follow-up',
        serviceId: 'fee-2',
        serviceName: 'Follow-Up Visit',
        feeAmount: 300,
        date: 'Tomorrow',
        time: '02:30 PM',
        slotId: 'slot-3',
        status: 'Confirmed',
        paymentStatus: 'Pending',
        receiptId: null,
      },
    ],
    payments: [],
    counselingRequests: [],
    contactMessages: [],
    notifications: [
      {
        id: 'notif-1',
        target: 'doctor',
        message: 'Arjun Rao confirmed Tomorrow at 02:30 PM (Follow-Up Visit).',
        createdAt: new Date().toISOString(),
        read: false,
      },
      {
        id: 'notif-2',
        target: 'patient',
        message: 'Appointment confirmed with Dr. Maya Patel for Tomorrow at 02:30 PM.',
        createdAt: new Date().toISOString(),
        read: false,
      },
    ],
  };
}

function addNotification(store, target, message) {
  store.notifications.unshift({
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    target,
    message,
    createdAt: new Date().toISOString(),
    read: false,
  });
  store.notifications = store.notifications.slice(0, 30);
}

/**
 * Enforces role-based data visibility so administrative views never receive
 * confidential counseling notes or granular patient clinical discussions.
 */
function filterStateForRole(store, role) {
  if (role === 'admin') {
    const totalCollected = store.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    return {
      clinic: store.clinic,
      fees: store.fees,
      appointments: store.appointments.map((a) => ({
        id: a.id,
        serviceName: a.serviceName,
        feeAmount: a.feeAmount,
        date: a.date,
        time: a.time,
        status: a.status,
        paymentStatus: a.paymentStatus,
      })),
      payments: store.payments,
      metrics: {
        totalAppointments: store.appointments.length,
        confirmedCount: store.appointments.filter((a) => a.status === 'Confirmed').length,
        paidCount: store.appointments.filter((a) => a.paymentStatus === 'Paid').length,
        totalCollected,
        counselingOptInCount: store.patient.counselingOptIn ? 1 : 0,
        openInquiriesCount: (store.contactMessages || []).filter((m) => m.status !== 'Resolved').length,
      },
      notifications: [],
    };
  }
  if (role === 'doctor') {
    return {
      ...store,
      // Doctors do not see private patient counseling notes unless shared explicitly in a session.
      counselingRequests: (store.counselingRequests || []).map((c) => ({
        id: c.id,
        preferredSlot: c.preferredSlot,
        status: c.status,
        createdAt: c.createdAt,
      })),
      contactMessages: store.contactMessages || [],
      notifications: store.notifications.filter((n) => n.target === 'doctor'),
    };
  }
  return {
    ...store,
    contactMessages: store.contactMessages || [],
    notifications: store.notifications.filter((n) => n.target === 'patient'),
  };
}

module.exports = {
  createInitialStore,
  addNotification,
  filterStateForRole,
};
