const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const os = require('os');
const path = require('path');
const fs = require('fs');
const qrcode = require('qrcode');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

// Practice Texts
let examTexts = [];
const textsFilePath = path.join(__dirname, 'data', 'texts.json');

// Real-Time Room & Classroom State
let currentExamState = {
  textId: 1,
  textTitle: 'Metin 1',
  imlaMode: 'imlasiz', // 'imlali' | 'imlasiz' | 'ozel'
  durationSeconds: 180, // default 3 minutes (180s)
  customText: '',
  content: '',
  status: 'IDLE', // 'IDLE' | 'COUNTDOWN' | 'RUNNING' | 'FINISHED'
  startTime: null
};

try {
  if (fs.existsSync(textsFilePath)) {
    const rawData = fs.readFileSync(textsFilePath, 'utf8');
    examTexts = JSON.parse(rawData);
    console.log(`[Data] Loaded ${examTexts.length} exam texts successfully.`);
    if (examTexts.length > 0) {
      currentExamState.textId = examTexts[0].id;
      currentExamState.textTitle = examTexts[0].title;
      currentExamState.content = examTexts[0].content_imlasiz || examTexts[0].content_imlali;
    }
  } else {
    console.warn(`[Data] Warning: texts.json not found at ${textsFilePath}`);
  }
} catch (err) {
  console.error(`[Data] Error loading texts.json:`, err.message);
}

// Serve Static Files
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// API: Get Network IP Addresses
app.get('/api/network-info', async (req, res) => {
  const ips = getLocalIpAddresses();
  const result = [];

  const domainUrl = PORT === 80 ? 'http://sinav.local' : `http://sinav.local:${PORT}`;
  let domainQr = '';
  try {
    domainQr = await qrcode.toDataURL(domainUrl);
  } catch (e) {
    console.error('QR code generation error:', e);
  }
  
  result.push({
    interface: 'Özel Adres',
    ip: 'sinav.local',
    port: PORT,
    url: domainUrl,
    qrDataUrl: domainQr
  });

  for (const item of ips) {
    const url = PORT === 80 ? `http://${item.ip}` : `http://${item.ip}:${PORT}`;
    let qrDataUrl = '';
    try {
      qrDataUrl = await qrcode.toDataURL(url);
    } catch (e) {
      console.error('QR code generation error:', e);
    }
    result.push({
      interface: item.interface,
      ip: item.ip,
      port: PORT,
      url,
      qrDataUrl
    });
  }

  res.json({ ips: result });
});

// API: Get Exam Texts List
app.get('/api/texts', (req, res) => {
  const summary = examTexts.map(t => ({
    id: t.id,
    title: t.title,
    snippet: t.content_imlasiz ? t.content_imlasiz.substring(0, 60) : '',
    content_imlasiz: t.content_imlasiz,
    content_imlali: t.content_imlali
  }));
  res.json(summary);
});

// API: Get Single Text Detail
app.get('/api/text/:id', (req, res) => {
  const textId = parseInt(req.params.id, 10);
  const found = examTexts.find(t => t.id === textId);
  if (found) {
    res.json(found);
  } else {
    res.status(404).json({ error: 'Text not found' });
  }
});

// Connected Users Map
const connectedUsers = new Map(); // socketId -> { socketId, role, name, ip, progress, result }

io.on('connection', (socket) => {
  const clientIp = socket.handshake.address.replace(/^.*:/, '') || '127.0.0.1';
  console.log(`[Connect] Socket ${socket.id} connected from ${clientIp}`);

  // Send Initial Room State & Texts
  socket.emit('init_state', {
    exam: currentExamState,
    textsSummary: examTexts.map(t => ({
      id: t.id,
      title: t.title,
      snippet: t.content_imlasiz ? t.content_imlasiz.substring(0, 60) : '',
      content_imlasiz: t.content_imlasiz,
      content_imlali: t.content_imlali
    }))
  });

  // Role Registration
  socket.on('register_role', (data) => {
    const role = data.role; // 'teacher' | 'student'
    const name = data.name || (role === 'teacher' ? 'Öğretmen' : `Öğrenci-${socket.id.substring(0, 4)}`);

    connectedUsers.set(socket.id, {
      socketId: socket.id,
      role,
      name,
      ip: clientIp,
      status: 'Hazır',
      progress: null,
      result: null
    });

    broadcastStudentList();
  });

  // Teacher Configures Exam
  socket.on('teacher_configure_exam', (config) => {
    const user = connectedUsers.get(socket.id);
    if (user && user.role !== 'teacher') return; // only teacher can configure

    let selectedTextObj = examTexts.find(t => t.id === parseInt(config.textId, 10));
    let textContent = '';
    let textTitle = 'Özel Metin';

    if (config.textId === 'custom' && config.customText) {
      textContent = config.customText;
      textTitle = 'Özel Çalışma Metni';
    } else if (selectedTextObj) {
      textTitle = selectedTextObj.title;
      textContent = config.imlaMode === 'imlali' ? selectedTextObj.content_imlali : selectedTextObj.content_imlasiz;
    } else if (examTexts.length > 0) {
      selectedTextObj = examTexts[0];
      textTitle = selectedTextObj.title;
      textContent = config.imlaMode === 'imlali' ? selectedTextObj.content_imlali : selectedTextObj.content_imlasiz;
    }

    currentExamState.textId = config.textId;
    currentExamState.textTitle = textTitle;
    currentExamState.imlaMode = config.imlaMode || 'imlasiz';
    currentExamState.durationSeconds = parseInt(config.durationSeconds, 10) || 180;
    currentExamState.customText = config.customText || '';
    currentExamState.content = textContent;

    io.emit('exam_configured', currentExamState);
  });

  // Teacher Starts Exam for All Students
  socket.on('teacher_start_exam', () => {
    const user = connectedUsers.get(socket.id);
    if (user && user.role !== 'teacher') return;

    // Reset student states
    for (const [sId, std] of connectedUsers.entries()) {
      if (std.role === 'student') {
        std.status = 'Yazıyor';
        std.progress = null;
        std.result = null;
      }
    }

    currentExamState.status = 'COUNTDOWN';
    io.emit('exam_countdown_start', { exam: currentExamState });
    broadcastStudentList();

    // 5-second countdown on server, then start
    setTimeout(() => {
      currentExamState.status = 'RUNNING';
      currentExamState.startTime = Date.now();
      io.emit('exam_started', { exam: currentExamState });
    }, 5000);
  });

  // Live Student Typing Progress
  socket.on('student_progress', (data) => {
    const student = connectedUsers.get(socket.id);
    if (!student) return;

    student.progress = {
      typedCount: data.typedCount || 0,
      correctCount: data.correctCount || 0,
      wrongCount: data.wrongCount || 0,
      dkp: data.dkp || 0,
      errorRate: data.errorRate || 0
    };

    // Broadcast live telemetry to teacher
    socket.broadcast.emit('student_progress_updated', {
      socketId: socket.id,
      name: student.name,
      progress: student.progress
    });
  });

  // Student Submits Final Results
  socket.on('student_finish_exam', (resultData) => {
    const student = connectedUsers.get(socket.id);
    if (!student) return;

    student.status = 'Tamamladı';
    student.result = resultData;

    io.emit('student_result_submitted', {
      socketId: socket.id,
      student
    });
    broadcastStudentList();
  });

  // Teacher Resets Exam
  socket.on('teacher_reset_exam', () => {
    currentExamState.status = 'IDLE';
    for (const [sId, std] of connectedUsers.entries()) {
      std.status = 'Hazır';
      std.progress = null;
      std.result = null;
    }
    io.emit('exam_reset', currentExamState);
    broadcastStudentList();
  });

  // Disconnect Handling
  socket.on('disconnect', () => {
    console.log(`[Disconnect] Socket ${socket.id} disconnected`);
    connectedUsers.delete(socket.id);
    broadcastStudentList();
  });
});

function broadcastStudentList() {
  const students = Array.from(connectedUsers.values()).filter(u => u.role === 'student');
  io.emit('student_list_updated', students);
}

// Helper: Get local IPv4 addresses
function getLocalIpAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [{ interface: 'Localhost', ip: '127.0.0.1' }];

  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push({ interface: name, ip: net.address });
      }
    }
  }
  return addresses;
}

// Start Server
server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIpAddresses();
  const domainUrl = PORT === 80 ? 'http://sinav.local' : `http://sinav.local:${PORT}`;
  console.log('\n==================================================');
  console.log('🚀 M58 BİLİŞİM - İnternetsiz Klavye Sınav Sistemi Başlatıldı!');
  console.log(`📍 Öğretmen Girişi (Bu Bilgisayar): http://localhost:${PORT}`);
  console.log('🌐 Öğrenciler için Yerel Ağ Bağlantı Adresleri:');
  console.log(`   👉 ${domainUrl} (Özel Yerel İsim)`);
  ips.forEach(item => {
    const url = PORT === 80 ? `http://${item.ip}` : `http://${item.ip}:${PORT}`;
    console.log(`   👉 ${url}`);
  });
  console.log('==================================================\n');
});
