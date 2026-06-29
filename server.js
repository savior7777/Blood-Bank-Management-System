const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;
const DB_FILE = path.join(__dirname, 'database.json');

// Middleware
app.use(cors());
app.use(express.json());

// Helper function to read the database file
function readDatabase() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      // Return empty structures if file doesn't exist
      return { donors: [], inventory: [], requests: [], appointments: [] };
    }
    const data = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading database:', error);
    return { donors: [], inventory: [], requests: [], appointments: [] };
  }
}

// Helper function to write to database file
function writeDatabase(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (error) {
    console.error('Error writing to database:', error);
  }
}

// Helper: Calculate eligibility status based on last donation date (56 days rule)
function checkEligibility(lastDonationDateStr) {
  if (!lastDonationDateStr) return 'Eligible';
  
  const lastDonation = new Date(lastDonationDateStr);
  if (isNaN(lastDonation.getTime())) return 'Eligible';
  
  const today = new Date();
  const diffTime = Math.abs(today - lastDonation);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  return diffDays >= 56 ? 'Eligible' : 'Ineligible';
}

// --- API ENDPOINTS ---

// 1. STATS ENDPOINT
app.get('/api/stats', (req, res) => {
  const db = readDatabase();
  
  // Total donors count
  const totalDonors = db.donors.length;
  
  // Stock details by blood group
  const stockByGroup = {
    'A+': 0, 'A-': 0, 'B+': 0, 'B-': 0,
    'AB+': 0, 'AB-': 0, 'O+': 0, 'O-': 0
  };
  
  // Expiry tracking (Expired vs Available)
  let totalAvailableUnits = 0;
  let expiredUnitsCount = 0;
  const today = new Date();
  
  db.inventory.forEach(item => {
    if (item.status === 'Available') {
      const expDate = new Date(item.expiryDate);
      if (expDate < today) {
        item.status = 'Expired'; // Auto update in memory
        expiredUnitsCount++;
      } else {
        stockByGroup[item.bloodGroup] = (stockByGroup[item.bloodGroup] || 0) + 1;
        totalAvailableUnits++;
      }
    } else if (item.status === 'Expired') {
      expiredUnitsCount++;
    }
  });
  
  // Save database if status updated to Expired
  writeDatabase(db);

  // Requests breakdown
  const pendingRequests = db.requests.filter(r => r.status === 'Pending').length;
  const urgentRequests = db.requests.filter(r => r.status === 'Pending' && r.urgency === 'Urgent').length;

  // Active appointments
  const pendingAppointments = db.appointments.filter(a => a.status === 'Scheduled').length;

  // Recent activities list
  const recentActivities = [];
  
  // Collect donation history points
  db.inventory.slice(-3).forEach(inv => {
    recentActivities.push({
      type: 'donation',
      message: `New bag (${inv.bloodGroup} - ${inv.componentType}) added to inventory.`,
      time: inv.collectionDate
    });
  });

  // Collect request actions
  db.requests.slice(-3).forEach(reqItem => {
    recentActivities.push({
      type: 'request',
      message: `Request for ${reqItem.unitsRequired} unit(s) of ${reqItem.bloodGroup} ${reqItem.componentType} from ${reqItem.hospitalName} is ${reqItem.status}.`,
      time: reqItem.requestDate
    });
  });

  // Sort activities by time descending
  recentActivities.sort((a, b) => new Date(b.time) - new Date(a.time));

  res.json({
    totalDonors,
    totalAvailableUnits,
    expiredUnits: expiredUnitsCount,
    pendingRequests,
    urgentRequests,
    pendingAppointments,
    stockByGroup,
    recentActivities: recentActivities.slice(0, 5)
  });
});

// 2. DONORS ENDPOINTS
app.get('/api/donors', (req, res) => {
  const db = readDatabase();
  // Recalculate eligibility on the fly based on current date
  db.donors.forEach(donor => {
    donor.status = checkEligibility(donor.lastDonationDate);
  });
  writeDatabase(db);
  res.json(db.donors);
});

app.post('/api/donors', (req, res) => {
  const db = readDatabase();
  const newDonor = {
    id: 'D' + (db.donors.length > 0 ? Math.max(...db.donors.map(d => parseInt(d.id.substring(1)) || 0)) + 1 : 1),
    name: req.body.name,
    bloodGroup: req.body.bloodGroup,
    age: parseInt(req.body.age),
    weight: parseInt(req.body.weight),
    contact: req.body.contact,
    email: req.body.email,
    lastDonationDate: req.body.lastDonationDate || '',
    medicalHistory: req.body.medicalHistory || 'None'
  };
  
  newDonor.status = checkEligibility(newDonor.lastDonationDate);
  db.donors.push(newDonor);
  writeDatabase(db);
  res.status(201).json(newDonor);
});

app.put('/api/donors/:id', (req, res) => {
  const db = readDatabase();
  const index = db.donors.findIndex(d => d.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Donor not found' });
  
  db.donors[index] = {
    ...db.donors[index],
    ...req.body,
    id: req.params.id // lock id
  };
  db.donors[index].status = checkEligibility(db.donors[index].lastDonationDate);
  
  writeDatabase(db);
  res.json(db.donors[index]);
});

app.delete('/api/donors/:id', (req, res) => {
  const db = readDatabase();
  const initialLength = db.donors.length;
  db.donors = db.donors.filter(d => d.id !== req.params.id);
  
  if (db.donors.length === initialLength) {
    return res.status(404).json({ error: 'Donor not found' });
  }
  
  writeDatabase(db);
  res.json({ message: 'Donor deleted successfully', id: req.params.id });
});

// 3. INVENTORY ENDPOINTS
app.get('/api/inventory', (req, res) => {
  const db = readDatabase();
  const today = new Date();
  
  // Auto-expire items
  db.inventory.forEach(item => {
    if (item.status === 'Available' && new Date(item.expiryDate) < today) {
      item.status = 'Expired';
    }
  });
  writeDatabase(db);
  res.json(db.inventory);
});

app.post('/api/inventory', (req, res) => {
  const db = readDatabase();
  
  const newBag = {
    id: 'B' + (db.inventory.length > 0 ? Math.max(...db.inventory.map(b => parseInt(b.id.substring(1)) || 0)) + 1 : 1),
    donorId: req.body.donorId || '',
    bloodGroup: req.body.bloodGroup,
    componentType: req.body.componentType,
    collectionDate: req.body.collectionDate,
    expiryDate: req.body.expiryDate,
    status: 'Available'
  };

  db.inventory.push(newBag);
  
  // Update the donor's last donation date if donorId matches
  if (newBag.donorId) {
    const donorIndex = db.donors.findIndex(d => d.id === newBag.donorId);
    if (donorIndex !== -1) {
      db.donors[donorIndex].lastDonationDate = newBag.collectionDate;
      db.donors[donorIndex].status = checkEligibility(newBag.collectionDate);
    }
  }

  writeDatabase(db);
  res.status(201).json(newBag);
});

app.put('/api/inventory/:id', (req, res) => {
  const db = readDatabase();
  const index = db.inventory.findIndex(b => b.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Inventory item not found' });

  db.inventory[index] = {
    ...db.inventory[index],
    ...req.body,
    id: req.params.id
  };

  writeDatabase(db);
  res.json(db.inventory[index]);
});

app.delete('/api/inventory/:id', (req, res) => {
  const db = readDatabase();
  const initialLength = db.inventory.length;
  db.inventory = db.inventory.filter(b => b.id !== req.params.id);

  if (db.inventory.length === initialLength) {
    return res.status(404).json({ error: 'Inventory item not found' });
  }

  writeDatabase(db);
  res.json({ message: 'Inventory item deleted successfully', id: req.params.id });
});

// 4. REQUESTS ENDPOINTS
app.get('/api/requests', (req, res) => {
  const db = readDatabase();
  res.json(db.requests);
});

app.post('/api/requests', (req, res) => {
  const db = readDatabase();
  const newRequest = {
    id: 'R' + (db.requests.length > 0 ? Math.max(...db.requests.map(r => parseInt(r.id.substring(1)) || 0)) + 1 : 1),
    hospitalName: req.body.hospitalName,
    bloodGroup: req.body.bloodGroup,
    componentType: req.body.componentType,
    unitsRequired: parseInt(req.body.unitsRequired),
    urgency: req.body.urgency || 'Normal',
    requestDate: req.body.requestDate || new Date().toISOString().split('T')[0],
    status: 'Pending'
  };

  db.requests.push(newRequest);
  writeDatabase(db);
  res.status(201).json(newRequest);
});

// Approve Request - deducts compatible units from inventory
app.put('/api/requests/:id/approve', (req, res) => {
  const db = readDatabase();
  const reqIndex = db.requests.findIndex(r => r.id === req.params.id);
  if (reqIndex === -1) return res.status(404).json({ error: 'Request not found' });
  
  const bloodRequest = db.requests[reqIndex];
  if (bloodRequest.status !== 'Pending') {
    return res.status(400).json({ error: `Request has already been ${bloodRequest.status.toLowerCase()}` });
  }

  // Find compatible available bags in stock (Exact match and compatibility rules)
  // Let's implement basic direct group match first for specific component types
  const compatibleBags = db.inventory.filter(item => 
    item.status === 'Available' &&
    item.bloodGroup === bloodRequest.bloodGroup &&
    item.componentType === bloodRequest.componentType &&
    new Date(item.expiryDate) >= new Date()
  );

  if (compatibleBags.length < bloodRequest.unitsRequired) {
    return res.status(400).json({ 
      error: `Insufficient stock. Required: ${bloodRequest.unitsRequired} unit(s), Available: ${compatibleBags.length} unit(s) of ${bloodRequest.bloodGroup} ${bloodRequest.componentType}.` 
    });
  }

  // Deduct/dispatch the blood bags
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

  // Mark request as Approved
  bloodRequest.status = 'Approved';
  
  writeDatabase(db);
  res.json({ message: 'Request approved and blood units dispatched', request: bloodRequest });
});

// Reject Request
app.put('/api/requests/:id/reject', (req, res) => {
  const db = readDatabase();
  const reqIndex = db.requests.findIndex(r => r.id === req.params.id);
  if (reqIndex === -1) return res.status(404).json({ error: 'Request not found' });

  db.requests[reqIndex].status = 'Rejected';
  writeDatabase(db);
  res.json(db.requests[reqIndex]);
});

// 5. APPOINTMENTS ENDPOINTS
app.get('/api/appointments', (req, res) => {
  const db = readDatabase();
  res.json(db.appointments);
});

app.post('/api/appointments', (req, res) => {
  const db = readDatabase();
  const newAppointment = {
    id: 'A' + (db.appointments.length > 0 ? Math.max(...db.appointments.map(a => parseInt(a.id.substring(1)) || 0)) + 1 : 1),
    donorId: req.body.donorId,
    donorName: req.body.donorName,
    bloodGroup: req.body.bloodGroup,
    date: req.body.date,
    time: req.body.time,
    status: 'Scheduled'
  };

  db.appointments.push(newAppointment);
  writeDatabase(db);
  res.status(201).json(newAppointment);
});

app.put('/api/appointments/:id', (req, res) => {
  const db = readDatabase();
  const index = db.appointments.findIndex(a => a.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Appointment not found' });

  db.appointments[index] = {
    ...db.appointments[index],
    ...req.body,
    id: req.params.id
  };

  writeDatabase(db);
  res.json(db.appointments[index]);
});

// Complete Appointment -> Add a blood bag to inventory
app.put('/api/appointments/:id/complete', (req, res) => {
  const db = readDatabase();
  const index = db.appointments.findIndex(a => a.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Appointment not found' });

  const appt = db.appointments[index];
  if (appt.status !== 'Scheduled') {
    return res.status(400).json({ error: `Appointment already ${appt.status.toLowerCase()}` });
  }

  // Update appointment status to Completed
  appt.status = 'Completed';

  // Create new inventory bag
  const todayStr = new Date().toISOString().split('T')[0];
  
  // Calculate expiry date depending on component type (let's assume Whole Blood - 42 days shelf life)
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

  // Update donor last donation date
  const donorIndex = db.donors.findIndex(d => d.id === appt.donorId);
  if (donorIndex !== -1) {
    db.donors[donorIndex].lastDonationDate = todayStr;
    db.donors[donorIndex].status = checkEligibility(todayStr);
  }

  writeDatabase(db);
  res.json({ message: 'Appointment marked as completed. Blood added to stock.', appointment: appt, inventoryItem: newBag });
});

app.delete('/api/appointments/:id', (req, res) => {
  const db = readDatabase();
  const initialLength = db.appointments.length;
  db.appointments = db.appointments.filter(a => a.id !== req.params.id);

  if (db.appointments.length === initialLength) {
    return res.status(404).json({ error: 'Appointment not found' });
  }

  writeDatabase(db);
  res.json({ message: 'Appointment deleted successfully', id: req.params.id });
});

// Start server
app.listen(PORT, () => {
  console.log(`HemoFlow Backend running on port ${PORT}`);
});
