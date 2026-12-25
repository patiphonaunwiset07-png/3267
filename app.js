(() => {
  'use strict';

  const STORAGE_KEY = 'comed_gift_2027_records_v2';
  const MY_TICKET_KEY = 'comed_gift_2027_my_ticket';
  const STAFF_PIN = '1234';

  let state = {
    records: JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'),
    myTicketId: localStorage.getItem(MY_TICKET_KEY) || null,
    staffUnlocked: false,
    filter: 'all',
    search: '',
    soundOn: true,
    pendingPhotoDataUrl: '',
    stageCandidate: null,
    wheelAngle: 0,
    wheelSpinning: false,
    recentWinners: []
  };

  // --- Helpers ---
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records));
    updateStats();
  }

  function showToast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function generateCode() {
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `CE-${rand}`;
  }

  function nextDrawNumber() {
    const used = state.records.map(r => r.drawNo).filter(Boolean);
    let n = 1;
    while (used.includes(n)) n++;
    return n;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));
  }

  // --- Web Audio Synthesizer (Zero External Audio Files) ---
  let audioCtx = null;
  function getCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playTone(freq, dur = 0.12, type = 'sine', gain = 0.08, delay = 0) {
    if (!state.soundOn) return;
    const ctx = getCtx();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
    g.gain.setValueAtTime(gain, ctx.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + dur);
  }

  function playSound(name) {
    if (!state.soundOn) return;
    if (name === 'beep') {
      playTone(660, 0.09, 'triangle', 0.09, 0);
      playTone(660, 0.09, 'triangle', 0.09, 0.25);
      playTone(990, 0.18, 'triangle', 0.12, 0.5);
    } else if (name === 'fanfare') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, 0.28, 'triangle', 0.11, i * 0.1));
    } else if (name === 'drumroll') {
      for (let i = 0; i < 16; i++) playTone(110 + (i % 2) * 18, 0.05, 'sawtooth', 0.05, i * 0.055);
    } else if (name === 'rimshot') {
      playTone(180, 0.08, 'square', 0.06, 0);
      playTone(140, 0.08, 'square', 0.06, 0.12);
      playTone(320, 0.22, 'sawtooth', 0.04, 0.24);
    } else if (name === 'applause') {
      for (let i = 0; i < 18; i++) playTone(400 + Math.random() * 600, 0.06, 'sine', 0.03, i * 0.04);
    } else if (name === 'tick') {
      playTone(880, 0.03, 'square', 0.04, 0);
    }
  }

  // --- Subtle Ambient Canvas (Lightweight 60fps) ---
  const canvas = $('#ambientCanvas');
  const ctx = canvas.getContext('2d');
  let particles = [];
  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    particles = Array.from({ length: 24 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.5 + Math.random() * 2.5,
      vx: (Math.random() - 0.5) * 0.35,
      vy: 0.15 + Math.random() * 0.3
    }));
  }
  function tickAmbient() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const dark = document.body.dataset.theme === 'dark';
    ctx.fillStyle = dark ? 'rgba(249,115,22,0.22)' : 'rgba(194,65,12,0.12)';
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y > canvas.height) { p.y = -4; p.x = Math.random() * canvas.width; }
      if (p.x < 0) p.x = canvas.width;
      if (p.x > canvas.width) p.x = 0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(tickAmbient);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  requestAnimationFrame(tickAmbient);

  // --- Navigation ---
  function switchView(name) {
    $$('.view').forEach(v => v.classList.toggle('active', v.id === `view-${name}`));
    $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === name));
    if (name === 'ticket') renderTicket();
    if (name === 'wheel') drawWheel();
    if (name === 'staff' && state.staffUnlocked) renderStaff();
  }

  $$('.nav-btn').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.view)));
  $('#brandHome').addEventListener('click', () => switchView('register'));

  // Theme & Sound
  $('#themeToggle').addEventListener('click', () => {
    const next = document.body.dataset.theme === 'dark' ? 'warm' : 'dark';
    document.body.dataset.theme = next;
    drawWheel();
  });

  $('#soundToggle').addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    $('#soundIconOn').classList.toggle('hidden', !state.soundOn);
    $('#soundIconOff').classList.toggle('hidden', state.soundOn);
    showToast(state.soundOn ? 'เปิดเสียงเอฟเฟกต์แล้ว' : 'ปิดเสียงเอฟเฟกต์แล้ว');
  });

  // --- Stats ---
  function updateStats() {
    const total = state.records.length;
    const checked = state.records.filter(r => r.checkedIn).length;
    const drawn = state.records.filter(r => r.drawn).length;
    $('#statTotal').textContent = total;
    $('#statChecked').textContent = checked;
    $('#statPending').textContent = total - checked;
    $('#statDrawn').textContent = drawn;
  }

  // --- Image Compression ---
  $('#regPhoto').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 480;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = img.width * scale;
        c.height = img.height * scale;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        state.pendingPhotoDataUrl = c.toDataURL('image/jpeg', 0.78);
        const prev = $('#photoPreview');
        prev.src = state.pendingPhotoDataUrl;
        prev.classList.remove('hidden');
        $('#uploadPlaceholder').classList.add('hidden');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  // --- Register Submit ---
  $('#registerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#regName').value.trim();
    const year = $('#regYear').value;
    const note = $('#regGiftNote').value.trim();

    if (!name || !year) return showToast('กรุณากรอกชื่อและเลือกชั้นปี');
    if (!state.pendingPhotoDataUrl) return showToast('กรุณาแนบรูปของขวัญด้วยครับ');

    const record = {
      id: generateCode(),
      name,
      year,
      note,
      photo: state.pendingPhotoDataUrl,
      checkedIn: false,
      drawNo: null,
      drawn: false,
      createdAt: new Date().toISOString()
    };

    state.records.unshift(record);
    state.myTicketId = record.id;
    localStorage.setItem(MY_TICKET_KEY, record.id);
    save();
    playSound('fanfare');

    e.target.reset();
    state.pendingPhotoDataUrl = '';
    $('#photoPreview').classList.add('hidden');
    $('#uploadPlaceholder').classList.remove('hidden');

    showToast(`ลงทะเบียนสำเร็จ! รหัส ${record.id}`);
    switchView('ticket');
  });

  // --- Ticket View ---
  function renderTicket() {
    const wrap = $('#ticketContainer');
    const rec = state.records.find(r => r.id === state.myTicketId);
    if (!rec) {
      wrap.innerHTML = `
        <div class="card" style="text-align:center;">
          <h3>ยังไม่มีตั๋วลงทะเบียน</h3>
          <p class="muted" style="margin-bottom:16px;">กลับไปลงทะเบียนของขวัญเพื่อรับ QR Code สำหรับเช็กอินหน้าห้อง 28403-1</p>
          <button class="btn btn-primary" onclick="document.querySelector('[data-view=register]').click()">ไปหน้าลงทะเบียน</button>
        </div>`;
      return;
    }

    wrap.innerHTML = `
      <div class="ticket-card">
        <div class="ticket-top">
          <div>
            <div style="font-size:11px;opacity:0.75;">COMED NEW YEAR 2027</div>
            <div class="ticket-code">${escapeHtml(rec.id)}</div>
          </div>
          <span class="status-chip ${rec.drawn ? 'drawn' : rec.checkedIn ? 'checked' : ''}">
            ${rec.drawn ? 'ได้รับรางวัลแล้ว' : rec.checkedIn ? 'เช็กอินแล้ว' : 'รอสตาฟสแกน'}
          </span>
        </div>
        <div class="ticket-body">
          <div class="qr-box"><canvas id="ticketQr"></canvas></div>
          <h3 style="margin:0;">${escapeHtml(rec.name)}</h3>
          <div class="muted">${escapeHtml(rec.year)} ${rec.note ? '· คำใบ้: ' + escapeHtml(rec.note) : ''}</div>
          ${rec.checkedIn
            ? `<div class="ticket-number-box"><span>หมายเลขสุ่มของคุณคือ</span><strong>#${String(rec.drawNo).padStart(2,'0')}</strong></div>`
            : `<p class="muted" style="margin-top:14px;">ยื่น QR นี้ให้สตาฟหน้าห้องเพื่อยืนยันของขวัญและรับเลขสุ่ม</p>`
          }
          ${rec.photo ? `<img src="${rec.photo}" alt="ของขวัญ" style="width:100%;max-height:180px;object-fit:cover;border-radius:12px;margin-top:12px;" />` : ''}
        </div>
      </div>`;

    if (window.QRCode) {
      window.QRCode.toCanvas($('#ticketQr'), rec.id, { width: 172, margin: 1 }, () => {});
    }
  }

  // --- Interactive Wheel ---
  function getEligible() {
    return state.records.filter(r => r.checkedIn && !r.drawn);
  }

  function drawWheel() {
    const c = $('#wheelCanvas');
    const g = c.getContext('2d');
    const items = getEligible();
    $('#wheelCountBadge').textContent = `${items.length} คนพร้อมสุ่ม`;
    g.clearRect(0, 0, c.width, c.height);

    const cx = c.width / 2, cy = c.height / 2, r = c.width / 2 - 10;
    if (items.length === 0) {
      g.fillStyle = document.body.dataset.theme === 'dark' ? '#1f242e' : '#e4e0d6';
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = document.body.dataset.theme === 'dark' ? '#a1a1aa' : '#52525b';
      g.font = '600 16px "IBM Plex Sans Thai", sans-serif';
      g.textAlign = 'center';
      g.fillText('ยังไม่มีรายชื่อที่เช็กอิน', cx, cy + 5);
      return;
    }

    const colors = ['#c2410c', '#18181b', '#d97706', '#0f766e', '#334155', '#b45309'];
    const slice = (Math.PI * 2) / items.length;
    items.forEach((item, i) => {
      const a0 = state.wheelAngle + i * slice;
      const a1 = a0 + slice;
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, r, a0, a1);
      g.closePath();
      g.fillStyle = colors[i % colors.length];
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.stroke();

      g.save();
      g.translate(cx, cy);
      g.rotate(a0 + slice / 2);
      g.textAlign = 'right';
      g.fillStyle = '#fff';
      g.font = '600 14px "IBM Plex Sans Thai", sans-serif';
      const label = `#${String(item.drawNo).padStart(2,'0')} ${item.name}`.slice(0, 18);
      g.fillText(label, r - 18, 5);
      g.restore();
    });
  }

  $('#btnRefreshWheel').addEventListener('click', () => {
    drawWheel();
    showToast('รีเฟรชรายชื่อบนวงล้อแล้ว');
  });

  $('#btnSpinWheel').addEventListener('click', () => {
    const items = getEligible();
    if (state.wheelSpinning || items.length === 0) return showToast('ยังไม่มีคนพร้อมสุ่ม');
    state.wheelSpinning = true;
    playSound('drumroll');

    const totalRot = Math.PI * 2 * (5 + Math.random() * 3) + Math.random() * Math.PI * 2;
    const start = state.wheelAngle;
    const startTime = performance.now();
    const duration = 3600;

    function animate(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      state.wheelAngle = start + totalRot * ease;
      drawWheel();
      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        state.wheelSpinning = false;
        const slice = (Math.PI * 2) / items.length;
        const pointerAngle = (Math.PI * 1.5 - state.wheelAngle % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        const winIdx = Math.floor(pointerAngle / slice) % items.length;
        const winner = items[winIdx];
        winner.drawn = true;
        save();
        playSound('fanfare');
        state.recentWinners.unshift(winner);
        $('#wheelResultBox').className = 'result-winner';
        $('#wheelResultBox').innerHTML = `
          <div class="win-num">#${String(winner.drawNo).padStart(2,'0')}</div>
          <div class="win-name">${escapeHtml(winner.name)}</div>
          <div style="font-size:13px;color:var(--text-muted);">${escapeHtml(winner.year)}</div>`;
        renderRecentWinners();
        drawWheel();
      }
    }
    requestAnimationFrame(animate);
  });

  function renderRecentWinners() {
    $('#recentWinnersList').innerHTML = state.recentWinners.slice(0, 8).map(w => `
      <li><span><strong>#${String(w.drawNo).padStart(2,'0')}</strong> ${escapeHtml(w.name)}</span><span class="muted">${escapeHtml(w.year)}</span></li>
    `).join('');
  }

  // --- Stage / Projector Mode ---
  $('#btnFullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  });

  $$('.sb-btn').forEach(btn => btn.addEventListener('click', () => playSound(btn.dataset.sound)));

  $('#btnStageDraw').addEventListener('click', () => {
    const items = getEligible();
    if (items.length === 0) return showToast('ไม่มีหมายเลขที่รอสุ่ม');
    playSound('drumroll');
    $('#stageLabel').textContent = 'กำลังสุ่มหมายเลข...';
    $('#stageSub').textContent = '';
    $('#btnStageConfirm').disabled = true;

    let ticks = 0;
    const iv = setInterval(() => {
      const r = items[Math.floor(Math.random() * items.length)];
      $('#stageNumber').textContent = `#${String(r.drawNo).padStart(2,'0')}`;
      playSound('tick');
      ticks++;
      if (ticks >= 18) {
        clearInterval(iv);
        state.stageCandidate = items[Math.floor(Math.random() * items.length)];
        $('#stageNumber').textContent = `#${String(state.stageCandidate.drawNo).padStart(2,'0')}`;
        $('#stageLabel').textContent = 'ขอแสดงความยินดีกับ';
        $('#stageSub').textContent = `${state.stageCandidate.name} (${state.stageCandidate.year})`;
        $('#btnStageConfirm').disabled = false;
        playSound('fanfare');
      }
    }, 85);
  });

  $('#btnStageConfirm').addEventListener('click', () => {
    if (!state.stageCandidate) return;
    state.stageCandidate.drawn = true;
    save();
    showToast(`ยืนยันมอบของให้ #${state.stageCandidate.drawNo} แล้ว`);
    $('#btnStageConfirm').disabled = true;
    state.stageCandidate = null;
  });

  // --- Staff Console ---
  $('#staffLoginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if ($('#staffPin').value === STAFF_PIN) {
      state.staffUnlocked = true;
      $('#staffLoginCard').classList.add('hidden');
      $('#staffConsole').classList.remove('hidden');
      renderStaff();
      playSound('beep');
    } else {
      showToast('รหัสผ่านไม่ถูกต้อง (ค่าเริ่มต้น: 1234)');
    }
  });

  $('#btnStaffLogout').addEventListener('click', () => {
    state.staffUnlocked = false;
    $('#staffLoginCard').classList.remove('hidden');
    $('#staffConsole').classList.add('hidden');
    $('#staffPin').value = '';
  });

  $('#btnQuickCheckin').addEventListener('click', () => {
    const code = $('#scanInput').value.trim().toUpperCase();
    const rec = state.records.find(r => r.id.toUpperCase() === code);
    if (!rec) return showToast('ไม่พบรหัสตั๋วนี้');
    if (rec.checkedIn) return showToast(`${rec.name} เช็กอินไปแล้ว (#${rec.drawNo})`);
    rec.checkedIn = true;
    rec.drawNo = nextDrawNumber();
    save();
    playSound('fanfare');
    $('#scanInput').value = '';
    renderStaff();
    showToast(`เช็กอิน ${rec.name} สำเร็จ → เลข #${String(rec.drawNo).padStart(2,'0')}`);
  });

  $('#staffSearch').addEventListener('input', (e) => {
    state.search = e.target.value.toLowerCase();
    renderStaff();
  });

  $$('.pill').forEach(p => p.addEventListener('click', () => {
    $$('.pill').forEach(x => x.classList.remove('active'));
    p.classList.add('active');
    state.filter = p.dataset.filter;
    renderStaff();
  }));

  $('#btnAddDemo').addEventListener('click', () => {
    const samples = [
      ['บัส ปฏิภณ', 'ปี 1', 'สายไอทีใช้ได้ทุกวัน'],
      ['สุปรียา บุญธรรม', 'ปี 1', 'ของกินอร่อยๆ'],
      ['อิทธิเชษฐ์ ศรีวงศ์', 'ปี 1', 'แกดเจ็ตเล็กๆ'],
      ['รัชกฤต สุระสุข', 'ปี 2', 'สีดำเรียบเท่'],
      ['อาจารย์ประจำวิชา', 'อาจารย์/แขกรับเชิญ', 'เซอร์ไพรส์ปีใหม่']
    ];
    samples.forEach(([name, year, note]) => {
      state.records.push({
        id: generateCode(), name, year, note, photo: '',
        checkedIn: true, drawNo: nextDrawNumber(), drawn: false,
        createdAt: new Date().toISOString()
      });
    });
    save();
    renderStaff();
    drawWheel();
    showToast('เพิ่มข้อมูลทดสอบ 5 คนแล้ว');
  });

  $('#btnExportCsv').addEventListener('click', () => {
    const rows = [['ID','Name','Year','Note','DrawNo','CheckedIn','Drawn']];
    state.records.forEach(r => rows.push([r.id, r.name, r.year, r.note, r.drawNo || '', r.checkedIn, r.drawn]));
    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'comed-gift-2027.csv';
    a.click();
  });

  $('#btnPrintA4').addEventListener('click', () => {
    const checked = state.records.filter(r => r.checkedIn).sort((a,b) => a.drawNo - b.drawNo);
    $('#printArea').innerHTML = checked.map(r => `
      <div class="print-label">
        <div class="print-num">#${String(r.drawNo).padStart(2,'0')}</div>
        <div><strong>${escapeHtml(r.name)}</strong></div>
        <div style="font-size:12px;">${escapeHtml(r.year)} · ${escapeHtml(r.id)}</div>
      </div>`).join('');
    window.print();
  });

  window.appCheckin = (id) => {
    const rec = state.records.find(r => r.id === id);
    if (!rec || rec.checkedIn) return;
    rec.checkedIn = true;
    rec.drawNo = nextDrawNumber();
    save(); renderStaff(); drawWheel();
    playSound('beep');
    showToast(`ออกเลข #${rec.drawNo} ให้ ${rec.name}`);
  };

  window.appDelete = (id) => {
    if (!confirm('ลบรายการนี้?')) return;
    state.records = state.records.filter(r => r.id !== id);
    save(); renderStaff(); drawWheel();
  };

  function renderStaff() {
    // Year chart
    const counts = {};
    state.records.forEach(r => counts[r.year] = (counts[r.year] || 0) + 1);
    const total = state.records.length || 1;
    $('#chartTotalText').textContent = `${state.records.length} คน`;
    $('#yearChart').innerHTML = Object.entries(counts).map(([y, c]) => `
      <div class="bar-row">
        <span>${escapeHtml(y)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.round(c/total*100)}%"></div></div>
        <strong class="text-right">${c} คน</strong>
      </div>`).join('') || '<span class="muted">ยังไม่มีข้อมูล</span>';

    // Table
    const filtered = state.records.filter(r => {
      if (state.filter === 'pending' && r.checkedIn) return false;
      if (state.filter === 'checked' && !r.checkedIn) return false;
      if (state.filter === 'drawn' && !r.drawn) return false;
      if (state.search) {
        const hay = `${r.id} ${r.name} ${r.year} ${r.drawNo || ''}`.toLowerCase();
        if (!hay.includes(state.search)) return false;
      }
      return true;
    });

    $('#staffTableBody').innerHTML = filtered.map(r => `
      <tr>
        <td><strong>${escapeHtml(r.id)}</strong></td>
        <td>${r.photo ? `<img class="thumb" src="${r.photo}" alt="" />` : '<span class="muted">-</span>'}</td>
        <td>${escapeHtml(r.name)}<div class="muted" style="font-size:11px;">${escapeHtml(r.note || '')}</div></td>
        <td>${escapeHtml(r.year)}</td>
        <td>${r.drawNo ? `<strong>#${String(r.drawNo).padStart(2,'0')}</strong>` : '-'}</td>
        <td><span class="status-chip ${r.drawn ? 'drawn' : r.checkedIn ? 'checked' : ''}">${r.drawn ? 'ได้รางวัลแล้ว' : r.checkedIn ? 'เช็กอินแล้ว' : 'รอเช็กอิน'}</span></td>
        <td class="text-right">
          ${!r.checkedIn ? `<button class="btn btn-primary" style="padding:5px 10px;font-size:12px;" onclick="appCheckin('${r.id}')">เช็กอิน</button>` : ''}
          <button class="btn btn-danger-ghost" style="padding:5px 10px;font-size:12px;" onclick="appDelete('${r.id}')">ลบ</button>
        </td>
      </tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px;">ไม่พบข้อมูล</td></tr>';
  }

  // Init
  updateStats();
  drawWheel();
})();
