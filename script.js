// ===== QUẢN LÝ DỮ LIỆU LOCALSTORAGE =====
let transactions = JSON.parse(localStorage.getItem('app_transactions')) || [];
let settings = JSON.parse(localStorage.getItem('app_settings')) || {
  apiKey: '',
  carRate: 7.5,
  motoRate: 2.2,
  fuelPrice: 21000
};
let lastMealTotal = 0;
let expenseChart = null;
let currentVehicle = 'car';

// ===== HÀM TIỆN ÍCH =====
function formatMoney(num) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num || 0);
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 2600);
}

function saveTransactions() {
  localStorage.setItem('app_transactions', JSON.stringify(transactions));
}

function addTransactionItem(title, amount, type, category, date) {
  transactions.push({
    id: Date.now(),
    title,
    amount: Number(amount),
    type,
    category,
    date: date || new Date().toISOString().split('T')[0]
  });
  saveTransactions();
  renderExpenses();
}

// ===== CHUYỂN TAB (BOTTOM NAV) =====
const navBtns = document.querySelectorAll('.nav-btn');
const tabPanes = document.querySelectorAll('.tab-pane');
const headerTitle = document.getElementById('header-title');

navBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    navBtns.forEach(b => b.classList.remove('active'));
    tabPanes.forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.target).classList.add('active');
    headerTitle.textContent = btn.dataset.title;
  });
});

// ===== TAB 1: THU CHI & THỐNG KÊ =====
document.getElementById('tx-date').valueAsDate = new Date();

function renderExpenses() {
  const listEl = document.getElementById('tx-list');
  const emptyEl = document.getElementById('tx-empty');
  listEl.innerHTML = '';

  let totalIncome = 0;
  let totalExpense = 0;
  const categorySums = {};

  const sorted = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));

  sorted.forEach(tx => {
    if (tx.type === 'income') {
      totalIncome += tx.amount;
    } else {
      totalExpense += tx.amount;
      categorySums[tx.category] = (categorySums[tx.category] || 0) + tx.amount;
    }

    const div = document.createElement('div');
    div.className = `tx-item ${tx.type}`;
    div.innerHTML = `
      <div class="tx-info">
        <strong>${tx.title}</strong>
        <small>${formatDate(tx.date)} • ${tx.category}</small>
      </div>
      <div class="tx-right">
        <span class="tx-amount ${tx.type}">
          ${tx.type === 'income' ? '+' : '-'}${formatMoney(tx.amount)}
        </span>
        <button class="btn-del-tx" onclick="deleteTx(${tx.id})">×</button>
      </div>
    `;
    listEl.appendChild(div);
  });

  document.getElementById('total-balance').textContent = formatMoney(totalIncome - totalExpense);
  document.getElementById('total-income').textContent = `+${formatMoney(totalIncome)}`;
  document.getElementById('total-expense').textContent = `-${formatMoney(totalExpense)}`;
  emptyEl.classList.toggle('hidden', transactions.length > 0);

  renderChart(categorySums);
}

function renderChart(categorySums) {
  const canvas = document.getElementById('expense-chart');
  const emptyHint = document.getElementById('chart-empty');
  const labels = Object.keys(categorySums);
  const data = Object.values(categorySums);

  if (expenseChart) expenseChart.destroy();

  if (labels.length === 0) {
    canvas.classList.add('hidden');
    emptyHint.classList.remove('hidden');
    return;
  }

  canvas.classList.remove('hidden');
  emptyHint.classList.add('hidden');

  expenseChart = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: ['#ef4444', '#f59e0b', '#3b82f6', '#8b5cf6', '#10b981', '#64748b']
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' }
      }
    }
  });
}

document.getElementById('tx-form').addEventListener('submit', e => {
  e.preventDefault();
  const title = document.getElementById('tx-title').value.trim();
  const amount = document.getElementById('tx-amount').value;
  const type = document.getElementById('tx-type').value;
  const category = document.getElementById('tx-category').value;
  const date = document.getElementById('tx-date').value;

  if (!title || amount <= 0) return;
  addTransactionItem(title, amount, type, category, date);
  document.getElementById('tx-title').value = '';
  document.getElementById('tx-amount').value = '';
  showToast('Đã lưu giao dịch!');
});

window.deleteTx = function (id) {
  transactions = transactions.filter(t => t.id !== id);
  saveTransactions();
  renderExpenses();
  showToast('Đã xóa giao dịch');
};

document.getElementById('btn-clear-all').addEventListener('click', () => {
  if (transactions.length === 0) return;
  if (confirm('Xóa toàn bộ lịch sử thu chi?')) {
    transactions = [];
    saveTransactions();
    renderExpenses();
    showToast('Đã xóa tất cả');
  }
});

// ===== TAB 2: THỰC ĐƠN AI (GEMINI API) =====
document.getElementById('meal-form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!settings.apiKey) {
    showToast('Vui lòng nhập Gemini API Key ở tab Cài đặt!');
    return;
  }

  const budget = document.getElementById('meal-budget').value;
  const people = document.getElementById('meal-people').value;
  const note = document.getElementById('meal-note').value.trim() || 'Món Việt Nam gia đình dễ nấu';

  const loadingEl = document.getElementById('meal-loading');
  const resultEl = document.getElementById('meal-result');
  const genBtn = document.getElementById('btn-generate-meal');

  loadingEl.classList.remove('hidden');
  resultEl.classList.add('hidden');
  genBtn.disabled = true;

  const prompt = `Bạn là chuyên gia dinh dưỡng Việt Nam. Hãy gợi ý thực đơn 7 ngày (Thứ 2 đến Chủ Nhật) cho ${people} người ăn, tổng ngân sách khoảng ${budget} VNĐ/tuần. Ghi chú khẩu vị: ${note}.
Chỉ trả về DUY NHẤT dữ liệu JSON hợp lệ (không kèm markdown \`\`\`json), theo đúng cấu trúc:
{
  "tong_tien": 950000,
  "ngay": [
    {
      "ten_ngay": "Thứ 2",
      "bua_an": [
        {
          "bua": "Sáng",
          "ten_mon": "Phở gà",
          "gia_tien": 60000,
          "calo": 450,
          "chat_beo": 12,
          "dam": 28,
          "tinh_bot": 55
        }
      ]
    }
  ]
}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${settings.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );

    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Lỗi kết nối Gemini API');

    const rawText = data.candidates[0].content.parts[0].text;
    const plan = JSON.parse(rawText);
    renderMealPlan(plan);
    resultEl.classList.remove('hidden');
  } catch (err) {
    alert('Không thể tạo thực đơn: ' + err.message);
  } finally {
    loadingEl.classList.add('hidden');
    genBtn.disabled = false;
  }
});

function renderMealPlan(plan) {
  lastMealTotal = plan.tong_tien || 0;
  document.getElementById('meal-total-cost').textContent = formatMoney(lastMealTotal);

  const container = document.getElementById('meal-days-container');
  container.innerHTML = '';

  (plan.ngay || []).forEach(day => {
    const dayCard = document.createElement('div');
    dayCard.className = 'card day-card';
    const mealsHtml = (day.bua_an || []).map(m => `
      <div class="meal-item">
        <div class="meal-top">
          <span>${m.bua}: ${m.ten_mon}</span>
          <span class="meal-price">${formatMoney(m.gia_tien)}</span>
        </div>
        <div class="macro-tags">
          <span>🔥 ${m.calo} kcal</span>
          <span>🥑 Béo: ${m.chat_beo}g</span>
          <span>🥩 Đạm: ${m.dam}g</span>
          <span>🍚 Tinh bột: ${m.tinh_bot}g</span>
        </div>
      </div>
    `).join('');

    dayCard.innerHTML = `<h3>${day.ten_ngay}</h3>${mealsHtml}`;
    container.appendChild(dayCard);
  });
}

document.getElementById('btn-save-meal-expense').addEventListener('click', () => {
  if (lastMealTotal <= 0) return;
  addTransactionItem('Đi chợ thực đơn tuần (AI)', lastMealTotal, 'expense', 'Ăn uống');
  showToast('Đã ghi tổng tiền thực đơn vào mục Chi tiêu!');
});

// ===== TAB 3: TÍNH XĂNG XE =====
const vBtns = document.querySelectorAll('.v-btn');
const fuelDistanceEl = document.getElementById('fuel-distance');
const fuelRateEl = document.getElementById('fuel-rate');
const fuelPriceEl = document.getElementById('fuel-price');

function applyFuelDefaults() {
  fuelRateEl.value = currentVehicle === 'car' ? settings.carRate : settings.motoRate;
  fuelPriceEl.value = settings.fuelPrice;
  calcFuel();
}

function calcFuel() {
  const dist = Number(fuelDistanceEl.value) || 0;
  const rate = Number(fuelRateEl.value) || 0;
  const price = Number(fuelPriceEl.value) || 0;

  const liters = (dist * rate) / 100;
  const cost = Math.round(liters * price);

  document.getElementById('res-liters').textContent = `${liters.toFixed(2)} lít`;
  document.getElementById('res-fuel-cost').textContent = formatMoney(cost);
  return { dist, liters, cost };
}

vBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    vBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentVehicle = btn.dataset.vehicle;
    applyFuelDefaults();
  });
});

[fuelDistanceEl, fuelRateEl, fuelPriceEl].forEach(el => el.addEventListener('input', calcFuel));

document.getElementById('btn-save-fuel').addEventListener('click', () => {
  const { dist, cost } = calcFuel();
  if (cost <= 0) {
    showToast('Hãy nhập quãng đường (km) lớn hơn 0!');
    return;
  }
  const vehicleName = currentVehicle === 'car' ? 'Ô tô' : 'Xe máy';
  const note = document.getElementById('fuel-note').value.trim();
  const title = note ? `Xăng ${vehicleName} (${dist}km - ${note})` : `Xăng ${vehicleName} (${dist}km)`;

  addTransactionItem(title, cost, 'expense', 'Xăng xe');
  fuelDistanceEl.value = '';
  document.getElementById('fuel-note').value = '';
  calcFuel();
  showToast('Đã lưu chi phí xăng xe vào Thu chi!');
});

// ===== TAB 4: CÀI ĐẶT =====
function loadSettingsToUI() {
  document.getElementById('set-api-key').value = settings.apiKey || '';
  document.getElementById('set-car-rate').value = settings.carRate;
  document.getElementById('set-moto-rate').value = settings.motoRate;
  document.getElementById('set-fuel-price').value = settings.fuelPrice;
}

document.getElementById('btn-save-settings').addEventListener('click', () => {
  settings = {
    apiKey: document.getElementById('set-api-key').value.trim(),
    carRate: Number(document.getElementById('set-car-rate').value) || 7.5,
    motoRate: Number(document.getElementById('set-moto-rate').value) || 2.2,
    fuelPrice: Number(document.getElementById('set-fuel-price').value) || 21000
  };
  localStorage.setItem('app_settings', JSON.stringify(settings));
  applyFuelDefaults();
  showToast('Đã lưu cài đặt!');
});

// ===== KHỞI CHẠY LẦN ĐẦU =====
loadSettingsToUI();
applyFuelDefaults();
renderExpenses();