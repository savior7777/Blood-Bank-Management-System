// HemoFlow Dual-Mode API Adapter

const BACKEND_URL = 'http://localhost:5000/api';
let useBackend = false;
let onConnectionChangeCallback = null;

// Initial state matching database.json for local demo mode fallback
const DEFAULT_LOCAL_DATABASE = {
  donors: [
    { id: "D1", name: "Alex Johnson", bloodGroup: "O+", age: 29, weight: 72, contact: "+1 (555) 234-5678", email: "alex.j@example.com", lastDonationDate: "2026-05-10", status: "Eligible", medicalHistory: "None" },
    { id: "D2", name: "Sarah Miller", bloodGroup: "A-", age: 34, weight: 58, contact: "+1 (555) 345-6789", email: "sarah.m@example.com", lastDonationDate: "2026-06-25", status: "Ineligible", medicalHistory: "Slightly low hemoglobin in past, resolved." },
    { id: "D3", name: "Michael Chen", bloodGroup: "B+", age: 42, weight: 85, contact: "+1 (555) 456-7890", email: "mchen@example.com", lastDonationDate: "2026-03-15", status: "Eligible", medicalHistory: "None" },
    { id: "D4", name: "Emily Watson", bloodGroup: "AB+", age: 25, weight: 61, contact: "+1 (555) 567-8901", email: "emily.w@example.com", lastDonationDate: "", status: "Eligible", medicalHistory: "First time donor" },
    { id: "D5", name: "David Davis", bloodGroup: "O-", age: 51, weight: 78, contact: "+1 (555) 678-9012", email: "ddavis@example.com", lastDonationDate: "2026-01-20", status: "Eligible", medicalHistory: "Hypertension (controlled)" }
  ],
  inventory: [
    { id: "B1", donorId: "D1", bloodGroup: "O+", componentType: "Whole Blood", collectionDate: "2026-06-15", expiryDate: "2026-07-27", status: "Available" },
    { id: "B2", donorId: "D3", bloodGroup: "B+", componentType: "Red Blood Cells", collectionDate: "2026-06-10", expiryDate: "2026-07-22", status: "Available" },
    { id: "B3", donorId: "D5", bloodGroup: "O-", componentType: "Platelets", collectionDate: "2026-06-25", expiryDate: "2026-06-30", status: "Available" },
    { id: "B4", donorId: "D1", bloodGroup: "O+", componentType: "Plasma", collectionDate: "2026-05-10", expiryDate: "2027-05-10", status: "Available" },
    { id: "B5", donorId: "D2", bloodGroup: "A-", componentType: "Whole Blood", collectionDate: "2026-06-25", expiryDate: "2026-08-06", status: "Available" }
  ],
  requests: [
    { id: "R1", hospitalName: "Metro General Hospital", bloodGroup: "O-", componentType: "Platelets", unitsRequired: 1, urgency: "Urgent", requestDate: "2026-06-26", status: "Pending" },
    { id: "R2", hospitalName: "St. Jude Children's Hospital", bloodGroup: "AB+", componentType: "Whole Blood", unitsRequired: 2, urgency: "Normal", requestDate: "2026-06-24", status: "Approved" },
    { id: "R3", hospitalName: "City Cardiology Center", bloodGroup: "B+", componentType: "Red Blood Cells", unitsRequired: 1, urgency: "Urgent", requestDate: "2026-06-27", status: "Pending" }
  ],
  appointments: [
    { id: "A1", donorId: "D1", donorName: "Alex Johnson", bloodGroup: "O+", date: "2026-07-02", time: "10:30", status: "Scheduled" },
    { id: "A2", donorId: "D4", donorName: "Emily Watson", bloodGroup: "AB+", date: "2026-07-05", time: "14:00", status: "Scheduled" }
  ]
};

// Initialize localStorage if not present
if (!localStorage.getItem('hemoflow_db')) {
  localStorage.setItem('hemoflow_db', JSON.stringify(DEFAULT_LOCAL_DATABASE));
}

// Check backend connectivity
async function checkBackendConnection() {
  try {
    const res = await fetch(`${BACKEND_URL}/stats`, { method: 'GET', signal: AbortSignal.timeout(1500) });
    if (res.ok) {
      if (!useBackend) {
        useBackend = true;
        console.log('Connected to HemoFlow Express Backend.');
        if (onConnectionChangeCallback) onConnectionChangeCallback(true);
      }
      return true;
    }
  } catch (err) {
    // Fail silently, fallback to local storage
  }

  if (useBackend) {
    useBackend = false;
    console.log('Backend disconnected. Falling back to Local Storage.');
    if (onConnectionChangeCallback) onConnectionChangeCallback(false);
  }
  return false;
}

// Call on startup
checkBackendConnection();
// Check connection periodically
setInterval(checkBackendConnection, 5000);

function registerConnectionCallback(callback) {
  onConnectionChangeCallback = callback;
  callback(useBackend);
}

// Local Storage Helper Methods
function getLocalDB() {
  return JSON.parse(localStorage.getItem('hemoflow_db'));
}

function saveLocalDB(db) {
  localStorage.setItem('hemoflow_db', JSON.stringify(db));
}

function checkLocalEligibility(lastDonationDateStr) {
  if (!lastDonationDateStr) return 'Eligible';
  const lastDonation = new Date(lastDonationDateStr);
  if (isNaN(lastDonation.getTime())) return 'Eligible';
  const today = new Date();
  const diffTime = Math.abs(today - lastDonation);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays >= 56 ? 'Eligible' : 'Ineligible';
}

// Unified API Services
const api = {
  isBackendConnected: () => useBackend,
  onConnectionChange: registerConnectionCallback,

  // 1. STATS
  async getStats() {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/stats`);
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    // Local Storage logic for Stats
    const db = getLocalDB();
    const totalDonors = db.donors.length;
    
    // Inventory calculations
    const stockByGroup = { 'A+': 0, 'A-': 0, 'B+': 0, 'B-': 0, 'AB+': 0, 'AB-': 0, 'O+': 0, 'O-': 0 };
    let totalAvailableUnits = 0;
    let expiredUnitsCount = 0;
    const today = new Date();
    
    db.inventory.forEach(item => {
      if (item.status === 'Available') {
        const expDate = new Date(item.expiryDate);
        if (expDate < today) {
          item.status = 'Expired';
          expiredUnitsCount++;
        } else {
          stockByGroup[item.bloodGroup] = (stockByGroup[item.bloodGroup] || 0) + 1;
          totalAvailableUnits++;
        }
      } else if (item.status === 'Expired') {
        expiredUnitsCount++;
      }
    });
    saveLocalDB(db);

    const pendingRequests = db.requests.filter(r => r.status === 'Pending').length;
    const urgentRequests = db.requests.filter(r => r.status === 'Pending' && r.urgency === 'Urgent').length;
    const pendingAppointments = db.appointments.filter(a => a.status === 'Scheduled').length;

    const recentActivities = [];
    db.inventory.slice(-3).forEach(inv => {
      recentActivities.push({
        type: 'donation',
        message: `New bag (${inv.bloodGroup} - ${inv.componentType}) added to inventory.`,
        time: inv.collectionDate
      });
    });

    db.requests.slice(-3).forEach(reqItem => {
      recentActivities.push({
        type: 'request',
        message: `Request for ${reqItem.unitsRequired} unit(s) of ${reqItem.bloodGroup} ${reqItem.componentType} from ${reqItem.hospitalName} is ${reqItem.status}.`,
        time: reqItem.requestDate
      });
    });

    recentActivities.sort((a, b) => new Date(b.time) - new Date(a.time));

    return {
      totalDonors,
      totalAvailableUnits,
      expiredUnits: expiredUnitsCount,
      pendingRequests,
      urgentRequests,
      pendingAppointments,
      stockByGroup,
      recentActivities: recentActivities.slice(0, 5)
    };
  },

  // 2. DONORS
  async getDonors() {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/donors`);
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    db.donors.forEach(donor => {
      donor.status = checkLocalEligibility(donor.lastDonationDate);
    });
    saveLocalDB(db);
    return db.donors;
  },

  async addDonor(donorData) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/donors`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(donorData)
        });
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    const newDonor = {
      id: 'D' + (db.donors.length > 0 ? Math.max(...db.donors.map(d => parseInt(d.id.substring(1)) || 0)) + 1 : 1),
      ...donorData,
      lastDonationDate: donorData.lastDonationDate || '',
      medicalHistory: donorData.medicalHistory || 'None'
    };
    newDonor.status = checkLocalEligibility(newDonor.lastDonationDate);
    db.donors.push(newDonor);
    saveLocalDB(db);
    return newDonor;
  },

  async updateDonor(id, donorData) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/donors/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(donorData)
        });
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    const index = db.donors.findIndex(d => d.id === id);
    if (index === -1) throw new Error('Donor not found');
    
    db.donors[index] = {
      ...db.donors[index],
      ...donorData,
      id
    };
    db.donors[index].status = checkLocalEligibility(db.donors[index].lastDonationDate);
    saveLocalDB(db);
    return db.donors[index];
  },

  async deleteDonor(id) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/donors/${id}`, { method: 'DELETE' });
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    db.donors = db.donors.filter(d => d.id !== id);
    saveLocalDB(db);
    return { message: 'Donor deleted successfully', id };
  },

  // 3. INVENTORY
  async getInventory() {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/inventory`);
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    const today = new Date();
    db.inventory.forEach(item => {
      if (item.status === 'Available' && new Date(item.expiryDate) < today) {
        item.status = 'Expired';
      }
    });
    saveLocalDB(db);
    return db.inventory;
  },

  async addInventory(itemData) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/inventory`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(itemData)
        });
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    const newBag = {
      id: 'B' + (db.inventory.length > 0 ? Math.max(...db.inventory.map(b => parseInt(b.id.substring(1)) || 0)) + 1 : 1),
      ...itemData,
      status: 'Available'
    };
    db.inventory.push(newBag);

    // Update donor's last donation date
    if (newBag.donorId) {
      const donorIndex = db.donors.findIndex(d => d.id === newBag.donorId);
      if (donorIndex !== -1) {
        db.donors[donorIndex].lastDonationDate = newBag.collectionDate;
        db.donors[donorIndex].status = checkLocalEligibility(newBag.collectionDate);
      }
    }

    saveLocalDB(db);
    return newBag;
  },

  async deleteInventory(id) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/inventory/${id}`, { method: 'DELETE' });
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    db.inventory = db.inventory.filter(i => i.id !== id);
    saveLocalDB(db);
    return { message: 'Inventory item deleted successfully', id };
  },

  // 4. REQUESTS
  async getRequests() {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/requests`);
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    return db.requests;
  },

  async addRequest(reqData) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/requests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(reqData)
        });
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    const newRequest = {
      id: 'R' + (db.requests.length > 0 ? Math.max(...db.requests.map(r => parseInt(r.id.substring(1)) || 0)) + 1 : 1),
      ...reqData,
      unitsRequired: parseInt(reqData.unitsRequired),
      urgency: reqData.urgency || 'Normal',
      requestDate: reqData.requestDate || new Date().toISOString().split('T')[0],
      status: 'Pending'
    };
    db.requests.push(newRequest);
    saveLocalDB(db);
    return newRequest;
  },

  async approveRequest(id) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/requests/${id}/approve`, { method: 'PUT' });
        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || 'Approval failed');
        }
        return await res.json();
      } catch (err) {
        if (err.message.includes('stock') || err.message.includes('already')) throw err;
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    const reqIndex = db.requests.findIndex(r => r.id === id);
    if (reqIndex === -1) throw new Error('Request not found');
    const bloodRequest = db.requests[reqIndex];

    const compatibleBags = db.inventory.filter(item => 
      item.status === 'Available' &&
      item.bloodGroup === bloodRequest.bloodGroup &&
      item.componentType === bloodRequest.componentType &&
      new Date(item.expiryDate) >= new Date()
    );

    if (compatibleBags.length < bloodRequest.unitsRequired) {
      throw new Error(`Insufficient stock. Required: ${bloodRequest.unitsRequired} unit(s), Available: ${compatibleBags.length} unit(s) of ${bloodRequest.bloodGroup} ${bloodRequest.componentType}.`);
    }

    let allocated = 0;
    db.inventory.forEach(item => {
      if (allocated < bloodRequest.unitsRequired &&
          item.status === 'Available' &&
          item.bloodGroup === bloodRequest.bloodGroup &&
          item.componentType === bloodRequest.componentType &&
          new Date(item.expiryDate) >= new Date()) {
        item.status = 'Dispatched';
        allocated++;
      }
    });

    bloodRequest.status = 'Approved';
    saveLocalDB(db);
    return { message: 'Request approved locally', request: bloodRequest };
  },

  async rejectRequest(id) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/requests/${id}/reject`, { method: 'PUT' });
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    const reqIndex = db.requests.findIndex(r => r.id === id);
    if (reqIndex === -1) throw new Error('Request not found');
    db.requests[reqIndex].status = 'Rejected';
    saveLocalDB(db);
    return db.requests[reqIndex];
  },

  // 5. APPOINTMENTS
  async getAppointments() {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/appointments`);
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    return db.appointments;
  },

  async addAppointment(apptData) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/appointments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(apptData)
        });
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    const newAppointment = {
      id: 'A' + (db.appointments.length > 0 ? Math.max(...db.appointments.map(a => parseInt(a.id.substring(1)) || 0)) + 1 : 1),
      ...apptData,
      status: 'Scheduled'
    };
    db.appointments.push(newAppointment);
    saveLocalDB(db);
    return newAppointment;
  },

  async completeAppointment(id) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/appointments/${id}/complete`, { method: 'PUT' });
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    const index = db.appointments.findIndex(a => a.id === id);
    if (index === -1) throw new Error('Appointment not found');
    
    const appt = db.appointments[index];
    if (appt.status !== 'Scheduled') throw new Error('Appointment already completed/cancelled');

    appt.status = 'Completed';
    const todayStr = new Date().toISOString().split('T')[0];
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + 42); 
    const expiryDateStr = expiryDate.toISOString().split('T')[0];

    const newBag = {
      id: 'B' + (db.inventory.length > 0 ? Math.max(...db.inventory.map(b => parseInt(b.id.substring(1)) || 0)) + 1 : 1),
      donorId: appt.donorId,
      bloodGroup: appt.bloodGroup,
      componentType: 'Whole Blood',
      collectionDate: todayStr,
      expiryDate: expiryDateStr,
      status: 'Available'
    };
    db.inventory.push(newBag);

    const donorIndex = db.donors.findIndex(d => d.id === appt.donorId);
    if (donorIndex !== -1) {
      db.donors[donorIndex].lastDonationDate = todayStr;
      db.donors[donorIndex].status = checkLocalEligibility(todayStr);
    }

    saveLocalDB(db);
    return { message: 'Appointment marked completed locally', appointment: appt, inventoryItem: newBag };
  },

  async deleteAppointment(id) {
    if (useBackend) {
      try {
        const res = await fetch(`${BACKEND_URL}/appointments/${id}`, { method: 'DELETE' });
        return await res.json();
      } catch (err) {
        useBackend = false;
        if (onConnectionChangeCallback) onConnectionChangeCallback(false);
      }
    }

    const db = getLocalDB();
    db.appointments = db.appointments.filter(a => a.id !== id);
    saveLocalDB(db);
    return { message: 'Appointment deleted successfully', id };
  }
};

window.HemoFlowAPI = api;
