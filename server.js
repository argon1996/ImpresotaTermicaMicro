require('dotenv').config();
const express = require('express');
const cors = require('cors');
const iconv = require('iconv-lite');
const printer = require('@thiagoelg/node-printer');

const app = express();
app.use(cors());
app.use(express.json());

// ---- LOG HELPERS ----
const now = () => new Date().toISOString();
const log  = (...a) => console.log(`[${now()}]`, ...a);
const err  = (...a) => console.error(`[${now()}]`, ...a);

const PORT = process.env.PORT || 3001;
const DEFAULT_PRINTER = process.env.PRINTER_NAME || 'ImpresoraTermica';

// ---- HEALTH ----
app.get('/health', (_req, res) => {
  log('GET /health');
  res.json({ ok: true, ts: now() });
});

// ---- LIST PRINTERS ----
app.get('/printers', (_req, res) => {
  try {
    const printers = printer.getPrinters();
    const names = printers.map(p => p.name);
    log('GET /printers ->', names);
    res.json(names);
  } catch (e) {
    err('GET /printers ERROR:', e);
    res.status(500).json({ ok: false, error: String(e) });
  }
});

// ---- PRINT TEXT ----
app.post('/print/text', (req, res) => {
  const { text, printerName } = req.body || {};
  const name = (printerName || DEFAULT_PRINTER);

  log('POST /print/text body =', { textLen: (text || '').length, printerName: name });

  if (!text || !text.trim()) {
    log('POST /print/text -> 400 (texto vacío)');
    return res.status(400).json({ ok: false, error: 'Texto vacío' });
  }

  // valida existencia impresora por nombre (case-insensitive)
  const available = (printer.getPrinters() || []).map(p => p.name);
  const match = available.find(n => n.toLowerCase() === name.toLowerCase());
  if (!match) {
    err('POST /print/text -> PRINTER_NOT_FOUND', { requested: name, available });
    return res.status(404).json({ ok: false, error: 'PRINTER_NOT_FOUND', available });
  }

  const data = iconv.encode(text + '\n', 'cp437');
  printer.printDirect({
    data,
    printer: match,
    type: 'RAW',
    success: (jobID) => {
      log('POST /print/text OK jobID=', jobID);
      res.json({ ok: true, jobID });
    },
    error: (e) => {
      err('POST /print/text ERROR:', e);
      res.status(500).json({ ok: false, error: String(e) });
    }
  });
});

// ---- OPEN DRAWER ----
app.post('/drawer/open', (req, res) => {
  const { printerName } = req.body || {};
  const name = (printerName || DEFAULT_PRINTER);
  log('POST /drawer/open body =', { printerName: name });

  const available = (printer.getPrinters() || []).map(p => p.name);
  const match = available.find(n => n.toLowerCase() === name.toLowerCase());
  if (!match) {
    err('POST /drawer/open -> PRINTER_NOT_FOUND', { requested: name, available });
    return res.status(404).json({ ok: false, error: 'PRINTER_NOT_FOUND', available });
  }

  // ESC p 0 0x19 0xFA
  const kick = Buffer.from([0x1B, 0x70, 0x00, 0x19, 0xFA]);
  printer.printDirect({
    data: kick,
    printer: match,
    type: 'RAW',
    success: (jobID) => {
      log('POST /drawer/open OK jobID=', jobID);
      res.json({ ok: true, jobID });
    },
    error: (e) => {
      err('POST /drawer/open ERROR:', e);
      res.status(500).json({ ok: false, error: String(e) });
    }
  });
});

// ---- OPTIONAL: PRINT RAW BASE64 (útil para pruebas) ----
app.post('/print/raw', (req, res) => {
  const { dataBase64, printerName } = req.body || {};
  const name = (printerName || DEFAULT_PRINTER);
  log('POST /print/raw body =', { dataLen: (dataBase64 || '').length, printerName: name });

  if (!dataBase64) return res.status(400).json({ ok: false, error: 'dataBase64 requerido' });

  const available = (printer.getPrinters() || []).map(p => p.name);
  const match = available.find(n => n.toLowerCase() === name.toLowerCase());
  if (!match) {
    err('POST /print/raw -> PRINTER_NOT_FOUND', { requested: name, available });
    return res.status(404).json({ ok: false, error: 'PRINTER_NOT_FOUND', available });
  }

  const buf = Buffer.from(dataBase64, 'base64');
  printer.printDirect({
    data: buf,
    printer: match,
    type: 'RAW',
    success: (jobID) => {
      log('POST /print/raw OK jobID=', jobID);
      res.json({ ok: true, jobID });
    },
    error: (e) => {
      err('POST /print/raw ERROR:', e);
      res.status(500).json({ ok: false, error: String(e) });
    }
  });
});

// ---- START ----
app.listen(PORT, () => log(`Microservicio impresión en http://localhost:${PORT}  (DEFAULT_PRINTER="${DEFAULT_PRINTER}")`));
