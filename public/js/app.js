/* ==========================================================================
   Katip Online Clone - Client Application Logic (Standalone Setup Panel)
   ========================================================================== */

let socket = null;

// Application State
let currentRole = null; // 'teacher' | 'student' | 'standalone'
let studentName = 'Misafir-' + Math.floor(1000000 + Math.random() * 9000000);
let allExamTexts = [];
let connectedStudents = [];
let currentExamConfig = {
  textId: 1,
  textTitle: 'Metin 1',
  imlaMode: 'imlasiz',
  durationSeconds: 180,
  content: ''
};

// Standalone Setup State
let standaloneConfig = {
  textId: 1,
  imlaMode: 'imlasiz',
  durationSeconds: 180
};

// Typing Engine State
let timerInterval = null;
let remainingSeconds = 180;
let rawExamText = '';
let examRunning = false;

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
  initSocketConnection();
  fetchNetworkInfo();
  setupAntiCheatProtection();
});

// Prevent Copying & Pasting & Manual Mouse Scrolling
function setupAntiCheatProtection() {
  const displayBox = document.getElementById('yazialani-sinavmodu5');
  const inputEl = document.getElementById('yazilan-metin-sinavmodu5');

  if (displayBox) {
    ['cut', 'copy', 'paste', 'contextmenu', 'selectstart', 'dragstart', 'drop'].forEach(evt => {
      displayBox.addEventListener(evt, e => e.preventDefault());
    });
    // Disable manual mouse wheel scrolling on upper text box
    displayBox.addEventListener('wheel', e => e.preventDefault(), { passive: false });
    displayBox.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  }

  if (inputEl) {
    ['cut', 'copy', 'paste', 'contextmenu', 'drop'].forEach(evt => {
      inputEl.addEventListener(evt, e => e.preventDefault());
    });
  }
}

function initSocketConnection() {
  socket = io();

  socket.on('init_state', (data) => {
    if (data.textsSummary) {
      allExamTexts = data.textsSummary;
      populateTeacherTextDropdown();
      populateStandaloneTextDropdown();
    }
    if (data.exam) {
      currentExamConfig = data.exam;
      updateExamConfigUI();
    }
  });

  socket.on('student_list_updated', (studentsList) => {
    connectedStudents = studentsList;
    renderTeacherConnectedStudents();
    renderTeacherLeaderboard();
    renderTeacherResultsClassTable();
  });

  socket.on('exam_configured', (exam) => {
    currentExamConfig = exam;
    updateExamConfigUI();
  });

  socket.on('exam_countdown_start', (data) => {
    if (data.exam) currentExamConfig = data.exam;
    start5SecondCountdownModal();
  });

  socket.on('exam_started', (data) => {
    if (data.exam) currentExamConfig = data.exam;
    startTypingExamTimer();
  });

  socket.on('student_progress_updated', (data) => {
    const std = connectedStudents.find(s => s.socketId === data.socketId);
    if (std) {
      std.progress = data.progress;
      renderTeacherLeaderboard();
      renderTeacherResultsClassTable();
    }
  });

  socket.on('student_result_submitted', (data) => {
    const std = connectedStudents.find(s => s.socketId === data.socketId);
    if (std) {
      std.result = data.student.result;
      std.status = 'Tamamladı';
      renderTeacherLeaderboard();
      renderTeacherResultsClassTable();
    }
  });

  socket.on('exam_reset', (exam) => {
    currentExamConfig = exam;
    if (currentRole === 'student') {
      showView('view-student-waiting');
    }
  });
}

// UI Navigation
function showView(viewId) {
  document.querySelectorAll('.view-section').forEach(sec => {
    sec.classList.remove('active');
  });

  const header = document.getElementById('main-app-header');
  if (viewId === 'view-typing-exam' || viewId === 'view-results-screen') {
    if (header) header.style.display = 'none';
  } else {
    if (header) header.style.display = 'flex';
  }

  const target = document.getElementById(viewId);
  if (target) target.classList.add('active');
}

// Role Selection
async function selectRole(role) {
  currentRole = role;

  if (role === 'teacher') {
    document.getElementById('role-badge').style.display = 'inline-flex';
    document.getElementById('student-role-badge').style.display = 'none';
    socket.emit('register_role', { role: 'teacher' });
    showView('view-teacher-dashboard');
    fetchNetworkInfo();
  } else if (role === 'student') {
    const nameInput = document.getElementById('student-name-input').value.trim();
    if (!nameInput) {
      alert('Lütfen adınızı ve soyadınızı giriniz.');
      return;
    }
    studentName = nameInput;
    document.getElementById('header-student-name').innerText = studentName;
    document.getElementById('role-badge').style.display = 'none';
    document.getElementById('student-role-badge').style.display = 'inline-flex';
    socket.emit('register_role', { role: 'student', name: studentName });
    showView('view-student-waiting');
  } else if (role === 'standalone') {
    document.getElementById('role-badge').style.display = 'inline-flex';
    document.getElementById('role-badge').innerText = '⌨️ Bireysel Pratik Modu';
    document.getElementById('student-role-badge').style.display = 'none';

    if (allExamTexts.length === 0) {
      try {
        const res = await fetch('/api/texts');
        allExamTexts = await res.json();
      } catch (e) {
        console.error('Failed to fetch texts:', e);
      }
    }
    populateStandaloneTextDropdown();
    showView('view-standalone-dashboard');
  }
}

// Populate Standalone Text Dropdown
function populateStandaloneTextDropdown() {
  const select = document.getElementById('standalone-text-select');
  if (!select) return;

  select.innerHTML = allExamTexts.map(t => `
    <option value="${t.id}">${t.title} (${t.snippet.substring(0, 35)}...)</option>
  `).join('') + `<option value="custom">Özel Çalışma Metni Gir (Kendi Metnin)</option>`;
}

function onStandaloneConfigChange() {
  const textId = document.getElementById('standalone-text-select').value;
  const customWrapper = document.getElementById('standalone-custom-text-wrapper');
  if (textId === 'custom') {
    customWrapper.style.display = 'block';
  } else {
    customWrapper.style.display = 'none';
  }
  standaloneConfig.textId = textId;
}

function setStandaloneImlaMode(mode) {
  document.querySelectorAll('[id^="btn-standalone-imla-"]').forEach(btn => btn.classList.remove('active'));
  const target = document.getElementById(`btn-standalone-imla-${mode}`);
  if (target) target.classList.add('active');
  standaloneConfig.imlaMode = mode;
}

function setStandaloneDuration(seconds) {
  document.querySelectorAll('.btn-standalone-duration').forEach(btn => btn.classList.remove('active'));
  const target = document.querySelector(`.btn-standalone-duration[data-sec="${seconds}"]`);
  if (target) target.classList.add('active');
  standaloneConfig.durationSeconds = seconds;
}

// Bireysel Pratik Start
async function startStandaloneExam() {
  const textId = document.getElementById('standalone-text-select').value;
  let textContent = '';
  let textTitle = 'Metin 1';

  if (textId === 'custom') {
    const customText = document.getElementById('standalone-custom-text-input').value.trim();
    if (!customText) {
      alert('Lütfen özel metin içeriğinizi giriniz.');
      return;
    }
    textContent = customText;
    textTitle = 'Özel Çalışma Metni';
  } else {
    const textIdNum = parseInt(textId, 10);
    try {
      const res = await fetch(`/api/text/${textIdNum}`);
      const textObj = await res.json();
      textTitle = textObj.title;
      textContent = standaloneConfig.imlaMode === 'imlali' ? (textObj.content_imlali || textObj.content_imlasiz) : (textObj.content_imlasiz || textObj.content_imlali);
    } catch (e) {
      console.error('Failed to fetch text details:', e);
      if (allExamTexts.length > 0) textTitle = allExamTexts[0].title;
    }
  }

  currentExamConfig.textId = textId;
  currentExamConfig.textTitle = textTitle;
  currentExamConfig.imlaMode = standaloneConfig.imlaMode;
  currentExamConfig.durationSeconds = standaloneConfig.durationSeconds;
  currentExamConfig.content = textContent;

  updateExamConfigUI();
  start5SecondCountdownModal();
}

// Fetch Local IP and QR Code
async function fetchNetworkInfo() {
  try {
    const res = await fetch('/api/network-info');
    const data = await res.json();
    
    const container = document.getElementById('ip-list-container');
    if (data.ips && data.ips.length > 0) {
      container.innerHTML = data.ips.map(item => `
        <div class="ip-info-box">
          <div class="ip-list-item">
            <span>Yerel IP Adresi:</span>
            <span class="ip-url">${item.url}</span>
          </div>
        </div>
      `).join('');

      const qrItem = data.ips.find(i => i.ip !== '127.0.0.1') || data.ips[0];
      if (qrItem && qrItem.qrDataUrl) {
        const qrImg = document.getElementById('qr-code-img');
        qrImg.src = qrItem.qrDataUrl;
        qrImg.style.display = 'block';
      }
    }
  } catch (err) {
    console.error('Failed to fetch network info:', err);
  }
}

// Teacher Controls
function populateTeacherTextDropdown() {
  const select = document.getElementById('teacher-text-select');
  if (!select) return;

  select.innerHTML = allExamTexts.map(t => `
    <option value="${t.id}">${t.title} (${t.snippet.substring(0, 35)}...)</option>
  `).join('') + `<option value="custom">Özel Çalışma Metni Gir (Kendi Metnin)</option>`;
}

function onTeacherConfigChange() {
  const textId = document.getElementById('teacher-text-select').value;
  const customWrapper = document.getElementById('custom-text-wrapper');
  if (textId === 'custom') {
    customWrapper.style.display = 'block';
  } else {
    customWrapper.style.display = 'none';
  }

  const customText = document.getElementById('custom-text-input').value;
  const activeImlaBtn = document.querySelector('.btn-option.active[id^="btn-imla-"]');
  const imlaMode = activeImlaBtn ? activeImlaBtn.id.replace('btn-imla-', '') : 'imlasiz';
  
  const activeDurationBtn = document.querySelector('.btn-duration.active');
  const durationSeconds = activeDurationBtn ? parseInt(activeDurationBtn.getAttribute('data-sec'), 10) : 180;

  socket.emit('teacher_configure_exam', {
    textId,
    customText,
    imlaMode,
    durationSeconds
  });
}

function setImlaMode(mode) {
  document.querySelectorAll('[id^="btn-imla-"]').forEach(btn => btn.classList.remove('active'));
  const target = document.getElementById(`btn-imla-${mode}`);
  if (target) target.classList.add('active');
  onTeacherConfigChange();
}

function setDuration(seconds) {
  document.querySelectorAll('.btn-duration').forEach(btn => btn.classList.remove('active'));
  const target = document.querySelector(`.btn-duration[data-sec="${seconds}"]`);
  if (target) target.classList.add('active');
  onTeacherConfigChange();
}

function updateExamConfigUI() {
  document.getElementById('student-current-exam-title').innerText = currentExamConfig.textTitle;
  document.getElementById('student-current-exam-time').innerText = `${currentExamConfig.durationSeconds} saniye`;
  document.getElementById('res-tag-title').innerText = currentExamConfig.textTitle;
  document.getElementById('res-tag-imla').innerText = currentExamConfig.imlaMode === 'imlali' ? 'İmlalı' : 'İmlasız';
  document.getElementById('res-tag-sure').innerText = formatTimeDuration(currentExamConfig.durationSeconds);
}

function teacherStartExam() {
  if (connectedStudents.length === 0) {
    if (!confirm('Şu an sınıfta bağlı öğrenci bulunmuyor. Sınavı yine de başlatmak istiyor musunuz?')) {
      return;
    }
  }
  socket.emit('teacher_start_exam');
}

// Connected Students Render
function renderTeacherConnectedStudents() {
  const listEl = document.getElementById('connected-students-list');
  const badgeEl = document.getElementById('connected-count-badge');
  badgeEl.innerText = `${connectedStudents.length} Öğrenci`;

  if (connectedStudents.length === 0) {
    listEl.innerHTML = `<li style="padding: 1rem; text-align: center; color: var(--text-muted);">Öğrenci bekleniyor...</li>`;
    return;
  }

  listEl.innerHTML = connectedStudents.map(std => {
    let dotClass = 'ready';
    if (std.status === 'Yazıyor') dotClass = 'typing';
    if (std.status === 'Tamamladı') dotClass = 'done';

    return `
      <li class="student-item">
        <div class="student-name-box">
          <span class="status-dot ${dotClass}"></span>
          <span>${escapeHtml(std.name)}</span>
        </div>
        <span style="font-size:0.8rem; color:var(--text-muted);">${std.ip}</span>
      </li>
    `;
  }).join('');
}

// Leaderboard for Teacher Dashboard Table
function renderTeacherLeaderboard() {
  const tbody = document.getElementById('leaderboard-body');
  if (!tbody) return;

  if (connectedStudents.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Henüz bağlı öğrenci yok. Öğrencileriniz Wi-Fi veya IP adresi ile bağlandığında burada görünecektir.</td></tr>`;
    return;
  }

  const sorted = [...connectedStudents].sort((a, b) => {
    const dkpA = a.result ? a.result.dkp : (a.progress ? a.progress.dkp : 0);
    const dkpB = b.result ? b.result.dkp : (b.progress ? b.progress.dkp : 0);
    return dkpB - dkpA;
  });

  tbody.innerHTML = sorted.map((std, idx) => {
    const rank = idx + 1;
    let rankBadgeClass = 'rank-other';
    if (rank === 1) rankBadgeClass = 'rank-1';
    if (rank === 2) rankBadgeClass = 'rank-2';
    if (rank === 3) rankBadgeClass = 'rank-3';

    const res = std.result;
    const prog = std.progress || {};

    const dkp = res ? res.dkp : (prog.dkp || 0);
    const correct = res ? res.correctWords : (prog.correctCount || 0);
    const wrong = res ? res.wrongWords : (prog.wrongCount || 0);
    const total = res ? res.totalWords : (prog.typedCount || 0);
    const errorRate = res ? res.errorRate : (prog.errorRate || '0.00');
    const score = res ? res.score : (dkp * 10);
    const ksWrong = res ? res.keystrokesWrong : 0;
    const ksCorrect = res ? res.keystrokesCorrect : 0;

    let statusText = std.status;
    if (std.status === 'Hazır') statusText = '<span style="color:#38a169; font-weight:600;">Hazır</span>';
    if (std.status === 'Yazıyor') statusText = '<span style="color:#3182ce; font-weight:bold;">Yazıyor... ⌨️</span>';
    if (std.status === 'Tamamladı') {
      if (res && res.examStatus) {
        if (res.examStatus.isPassed) {
          statusText = '<span style="color:#276749; font-weight:bold; background:#c6f6d5; padding:2px 8px; border-radius:12px;">BAŞARILI ✓</span>';
        } else if (res.examStatus.statusClass === 'failed-skipped') {
          statusText = '<span style="color:#9b2c2c; font-weight:bold; background:#fed7d7; padding:2px 8px; border-radius:12px;">ELENDİ (22+ Atlandı) ✕</span>';
        } else {
          statusText = '<span style="color:#9c4221; font-weight:bold; background:#feebc8; padding:2px 8px; border-radius:12px;">BAŞARISIZ (<90) ✕</span>';
        }
      } else {
        statusText = '<span style="color:#805ad5; font-weight:bold;">Tamamladı ✓</span>';
      }
    }

    return `
      <tr>
        <td><span class="rank-badge ${rankBadgeClass}">${rank}</span></td>
        <td><strong>${escapeHtml(std.name)}</strong></td>
        <td><strong style="color:var(--teal-dark); font-size:1.15rem;">${dkp}</strong></td>
        <td style="color:#276749; font-weight:bold;">${correct}</td>
        <td style="color:#c53030; font-weight:bold;">${wrong}</td>
        <td style="font-weight:600;">${total}</td>
        <td>%${errorRate}</td>
        <td style="font-size:0.85rem;"><span style="color:#e53e3e;">${ksWrong}</span> / <span style="color:#276749;">${ksCorrect}</span></td>
        <td><strong style="color:var(--primary-orange);">${score}</strong></td>
        <td>${statusText}</td>
      </tr>
    `;
  }).join('');
}

// Populate Teacher Class Results Table directly on the Results Screen under Teacher's Personal Card
function renderTeacherResultsClassTable() {
  const tbody = document.getElementById('teacher-results-class-body');
  if (!tbody) return;

  if (connectedStudents.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Sınıfta henüz öğrenci sonucu bulunmuyor.</td></tr>`;
    return;
  }

  const sorted = [...connectedStudents].sort((a, b) => {
    const dkpA = a.result ? a.result.dkp : (a.progress ? a.progress.dkp : 0);
    const dkpB = b.result ? b.result.dkp : (b.progress ? b.progress.dkp : 0);
    return dkpB - dkpA;
  });

  tbody.innerHTML = sorted.map((std, idx) => {
    const rank = idx + 1;
    let rankBadgeClass = 'rank-other';
    if (rank === 1) rankBadgeClass = 'rank-1';
    if (rank === 2) rankBadgeClass = 'rank-2';
    if (rank === 3) rankBadgeClass = 'rank-3';

    const res = std.result;
    const prog = std.progress || {};

    const dkp = res ? res.dkp : (prog.dkp || 0);
    const correct = res ? res.correctWords : (prog.correctCount || 0);
    const wrong = res ? res.wrongWords : (prog.wrongCount || 0);
    const total = res ? res.totalWords : (prog.typedCount || 0);
    const errorRate = res ? res.errorRate : (prog.errorRate || '0.00');
    const score = res ? res.score : (dkp * 10);
    const ksWrong = res ? res.keystrokesWrong : 0;
    const ksCorrect = res ? res.keystrokesCorrect : 0;

    let statusText = std.status;
    if (std.status === 'Hazır') statusText = '<span style="color:#38a169; font-weight:600;">Hazır</span>';
    if (std.status === 'Yazıyor') statusText = '<span style="color:#3182ce; font-weight:bold;">Yazıyor... ⌨️</span>';
    if (std.status === 'Tamamladı') {
      if (res && res.examStatus) {
        if (res.examStatus.isPassed) {
          statusText = '<span style="color:#276749; font-weight:bold; background:#c6f6d5; padding:2px 8px; border-radius:12px;">BAŞARILI ✓</span>';
        } else if (res.examStatus.statusClass === 'failed-skipped') {
          statusText = '<span style="color:#9b2c2c; font-weight:bold; background:#fed7d7; padding:2px 8px; border-radius:12px;">ELENDİ (22+ Atlandı) ✕</span>';
        } else {
          statusText = '<span style="color:#9c4221; font-weight:bold; background:#feebc8; padding:2px 8px; border-radius:12px;">BAŞARISIZ (<90) ✕</span>';
        }
      } else {
        statusText = '<span style="color:#805ad5; font-weight:bold;">Tamamladı ✓</span>';
      }
    }

    return `
      <tr>
        <td><span class="rank-badge ${rankBadgeClass}">${rank}</span></td>
        <td><strong>${escapeHtml(std.name)}</strong></td>
        <td><strong style="color:var(--teal-dark); font-size:1.15rem;">${dkp}</strong></td>
        <td style="color:#276749; font-weight:bold;">${correct}</td>
        <td style="color:#c53030; font-weight:bold;">${wrong}</td>
        <td style="font-weight:600;">${total}</td>
        <td>%${errorRate}</td>
        <td style="font-size:0.85rem;"><span style="color:#e53e3e;">${ksWrong}</span> / <span style="color:#276749;">${ksCorrect}</span></td>
        <td><strong style="color:var(--primary-orange);">${score}</strong></td>
        <td>${statusText}</td>
      </tr>
    `;
  }).join('');
}

// 5-Second Countdown Modal with Smooth Single-Pop per Second
function start5SecondCountdownModal() {
  const modal = document.getElementById('countdown-overlay');
  modal.style.display = 'flex';
  
  let count = 5;
  triggerCountdownNumber(count);

  const cdInterval = setInterval(() => {
    count--;
    if (count > 0) {
      triggerCountdownNumber(count);
    } else {
      clearInterval(cdInterval);
      triggerCountdownNumber('BAŞLA!');
      setTimeout(() => {
        modal.style.display = 'none';
        setupTypingExamUI();
      }, 600);
    }
  }, 1000);
}

function triggerCountdownNumber(numText) {
  const numEl = document.getElementById('countdown-number');
  numEl.classList.remove('countdown-pop');
  void numEl.offsetWidth; // Force reflow for smooth single animation
  numEl.innerText = numText;
  numEl.classList.add('countdown-pop');
}

// Setup Katip Online Original Fullscreen Typing UI with Looped Continuous Text
function setupTypingExamUI() {
  showView('view-typing-exam');
  setupAntiCheatProtection();
  
  let baseContent = '';
  if (currentExamConfig.content && currentExamConfig.content.length > 0) {
    baseContent = currentExamConfig.content;
  } else {
    if (allExamTexts.length > 0) {
      baseContent = currentExamConfig.imlaMode === 'imlali' ? allExamTexts[0].content_imlali : allExamTexts[0].content_imlasiz;
    } else {
      baseContent = "suç toplumda oluşan düzenin devamını sağlamak ve temel haklar ile özgürlüklerin korunabilmesi için gereken hukuki değerlerin ihlal edilmesi şeklinde haksızlık oluşturan insan davranışlarıdır bu davranışlar ceza hukuku yaptırımlarına tabi tutulan ve kanunun karşılığında ceza yaptırımı öngördüğü fiillerdir";
    }
  }

  // Construct continuous looped text (repeats paragraph 8-12 times seamlessly)
  const durationSec = currentExamConfig.durationSeconds || 180;
  const repeatTimes = Math.max(8, Math.ceil(durationSec / 20));
  rawExamText = Array(repeatTimes).fill(baseContent.trim()).join(' ');

  examRunning = true;
  remainingSeconds = durationSec;
  
  document.getElementById('exam-timer-display').innerText = remainingSeconds;

  // Upper box (yazialani-sinavmodu5) readonly textarea
  const displayBox = document.getElementById('yazialani-sinavmodu5');
  displayBox.value = rawExamText;
  displayBox.scrollTop = 0;

  // Lower box (yazilan-metin-sinavmodu5) editable textarea
  const inputEl = document.getElementById('yazilan-metin-sinavmodu5');
  inputEl.value = '';
  inputEl.disabled = false;
  inputEl.focus();
}

function startTypingExamTimer() {
  if (timerInterval) clearInterval(timerInterval);

  timerInterval = setInterval(() => {
    if (remainingSeconds > 0) {
      remainingSeconds--;
      document.getElementById('exam-timer-display').innerText = remainingSeconds;
    } else {
      finishTypingExam();
    }
  }, 1000);
}

// Katiplik Exam Token Alignment (Handles Skipped Words ?, Misspellings, and Extra Words)
function alignTypedWords(targetWords, typedWords) {
  let i = 0; // target index
  let j = 0; // typed index

  let correctWordCount = 0;
  let wrongWordCount = 0;
  let skippedWordCount = 0;
  let keystrokesCorrect = 0;
  let keystrokesWrong = 0;

  const wrongWordsOnly = [];
  const evaluatedTokens = [];

  const LOOKAHEAD = 6;

  while (j < typedWords.length) {
    const typedWord = typedWords[j];
    const targetWord = targetWords[i] || '';

    // Case 1: Exact Match
    if (i < targetWords.length && typedWord === targetWord) {
      correctWordCount++;
      keystrokesCorrect += targetWord.length + 1;
      evaluatedTokens.push({ word: targetWord, isWrong: false, isSkipped: false });
      i++;
      j++;
      continue;
    }

    // Mismatch! Search lookahead in targetWords & typedWords
    let foundTargetMatchOffset = -1;
    for (let k = 1; k <= LOOKAHEAD && (i + k) < targetWords.length; k++) {
      if (typedWords[j] === targetWords[i + k]) {
        foundTargetMatchOffset = k;
        break;
      }
    }

    let foundTypedMatchOffset = -1;
    for (let k = 1; k <= LOOKAHEAD && (j + k) < typedWords.length; k++) {
      if (targetWords[i] && typedWords[j + k] === targetWords[i]) {
        foundTypedMatchOffset = k;
        break;
      }
    }

    // Case 2: Skipped Word(s) in Target Text (User skipped targetWords[i ... i + offset - 1])
    if (foundTargetMatchOffset !== -1 && (foundTypedMatchOffset === -1 || foundTargetMatchOffset <= foundTypedMatchOffset)) {
      for (let k = 0; k < foundTargetMatchOffset; k++) {
        const skippedTarget = targetWords[i + k];
        wrongWordCount++;
        skippedWordCount++;
        keystrokesWrong += skippedTarget.length + 1;
        wrongWordsOnly.push(`? (${skippedTarget})`);
        evaluatedTokens.push({ word: '?', isWrong: true, isSkipped: true, targetWord: skippedTarget });
      }
      i += foundTargetMatchOffset;
      continue;
    }

    // Case 3: Extra Typed Word (Inserted by user)
    if (foundTypedMatchOffset !== -1) {
      wrongWordCount++;
      keystrokesWrong += typedWord.length + 1;
      wrongWordsOnly.push(typedWord);
      evaluatedTokens.push({ word: typedWord, isWrong: true, isSkipped: false });
      j++;
      continue;
    }

    // Case 4: Misspelled Word
    wrongWordCount++;
    keystrokesWrong += typedWord.length + 1;
    wrongWordsOnly.push(typedWord);
    evaluatedTokens.push({ word: typedWord, isWrong: true, isSkipped: false });
    i++;
    j++;
  }

  return {
    correctWordCount,
    wrongWordCount,
    skippedWordCount,
    keystrokesCorrect,
    keystrokesWrong,
    wrongWordsOnly,
    evaluatedTokens,
    typedCount: typedWords.length
  };
}

// Handle Typing & Scroll ONLY when typist reaches the last visible line
function handleTypingInput(textarea) {
  if (!examRunning) return;

  const typedText = textarea.value;
  const typedWords = typedText.trim().split(/\s+/).filter(Boolean);
  const targetWords = rawExamText.length > 0 ? rawExamText.split(/\s+/).filter(Boolean) : [];
  const alignment = alignTypedWords(targetWords, typedWords);

  // Scroll upper display box ONLY when typist reaches the last visible line!
  const displayBox = document.getElementById('yazialani-sinavmodu5');
  if (displayBox && rawExamText.length > 0) {
    const lineHeight = 29.5; // ~13pt font with 1.7 line height
    const containerHeight = displayBox.clientHeight || 200;
    const visibleLines = Math.floor(containerHeight / lineHeight);
    
    // Average 85 characters per line in upper box
    const charsPerLine = 85;
    const currentLine = Math.floor(typedText.length / charsPerLine);

    // Stay still while typing upper/middle lines; scroll down 1 line ONLY when reaching last visible line
    if (currentLine >= visibleLines - 1) {
      const targetScroll = (currentLine - visibleLines + 2) * lineHeight;
      displayBox.scrollTop = Math.max(0, targetScroll);
    } else {
      displayBox.scrollTop = 0;
    }
  }

  const elapsedSeconds = (currentExamConfig.durationSeconds - remainingSeconds) || 1;
  const elapsedMinutes = elapsedSeconds / 60 || 0.1;
  const dkp = Math.round(alignment.correctWordCount / elapsedMinutes);
  const errorRate = alignment.typedCount > 0 ? ((alignment.wrongWordCount / alignment.typedCount) * 100).toFixed(2) : '0.00';

  if (currentRole === 'student' && socket) {
    socket.emit('student_progress', {
      typedCount: alignment.typedCount,
      correctCount: alignment.correctWordCount,
      wrongCount: alignment.wrongWordCount,
      dkp,
      errorRate
    });
  }
}

// Calculate final exam metrics when timer ends
function finishTypingExam() {
  examRunning = false;
  if (timerInterval) clearInterval(timerInterval);

  const inputEl = document.getElementById('yazilan-metin-sinavmodu5');
  inputEl.disabled = true;

  const typedText = inputEl.value.trim();
  const typedWords = typedText.length > 0 ? typedText.split(/\s+/).filter(Boolean) : [];
  const targetWords = rawExamText.length > 0 ? rawExamText.split(/\s+/).filter(Boolean) : [];

  const alignment = alignTypedWords(targetWords, typedWords);

  const examDurationMinutes = (currentExamConfig.durationSeconds || 180) / 60;
  const dkp = Math.round(alignment.correctWordCount / examDurationMinutes);
  const errorRate = alignment.typedCount > 0 ? ((alignment.wrongWordCount / alignment.typedCount) * 100).toFixed(2) : '0.00';
  const totalKeystrokes = alignment.keystrokesCorrect + alignment.keystrokesWrong;
  const score = Math.max(0, Math.round((alignment.correctWordCount * 10) - (alignment.wrongWordCount * 25)));

  // Official Adalet Bakanlığı Exam Criteria Evaluation
  const durationSec = currentExamConfig.durationSeconds || 180;
  const minRequiredCorrect = Math.ceil((durationSec / 180) * 90);

  let isPassed = true;
  let statusText = 'BAŞARILI ✅';
  let statusReason = 'Tüm sınav barajları ve kuralları başarıyla karşılandı.';
  let statusClass = 'passed';

  if (alignment.skippedWordCount >= 22) {
    isPassed = false;
    statusText = 'ELENDİ ❌ (22+ Kelime Atlandı)';
    statusReason = 'Peş peşe veya ayrı ayrı 22 ve üzeri kelime atlandığı için sınav yönetmeliği gereğince elendiniz.';
    statusClass = 'failed-skipped';
  } else if (alignment.correctWordCount < minRequiredCorrect) {
    isPassed = false;
    statusText = `BAŞARISIZ ❌ (< ${minRequiredCorrect} Doğru Kelime)`;
    statusReason = `Sınav barajı olan minimum ${minRequiredCorrect} doğru kelimeye ulaşılamadı.`;
    statusClass = 'failed-under-90';
  }

  const resultsData = {
    totalWords: alignment.typedCount,
    correctWords: alignment.correctWordCount,
    wrongWords: alignment.wrongWordCount,
    skippedWords: alignment.skippedWordCount,
    dkp,
    errorRate,
    totalKeystrokes,
    keystrokesCorrect: alignment.keystrokesCorrect,
    keystrokesWrong: alignment.keystrokesWrong,
    score,
    wrongWordsOnly: alignment.wrongWordsOnly,
    evaluatedTokens: alignment.evaluatedTokens,
    examStatus: {
      isPassed,
      statusText,
      statusReason,
      statusClass
    }
  };

  if (currentRole === 'student' && socket) {
    socket.emit('student_finish_exam', resultsData);
  }

  renderResultsScreen(resultsData);
}

// Render Results Screen matching Screenshot 1 Bizzat
function renderResultsScreen(data) {
  showView('view-results-screen');

  document.getElementById('res-user-name').innerText = currentRole === 'student' ? studentName : (currentRole === 'standalone' ? 'Bireysel Çalışma' : 'Öğretmen');
  document.getElementById('res-dkp').innerText = data.dkp;
  document.getElementById('res-correct').innerText = data.correctWords;
  document.getElementById('res-wrong').innerText = data.wrongWords;
  document.getElementById('res-total').innerText = data.totalWords;
  document.getElementById('res-error-rate').innerText = data.errorRate;
  
  document.getElementById('res-keystrokes').firstChild.textContent = data.totalKeystrokes + ' ';
  document.getElementById('res-ks-wrong').innerText = data.ksWrong || data.keystrokesWrong;
  document.getElementById('res-ks-correct').innerText = data.ksCorrect || data.keystrokesCorrect;

  document.getElementById('res-score').innerText = data.score;

  // Sınav Durumu Badge (BAŞARILI / ELENDİ 22+ / BAŞARISIZ <90)
  const statusBadge = document.getElementById('res-status-badge');
  if (statusBadge && data.examStatus) {
    statusBadge.innerText = data.examStatus.statusText;
    if (data.examStatus.statusClass === 'passed') {
      statusBadge.style.background = '#38a169';
    } else if (data.examStatus.statusClass === 'failed-skipped') {
      statusBadge.style.background = '#e53e3e';
    } else {
      statusBadge.style.background = '#dd6b20';
    }
    statusBadge.title = data.examStatus.statusReason;
  }

  // Atlanan Kelime Sayısı
  const resSkipped = document.getElementById('res-skipped');
  if (resSkipped) {
    if (data.skippedWords >= 22) {
      resSkipped.innerHTML = `<span style="color: #e53e3e; font-weight: bold;">${data.skippedWords} (22+ Elendi)</span>`;
    } else {
      resSkipped.innerText = data.skippedWords || 0;
      resSkipped.className = 'val-td val-green';
    }
  }

  // Metin Detayları: Render student's typed tokens + skipped words marked with red [?]
  const textDetailsBox = document.getElementById('results-text-details');
  if (data.evaluatedTokens && data.evaluatedTokens.length > 0) {
    textDetailsBox.innerHTML = data.evaluatedTokens.map(tok => {
      if (tok.isSkipped) {
        return `<span style="color: #e53e3e; font-weight: bold; background: #fff5f5; padding: 1px 5px; border-radius: 4px; border: 1px solid #feb2b2;" title="Atlanan Kelime: ${escapeHtml(tok.targetWord || '')}">?</span>`;
      }
      if (tok.isWrong) {
        return `<span style="color: #e53e3e; font-weight: bold;">${escapeHtml(tok.word)}</span>`;
      }
      return escapeHtml(tok.word);
    }).join(' ');
  } else {
    textDetailsBox.innerText = '(Metin yazılmadı)';
  }

  // Yanlış Kelimeler summary list
  const wrongListSummary = document.getElementById('results-wrong-list-summary');
  if (data.wrongWordsOnly && data.wrongWordsOnly.length > 0) {
    wrongListSummary.innerText = data.wrongWordsOnly.join(' ');
    wrongListSummary.style.color = '#e53e3e';
  } else {
    wrongListSummary.innerText = 'Yanlış kelime bulunmuyor.';
    wrongListSummary.style.color = '#276749';
  }

  // Teacher Class Results Card: Only visible when currentRole === 'teacher'
  const teacherClassCard = document.getElementById('teacher-class-results-card');
  if (currentRole === 'teacher') {
    teacherClassCard.style.display = 'block';
    renderTeacherResultsClassTable();
  } else {
    teacherClassCard.style.display = 'none';
  }
}

function copyWrongWords() {
  const summaryEl = document.getElementById('results-wrong-list-summary');
  if (!summaryEl.innerText || summaryEl.innerText === 'Yanlış kelime bulunmuyor.') {
    alert('Kopyalanacak yanlış kelime yok.');
    return;
  }
  navigator.clipboard.writeText(summaryEl.innerText).then(() => {
    alert('Yanlış kelimeler kopyalandı.');
  });
}

function exitTypingExam() {
  if (confirm('Sınavdan çıkmak istediğinize emin misiniz?')) {
    finishTypingExam();
  }
}

function returnToHome() {
  if (currentRole === 'teacher') {
    socket.emit('teacher_reset_exam');
    showView('view-teacher-dashboard');
  } else if (currentRole === 'student') {
    showView('view-student-waiting');
  } else if (currentRole === 'standalone') {
    showView('view-standalone-dashboard');
  } else {
    showView('view-role-selector');
  }
}

function exportLeaderboardCSV() {
  if (connectedStudents.length === 0) {
    alert('İndirilecek öğrenci verisi bulunmuyor.');
    return;
  }

  let csvContent = "data:text/csv;charset=utf-8,\uFEFF";
  csvContent += "Sıra,Öğrenci Adı,DKP (Dakika Başına Kelime),Doğru Kelime,Yanlış Kelime,Atlanan Kelime,Toplam Kelime,Hata Oranı %,Tuş Vuruşları (Yanlış/Doğru),Puan,IP Adresi,Sınav Sonucu,Durum\n";

  const sorted = [...connectedStudents].sort((a,b) => {
    const dkpA = a.result ? a.result.dkp : 0;
    const dkpB = b.result ? b.result.dkp : 0;
    return dkpB - dkpA;
  });

  sorted.forEach((std, idx) => {
    const res = std.result || {};
    const dkp = res.dkp || 0;
    const correct = res.correctWords || 0;
    const wrong = res.wrongWords || 0;
    const skipped = res.skippedWords || 0;
    const total = res.totalWords || 0;
    const errorRate = res.errorRate || '0.00';
    const score = res.score || 0;
    const ks = `${res.keystrokesWrong || 0} / ${res.keystrokesCorrect || 0}`;
    const examStatusText = res.examStatus ? res.examStatus.statusText.replace(/,/g, '') : '-';
    csvContent += `${idx + 1},"${std.name}",${dkp},${correct},${wrong},${skipped},${total},${errorRate},"${ks}",${score},"${std.ip}","${examStatusText}","${std.status}"\n`;
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `Klavye_Sinav_Sonuclari_${new Date().toISOString().slice(0,10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function formatTimeDuration(seconds) {
  if (!seconds) return '3:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>"']/g, function(m) {
    return {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    }[m];
  });
}

function formatTimeDuration(seconds) {
  if (!seconds) return '3:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>"']/g, function(m) {
    return {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    }[m];
  });
}
