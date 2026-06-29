// HemoFlow Core UI Application Logic

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Lucide Icons
  lucide.createIcons();
  
  // Cache DOM elements
  const connectionBanner = document.getElementById('connection-banner');
  const connectionText = document.getElementById('connection-text');
  const pageTitle = document.getElementById('page-title');
  const navLinks = document.querySelectorAll('.nav-link');
  const sections = document.querySelectorAll('.content-section');
  const themeToggle = document.getElementById('theme-toggle');
  const themeIcon = document.getElementById('theme-icon');
  const themeText = document.getElementById('theme-text');
  
  // Active Tab/Section State
  let activeSection = 'dashboard-section';

  // State caches
  let donorsCache = [];
  let inventoryCache = [];
  let requestsCache = [];
  let appointmentsCache = [];

  // Theme Management
  // Default to Dark Mode. Check user preference if exists
  if (localStorage.getItem('theme') === 'light') {
    document.body.classList.add('light-theme');
    updateThemeUI(true);
  }

  themeToggle.addEventListener('click', () => {
    const isLight = document.body.classList.toggle('light-theme');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    updateThemeUI(isLight);
  });

  function updateThemeUI(isLight) {
    if (isLight) {
      themeIcon.setAttribute('data-lucide', 'moon');
      themeText.textContent = 'Dark Mode';
    } else {
      themeIcon.setAttribute('data-lucide', 'sun');
      themeText.textContent = 'Light Mode';
    }
    lucide.createIcons();
  }

  // Monitor API Connection State
  window.HemoFlowAPI.onConnectionChange((connected) => {
    if (connected) {
      connectionBanner.className = 'connection-banner connected';
      connectionText.textContent = 'Backend Online (REST API)';
    } else {
      connectionBanner.className = 'connection-banner offline';
      connectionText.textContent = 'Local Demo Mode (Offline)';
    }
    // Refresh current view when connection switches
    loadActiveSectionData();
  });

  // Navigation Logic
  navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      
      // Update sidebar active link
      navLinks.forEach(item => item.classList.remove('active'));
      link.classList.add('active');

      // Update active section visibility
      const targetSectionId = link.getAttribute('data-target');
      sections.forEach(sec => sec.classList.remove('active'));
      document.getElementById(targetSectionId).classList.add('active');

      // Update title text
      const name = link.querySelector('span').textContent;
      pageTitle.textContent = name;
      activeSection = targetSectionId;

      // Load section data
      loadActiveSectionData();
    });
  });

  // Router dispatcher
  function loadActiveSectionData() {
    switch (activeSection) {
      case 'dashboard-section':
        renderDashboard();
        break;
      case 'donors-section':
        loadDonors();
        break;
      case 'inventory-section':
        loadInventory();
        break;
      case 'requests-section':
        loadRequests();
        break;
      case 'appointments-section':
        loadAppointments();
        break;
      case 'compatibility-section':
        // Statics mostly, but can initialize controls
        initCompatibilitySection();
        break;
    }
  }

  // Helper: Toast Notifications
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let iconName = 'info';
    if (type === 'success') iconName = 'check-circle';
    if (type === 'error') iconName = 'alert-triangle';
    if (type === 'warning') iconName = 'alert-circle';

    toast.innerHTML = `
      <i data-lucide="${iconName}"></i>
      <span>${message}</span>
    `;
    
    container.appendChild(toast);
    lucide.createIcons();

    // Auto-remove after 4 seconds
    setTimeout(() => {
      toast.style.animation = 'slideOut 0.3s ease forwards';
      toast.addEventListener('animationend', () => toast.remove());
    }, 4000);
  }

  // --- DASHBOARD RENDER LOGIC ---
  async function renderDashboard() {
    try {
      const stats = await window.HemoFlowAPI.getStats();
      
      // Update counts
      document.getElementById('stat-available-units').textContent = stats.totalAvailableUnits;
      document.getElementById('stat-total-donors').textContent = stats.totalDonors;
      document.getElementById('stat-pending-requests').textContent = stats.pendingRequests;
      document.getElementById('stat-appointments').textContent = stats.pendingAppointments;
      
      // Update chart total stock badge
      document.getElementById('chart-total-count').textContent = `${stats.totalAvailableUnits} Bags`;

      // Render Blood Stock Bar Chart
      const chartContainer = document.getElementById('blood-stock-chart');
      chartContainer.innerHTML = '';

      const maxUnits = Math.max(...Object.values(stats.stockByGroup), 1);

      Object.entries(stats.stockByGroup).forEach(([group, units]) => {
        const percentage = (units / maxUnits) * 100;
        
        // Low Stock alert styling (0-1 units is critical)
        let alertStyle = '';
        if (units === 0) {
          alertStyle = 'opacity: 0.3;';
        }

        const barRow = document.createElement('div');
        barRow.className = 'chart-bar-row';
        barRow.style = alertStyle;

        barRow.innerHTML = `
          <div class="chart-bar-label">${group}</div>
          <div class="chart-bar-wrapper">
            <div class="chart-bar-fill" style="width: ${percentage}%; ${units <= 1 ? 'background: linear-gradient(135deg, #ef4444 0%, #b91c1c 100%);' : ''}"></div>
          </div>
          <div class="chart-bar-value" style="${units === 0 ? 'color: var(--accent-red); font-weight: 700;' : ''}">${units}</div>
        `;
        chartContainer.appendChild(barRow);
      });

      // Render Recent Operations
      const activityList = document.getElementById('activity-list');
      activityList.innerHTML = '';

      if (stats.recentActivities.length === 0) {
        activityList.innerHTML = '<div style="color: var(--text-muted); font-size: 14px; text-align: center; padding: 20px;">No recent operations.</div>';
      } else {
        stats.recentActivities.forEach(act => {
          const item = document.createElement('div');
          item.className = 'activity-item';

          const icon = act.type === 'donation' ? 'heart' : 'git-pull-request';

          item.innerHTML = `
            <div class="activity-badge ${act.type}">
              <i data-lucide="${icon}"></i>
            </div>
            <div class="activity-content">
              <span class="activity-text">${act.message}</span>
              <span class="activity-time">${act.time}</span>
            </div>
          `;
          activityList.appendChild(item);
        });
        lucide.createIcons();
      }

    } catch (err) {
      console.error('Error rendering dashboard:', err);
      showToast('Could not load stats data.', 'error');
    }
  }

  // --- DONORS SECTION LOGIC ---
  async function loadDonors() {
    try {
      donorsCache = await window.HemoFlowAPI.getDonors();
      filterAndRenderDonors();
    } catch (err) {
      showToast('Error loading donors.', 'error');
    }
  }

  const donorSearch = document.getElementById('donor-search');
  donorSearch.addEventListener('input', filterAndRenderDonors);

  function filterAndRenderDonors() {
    const query = donorSearch.value.toLowerCase();
    const tbody = document.getElementById('donors-table-body');
    tbody.innerHTML = '';

    const filtered = donorsCache.filter(d => 
      d.name.toLowerCase().includes(query) ||
      d.email.toLowerCase().includes(query) ||
      d.bloodGroup.toLowerCase().includes(query) ||
      d.id.toLowerCase().includes(query)
    );

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--text-muted);">No donors found.</td></tr>';
      return;
    }

    filtered.forEach(d => {
      const tr = document.createElement('tr');
      const isEligible = d.status === 'Eligible';
      
      tr.innerHTML = `
        <td><strong>${d.id}</strong></td>
        <td>${d.name}</td>
        <td><span class="badge ${isEligible ? 'approved' : 'urgent'}">${d.bloodGroup}</span></td>
        <td>${d.age} yrs / ${d.weight} kg</td>
        <td>
          <div style="font-size: 14px;">${d.contact}</div>
          <div style="font-size: 11px; color: var(--text-muted);">${d.email}</div>
        </td>
        <td>${d.lastDonationDate || 'Never'}</td>
        <td><span class="badge ${isEligible ? 'eligible' : 'ineligible'}">${d.status}</span></td>
        <td>
          <button class="btn-icon btn-icon-blue" onclick="editDonor('${d.id}')" title="Edit Profile"><i data-lucide="edit"></i></button>
          <button class="btn-icon btn-icon-danger" onclick="deleteDonor('${d.id}')" title="Delete"><i data-lucide="trash-2"></i></button>
          ${isEligible ? `<button class="btn-icon btn-icon-success" onclick="scheduleForDonor('${d.id}', '${d.name.replace(/'/g, "\\'")}', '${d.bloodGroup}')" title="Schedule Appointment"><i data-lucide="calendar"></i></button>` : ''}
        </td>
      `;
      tbody.appendChild(tr);
    });
    lucide.createIcons();
  }

  // --- INVENTORY SECTION LOGIC ---
  async function loadInventory() {
    try {
      inventoryCache = await window.HemoFlowAPI.getInventory();
      filterAndRenderInventory();
    } catch (err) {
      showToast('Error loading inventory.', 'error');
    }
  }

  const inventorySearch = document.getElementById('inventory-search');
  inventorySearch.addEventListener('input', filterAndRenderInventory);

  function filterAndRenderInventory() {
    const query = inventorySearch.value.toLowerCase();
    const tbody = document.getElementById('inventory-table-body');
    tbody.innerHTML = '';

    const filtered = inventoryCache.filter(item => 
      item.id.toLowerCase().includes(query) ||
      item.bloodGroup.toLowerCase().includes(query) ||
      item.componentType.toLowerCase().includes(query) ||
      item.status.toLowerCase().includes(query)
    );

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--text-muted);">No stock bags found.</td></tr>';
      return;
    }

    filtered.forEach(item => {
      const tr = document.createElement('tr');
      
      let statusClass = 'badge ';
      if (item.status === 'Available') statusClass += 'eligible';
      else if (item.status === 'Expired') statusClass += 'ineligible';
      else if (item.status === 'Dispatched') statusClass += 'normal';

      // Warning indicator for platelet expiration (Platelets shelf life is very short, usually 5 days)
      let warningText = '';
      if (item.status === 'Available' && item.componentType === 'Platelets') {
        const today = new Date();
        const exp = new Date(item.expiryDate);
        const daysLeft = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
        if (daysLeft >= 0 && daysLeft <= 2) {
          warningText = `<div style="font-size:11px; color:var(--accent-amber); font-weight:600;"><i data-lucide="alert-triangle" style="width:10px;height:10px;display:inline-block;margin-right:2px;"></i>Expires in ${daysLeft}d</div>`;
        }
      }

      tr.innerHTML = `
        <td><strong>${item.id}</strong></td>
        <td>${item.donorId ? `Donor ${item.donorId}` : 'Direct Donation'}</td>
        <td><span class="badge approved">${item.bloodGroup}</span></td>
        <td>${item.componentType}</td>
        <td>${item.collectionDate}</td>
        <td>
          <div>${item.expiryDate}</div>
          ${warningText}
        </td>
        <td><span class="${statusClass}">${item.status}</span></td>
        <td>
          <button class="btn-icon btn-icon-danger" onclick="deleteInventory('${item.id}')" title="Discard Bag"><i data-lucide="trash-2"></i></button>
        </td>
      `;
      tbody.appendChild(tr);
    });
    lucide.createIcons();
  }

  // --- REQUESTS SECTION LOGIC ---
  async function loadRequests() {
    try {
      requestsCache = await window.HemoFlowAPI.getRequests();
      inventoryCache = await window.HemoFlowAPI.getInventory();
      filterAndRenderRequests();
    } catch (err) {
      showToast('Error loading requests.', 'error');
    }
  }

  const requestsSearch = document.getElementById('requests-search');
  requestsSearch.addEventListener('input', filterAndRenderRequests);

  function filterAndRenderRequests() {
    const query = requestsSearch.value.toLowerCase();
    const tbody = document.getElementById('requests-table-body');
    tbody.innerHTML = '';

    const filtered = requestsCache.filter(r => 
      r.hospitalName.toLowerCase().includes(query) ||
      r.bloodGroup.toLowerCase().includes(query) ||
      r.componentType.toLowerCase().includes(query) ||
      r.status.toLowerCase().includes(query)
    );

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; color: var(--text-muted);">No requests found.</td></tr>';
      return;
    }

    filtered.forEach(r => {
      const tr = document.createElement('tr');
      const isUrgent = r.urgency === 'Urgent';
      
      let statusClass = 'badge ';
      if (r.status === 'Pending') statusClass += 'pending';
      else if (r.status === 'Approved') statusClass += 'eligible';
      else if (r.status === 'Rejected') statusClass += 'ineligible';

      // compatibility stock helper count
      const compatibleCount = r.status === 'Pending' 
        ? inventoryCache.filter(bag => 
            bag.status === 'Available' && 
            bag.bloodGroup === r.bloodGroup && 
            bag.componentType === r.componentType &&
            new Date(bag.expiryDate) >= new Date()
          ).length
        : '-';

      const showActions = r.status === 'Pending';
      const hasCompatibleStock = r.status === 'Pending' && compatibleCount >= r.unitsRequired;

      tr.innerHTML = `
        <td><strong>${r.id}</strong></td>
        <td>${r.hospitalName}</td>
        <td><span class="badge approved">${r.bloodGroup}</span></td>
        <td>${r.componentType}</td>
        <td>${r.unitsRequired} unit(s)</td>
        <td><span class="badge ${isUrgent ? 'urgent' : 'normal'}">${r.urgency}</span></td>
        <td>${r.requestDate}</td>
        <td><span class="${statusClass}">${r.status}</span></td>
        <td>
          ${showActions ? `
            <button class="btn-icon btn-icon-success" onclick="approveRequest('${r.id}')" title="Approve & Dispatch" ${!hasCompatibleStock ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : ''}>
              <i data-lucide="check"></i>
            </button>
            <button class="btn-icon btn-icon-danger" onclick="rejectRequest('${r.id}')" title="Reject">
              <i data-lucide="x"></i>
            </button>
            <div style="font-size:10px; margin-top:4px; color: ${hasCompatibleStock ? 'var(--accent-green)' : 'var(--accent-red)'}">
              ${hasCompatibleStock ? 'Stock available' : `Insufficient stock (${compatibleCount} available)`}
            </div>
          ` : '<span style="color:var(--text-muted); font-size:12px;">Processed</span>'}
        </td>
      `;
      tbody.appendChild(tr);
    });
    lucide.createIcons();
  }

  // --- APPOINTMENTS SECTION LOGIC ---
  async function loadAppointments() {
    try {
      appointmentsCache = await window.HemoFlowAPI.getAppointments();
      filterAndRenderAppointments();
    } catch (err) {
      showToast('Error loading appointments.', 'error');
    }
  }

  const appointmentsSearch = document.getElementById('appointments-search');
  appointmentsSearch.addEventListener('input', filterAndRenderAppointments);

  function filterAndRenderAppointments() {
    const query = appointmentsSearch.value.toLowerCase();
    const tbody = document.getElementById('appointments-table-body');
    tbody.innerHTML = '';

    const filtered = appointmentsCache.filter(a => 
      a.donorName.toLowerCase().includes(query) ||
      a.bloodGroup.toLowerCase().includes(query) ||
      a.status.toLowerCase().includes(query)
    );

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">No appointments scheduled.</td></tr>';
      return;
    }

    filtered.forEach(a => {
      const tr = document.createElement('tr');
      const isScheduled = a.status === 'Scheduled';
      
      let statusClass = 'badge ';
      if (a.status === 'Scheduled') statusClass += 'pending';
      else if (a.status === 'Completed') statusClass += 'eligible';
      else if (a.status === 'Cancelled') statusClass += 'ineligible';

      tr.innerHTML = `
        <td><strong>${a.id}</strong></td>
        <td>${a.donorName} <span style="font-size:11px; color:var(--text-muted);">(${a.donorId})</span></td>
        <td><span class="badge approved">${a.bloodGroup}</span></td>
        <td>${a.date}</td>
        <td>${a.time}</td>
        <td><span class="${statusClass}">${a.status}</span></td>
        <td>
          ${isScheduled ? `
            <button class="btn-icon btn-icon-success" onclick="completeAppointment('${a.id}')" title="Complete (Record Donation)"><i data-lucide="check"></i></button>
            <button class="btn-icon btn-icon-danger" onclick="deleteAppointment('${a.id}')" title="Cancel Appointment"><i data-lucide="x"></i></button>
          ` : '-'}
        </td>
      `;
      tbody.appendChild(tr);
    });
    lucide.createIcons();
  }

  // --- COMPATIBILITY SECTION & TOOL LOGIC ---
  function initCompatibilitySection() {
    const checkerRecipient = document.getElementById('checker-recipient');
    const checkerDonor = document.getElementById('checker-donor');
    const btnCheckCompat = document.getElementById('btn-check-compat');
    const resultBox = document.getElementById('compatibility-result-box');

    // Remove existing listener (if any) to prevent duplication
    btnCheckCompat.replaceWith(btnCheckCompat.cloneNode(true));
    
    // Grab it again
    const newBtnCheckCompat = document.getElementById('btn-check-compat');
    newBtnCheckCompat.addEventListener('click', () => {
      const rec = checkerRecipient.value;
      const don = checkerDonor.value;
      
      const compatible = checkBloodCompatibility(don, rec);
      
      resultBox.style.display = 'block';
      if (compatible) {
        resultBox.innerHTML = `
          <div class="matching-result-item compatible" style="background: rgba(16, 185, 129, 0.08);">
            <div style="font-weight: 700; color: var(--accent-green); margin-bottom: 4px;">COMPATIBLE MATCH</div>
            <div style="font-size: 14px;">Donor <strong>${don}</strong> can donate red blood cells to Recipient <strong>${rec}</strong>.</div>
          </div>
        `;
      } else {
        resultBox.innerHTML = `
          <div class="matching-result-item" style="border-left: 3px solid #ef4444; background: rgba(239, 68, 68, 0.08);">
            <div style="font-weight: 700; color: #ef4444; margin-bottom: 4px;">INCOMPATIBLE</div>
            <div style="font-size: 14px;">Donor <strong>${don}</strong> cannot donate red blood cells to Recipient <strong>${rec}</strong> due to antibody reaction.</div>
          </div>
        `;
      }
    });
  }

  // Standard RBC blood compatibility matching table
  function checkBloodCompatibility(donor, recipient) {
    const rules = {
      'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
      'O+': ['O+', 'A+', 'B+', 'AB+'],
      'A-': ['A-', 'A+', 'AB-', 'AB+'],
      'A+': ['A+', 'AB+'],
      'B-': ['B-', 'B+', 'AB-', 'AB+'],
      'B+': ['B+', 'AB+'],
      'AB-': ['AB-', 'AB+'],
      'AB+': ['AB+']
    };

    return rules[donor] ? rules[donor].includes(recipient) : false;
  }

  // --- ACTIONS (EXPOSED TO WINDOW FOR CLICK EVENT WRAPPER) ---
  
  // MODAL TRIGGER CONTROLS
  window.openModal = function(id) {
    document.getElementById(id).classList.add('active');
  };

  window.closeModal = function(id) {
    document.getElementById(id).classList.remove('active');
  };

  // Add Donor
  const btnAddDonor = document.getElementById('btn-add-donor');
  btnAddDonor.addEventListener('click', () => {
    document.getElementById('donor-modal-title').textContent = 'Add New Donor';
    document.getElementById('donor-form-id').value = '';
    document.getElementById('donor-form').reset();
    
    // Set default values
    const dateInput = document.getElementById('donor-last-donation');
    dateInput.value = '';
    
    openModal('donor-modal');
  });

  const donorForm = document.getElementById('donor-form');
  donorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const id = document.getElementById('donor-form-id').value;
    const donorData = {
      name: document.getElementById('donor-name').value,
      bloodGroup: document.getElementById('donor-blood-group').value,
      age: parseInt(document.getElementById('donor-age').value),
      weight: parseInt(document.getElementById('donor-weight').value),
      contact: document.getElementById('donor-contact').value,
      email: document.getElementById('donor-email').value,
      lastDonationDate: document.getElementById('donor-last-donation').value,
      medicalHistory: document.getElementById('donor-medical').value
    };

    try {
      if (id) {
        // Edit mode
        await window.HemoFlowAPI.updateDonor(id, donorData);
        showToast('Donor profile updated successfully!', 'success');
      } else {
        // New mode
        await window.HemoFlowAPI.addDonor(donorData);
        showToast('New donor added successfully!', 'success');
      }
      closeModal('donor-modal');
      loadDonors();
    } catch (err) {
      showToast('Error saving donor.', 'error');
    }
  });

  window.editDonor = function(id) {
    const donor = donorsCache.find(d => d.id === id);
    if (!donor) return;

    document.getElementById('donor-modal-title').textContent = 'Edit Donor Profile';
    document.getElementById('donor-form-id').value = donor.id;
    document.getElementById('donor-name').value = donor.name;
    document.getElementById('donor-blood-group').value = donor.bloodGroup;
    document.getElementById('donor-age').value = donor.age;
    document.getElementById('donor-weight').value = donor.weight;
    document.getElementById('donor-contact').value = donor.contact;
    document.getElementById('donor-email').value = donor.email;
    document.getElementById('donor-last-donation').value = donor.lastDonationDate || '';
    document.getElementById('donor-medical').value = donor.medicalHistory || 'None';

    openModal('donor-modal');
  };

  window.deleteDonor = async function(id) {
    if (confirm(`Are you sure you want to delete donor ${id}?`)) {
      try {
        await window.HemoFlowAPI.deleteDonor(id);
        showToast('Donor deleted successfully.', 'warning');
        loadDonors();
      } catch (err) {
        showToast('Error deleting donor.', 'error');
      }
    }
  };

  // Add Inventory Bag
  const btnAddInventory = document.getElementById('btn-add-inventory');
  btnAddInventory.addEventListener('click', async () => {
    const donorSelect = document.getElementById('inv-donor-id');
    donorSelect.innerHTML = '<option value="">-- Guest / Unknown Donor --</option>';

    // Load available donors cache to match details
    try {
      const donors = await window.HemoFlowAPI.getDonors();
      donors.forEach(d => {
        donorSelect.innerHTML += `<option value="${d.id}">${d.name} (${d.id}) - ${d.bloodGroup}</option>`;
      });
    } catch (err) {
      // Fallback
    }

    const todayStr = new Date().toISOString().split('T')[0];
    document.getElementById('inv-collection-date').value = todayStr;
    
    // Auto fill default expiry (42 days Whole Blood)
    const expDate = new Date();
    expDate.setDate(expDate.getDate() + 42);
    document.getElementById('inv-expiry-date').value = expDate.toISOString().split('T')[0];

    // Autoselect blood group when donor changes
    donorSelect.addEventListener('change', () => {
      const selectedId = donorSelect.value;
      if (selectedId) {
        const matchingDonor = donorsCache.find(d => d.id === selectedId);
        if (matchingDonor) {
          document.getElementById('inv-blood-group').value = matchingDonor.bloodGroup;
        }
      }
    });

    openModal('inventory-modal');
  });

  // Autocalculate expiry date based on component type selection in Record form
  const componentSelect = document.getElementById('inv-component');
  componentSelect.addEventListener('change', () => {
    const component = componentSelect.value;
    const collDateVal = document.getElementById('inv-collection-date').value;
    if (!collDateVal) return;
    
    const collection = new Date(collDateVal);
    let shelfLife = 42; // default whole blood
    if (component === 'Red Blood Cells') shelfLife = 42;
    else if (component === 'Platelets') shelfLife = 5; // platelets shelf life is short (5 days)
    else if (component === 'Plasma') shelfLife = 365; // plasma lasts 1 year frozen

    const expDate = new Date(collection);
    expDate.setDate(expDate.getDate() + shelfLife);
    document.getElementById('inv-expiry-date').value = expDate.toISOString().split('T')[0];
  });

  const inventoryForm = document.getElementById('inventory-form');
  inventoryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const itemData = {
      donorId: document.getElementById('inv-donor-id').value,
      bloodGroup: document.getElementById('inv-blood-group').value,
      componentType: document.getElementById('inv-component').value,
      collectionDate: document.getElementById('inv-collection-date').value,
      expiryDate: document.getElementById('inv-expiry-date').value
    };

    try {
      await window.HemoFlowAPI.addInventory(itemData);
      showToast('Blood bag recorded into stock successfully!', 'success');
      closeModal('inventory-modal');
      loadInventory();
    } catch (err) {
      showToast('Error saving inventory bag.', 'error');
    }
  });

  window.deleteInventory = async function(id) {
    if (confirm(`Are you sure you want to discard bag ${id}?`)) {
      try {
        await window.HemoFlowAPI.deleteInventory(id);
        showToast('Blood unit discarded from stock.', 'warning');
        loadInventory();
      } catch (err) {
        showToast('Error discarding inventory bag.', 'error');
      }
    }
  };

  // Add Requests
  const btnAddRequest = document.getElementById('btn-add-request');
  btnAddRequest.addEventListener('click', () => {
    document.getElementById('request-form').reset();
    openModal('request-modal');
  });

  const requestForm = document.getElementById('request-form');
  requestForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const reqData = {
      hospitalName: document.getElementById('req-hospital').value,
      bloodGroup: document.getElementById('req-blood-group').value,
      componentType: document.getElementById('req-component').value,
      unitsRequired: parseInt(document.getElementById('req-units').value),
      urgency: document.getElementById('req-urgency').value,
      requestDate: new Date().toISOString().split('T')[0]
    };

    try {
      await window.HemoFlowAPI.addRequest(reqData);
      showToast('Blood request submitted successfully!', 'success');
      closeModal('request-modal');
      loadRequests();
    } catch (err) {
      showToast('Error saving request.', 'error');
    }
  });

  window.approveRequest = async function(id) {
    try {
      const res = await window.HemoFlowAPI.approveRequest(id);
      showToast(res.message || 'Request approved successfully and bags dispatched!', 'success');
      loadRequests();
    } catch (err) {
      showToast(err.message || 'Failed to approve request.', 'error');
    }
  };

  window.rejectRequest = async function(id) {
    if (confirm('Are you sure you want to reject this request?')) {
      try {
        await window.HemoFlowAPI.rejectRequest(id);
        showToast('Request status marked Rejected.', 'warning');
        loadRequests();
      } catch (err) {
        showToast('Error rejecting request.', 'error');
      }
    }
  };

  // Add Appointments
  const btnAddAppointment = document.getElementById('btn-add-appointment');
  btnAddAppointment.addEventListener('click', async () => {
    const donorSelect = document.getElementById('appt-donor-id');
    donorSelect.innerHTML = '<option value="" disabled selected>-- Select Donor --</option>';

    try {
      const donors = await window.HemoFlowAPI.getDonors();
      // filter only eligible donors
      const eligibleDonors = donors.filter(d => d.status === 'Eligible');
      
      if (eligibleDonors.length === 0) {
        donorSelect.innerHTML = '<option value="" disabled>No eligible donors currently</option>';
      } else {
        eligibleDonors.forEach(d => {
          donorSelect.innerHTML += `<option value="${d.id}">${d.name} (${d.id}) - ${d.bloodGroup}</option>`;
        });
      }
    } catch (err) {
      // Fallback
    }

    // set minimum date to tomorrow
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    document.getElementById('appt-date').value = tomorrow.toISOString().split('T')[0];
    document.getElementById('appt-date').min = tomorrow.toISOString().split('T')[0];
    document.getElementById('appt-time').value = '09:00';

    openModal('appointment-modal');
  });

  window.scheduleForDonor = function(id, name, group) {
    const donorSelect = document.getElementById('appt-donor-id');
    donorSelect.innerHTML = `<option value="${id}" selected>${name} (${id}) - ${group}</option>`;
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    document.getElementById('appt-date').value = tomorrow.toISOString().split('T')[0];
    document.getElementById('appt-time').value = '09:00';

    openModal('appointment-modal');
  };

  const appointmentForm = document.getElementById('appointment-form');
  appointmentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const selectedId = document.getElementById('appt-donor-id').value;
    let selectedDonor = donorsCache.find(d => d.id === selectedId);
    
    if (!selectedDonor) {
      // Re-fetch or reconstruct if cache missed
      try {
        const donors = await window.HemoFlowAPI.getDonors();
        selectedDonor = donors.find(d => d.id === selectedId);
      } catch (e) {}
    }

    const apptData = {
      donorId: selectedId,
      donorName: selectedDonor ? selectedDonor.name : 'Unknown Donor',
      bloodGroup: selectedDonor ? selectedDonor.bloodGroup : 'O+',
      date: document.getElementById('appt-date').value,
      time: document.getElementById('appt-time').value
    };

    try {
      await window.HemoFlowAPI.addAppointment(apptData);
      showToast('Donation appointment scheduled!', 'success');
      closeModal('appointment-modal');
      loadAppointments();
    } catch (err) {
      showToast('Error scheduling appointment.', 'error');
    }
  });

  window.completeAppointment = async function(id) {
    try {
      const res = await window.HemoFlowAPI.completeAppointment(id);
      showToast(res.message || 'Appointment completed! Whole blood unit added to inventory.', 'success');
      loadAppointments();
    } catch (err) {
      showToast(err.message || 'Error completing appointment.', 'error');
    }
  };

  window.deleteAppointment = async function(id) {
    if (confirm('Cancel this scheduled appointment?')) {
      try {
        await window.HemoFlowAPI.deleteAppointment(id);
        showToast('Appointment cancelled.', 'warning');
        loadAppointments();
      } catch (err) {
        showToast('Error deleting appointment.', 'error');
      }
    }
  };

  // Initial Load
  loadActiveSectionData();
});
