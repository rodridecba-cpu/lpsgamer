import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '256kb' }));

interface BridgeHeartbeat {
  uid: string;
  active: boolean;
  processName: string;
  windowTitle: string;
  lastSeenAt: number;
  sessionMinutesReported: number;
}

// In-memory store for real-time local L2.exe detector script heartbeats.
// Expires automatically if no heartbeat arrives within 45 seconds.
const l2BridgeState = new Map<string, BridgeHeartbeat>();

const SAFE_UID_RE = /^[a-zA-Z0-9_\-]{1,128}$/;

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'lsp-gamer-portal' });
});

// Receives real heartbeats from the downloadable Windows PowerShell L2.exe detector script.
app.post('/api/l2-bridge/heartbeat', (req: Request, res: Response) => {
  const { uid, active, processName, windowTitle, sessionMinutesReported } = req.body ?? {};
  if (typeof uid !== 'string' || !SAFE_UID_RE.test(uid)) {
    res.status(400).json({ error: 'UID inválido.' });
    return;
  }
  const secret = process.env.L2_BRIDGE_SECRET;
  if (secret) {
    const provided = req.header('x-lsp-bridge-token') ?? req.header('x-konoha-bridge-token');
    if (provided !== secret) {
      res.status(401).json({ error: 'Token de detector inválido.' });
      return;
    }
  }
  const entry: BridgeHeartbeat = {
    uid,
    active: Boolean(active),
    processName: typeof processName === 'string' ? processName.slice(0, 48) : 'L2.exe',
    windowTitle: typeof windowTitle === 'string' ? windowTitle.slice(0, 80) : 'Lineage II',
    lastSeenAt: Date.now(),
    sessionMinutesReported:
      typeof sessionMinutesReported === 'number' && Number.isFinite(sessionMinutesReported)
        ? Math.max(0, Math.min(1440, Math.round(sessionMinutesReported)))
        : 0,
  };
  l2BridgeState.set(uid, entry);
  res.json({ ok: true, status: entry });
});

app.get('/api/l2-bridge/status/:uid', (req: Request, res: Response) => {
  const { uid } = req.params;
  if (typeof uid !== 'string' || !SAFE_UID_RE.test(uid)) {
    res.status(400).json({ error: 'UID inválido.' });
    return;
  }
  const entry = l2BridgeState.get(uid);
  if (!entry) {
    res.json({ connected: false, active: false, lastSeenAt: null, processName: null });
    return;
  }
  const ageMs = Date.now() - entry.lastSeenAt;
  const connected = ageMs <= 45_000;
  res.json({
    connected,
    active: connected && entry.active,
    lastSeenAt: entry.lastSeenAt,
    processName: entry.processName,
    windowTitle: entry.windowTitle,
    sessionMinutesReported: entry.sessionMinutesReported,
  });
});

// Serves a personalized PowerShell detector script that watches L2.exe / l2.bin on Windows
// and sends live status heartbeats back to the web portal.
app.get('/api/downloads/detector-script', (req: Request, res: Response) => {
  const rawUid = typeof req.query.uid === 'string' ? req.query.uid : 'TU_UID_DE_CLAN';
  const safeUid = SAFE_UID_RE.test(rawUid) ? rawUid : 'TU_UID_DE_CLAN';
  const baseUrl =
    process.env.APP_URL && process.env.APP_URL.startsWith('http')
      ? process.env.APP_URL.replace(/\/$/, '')
      : `${req.protocol}://${req.get('host')}`;

  const psScript = [
    '# LSP Gamer - Detector Automatico de Lineage 2 Interlude (Windows)',
    '# Detecta cuando L2.exe o l2.bin esta activo y reporta tu sesion al dashboard web.',
    `$PortalUrl = "${baseUrl}/api/l2-bridge/heartbeat"`,
    `$MemberUid = "${safeUid}"`,
    '$IntervalSec = 15',
    '$StartTime = $null',
    '',
    'Write-Host "===============================================" -ForegroundColor DarkMagenta',
    'Write-Host "   LSP GAMER - DETECTOR DE LINEAGE 2 ACTIVO" -ForegroundColor Yellow',
    'Write-Host "===============================================" -ForegroundColor DarkMagenta',
    'Write-Host "Monitoreando procesos L2.exe / l2.bin cada $IntervalSec s..."',
    'Write-Host "Presiona Ctrl + C para detener." -ForegroundColor Gray',
    '',
    'while ($true) {',
    '  $proc = Get-Process -Name "L2","l2","l2.bin" -ErrorAction SilentlyContinue | Select-Object -First 1',
    '  $isActive = $null -ne $proc',
    '  $minutes = 0',
    '  if ($isActive) {',
    '    if ($null -eq $StartTime) {',
    '      $StartTime = Get-Date',
    '      Write-Host "[$(Get-Date -Format HH:mm:ss)] Cliente Lineage 2 DETECTADO." -ForegroundColor Green',
    '    }',
    '    $minutes = [int]((Get-Date) - $StartTime).TotalMinutes',
    '  } else {',
    '    if ($null -ne $StartTime) {',
    '      Write-Host "[$(Get-Date -Format HH:mm:ss)] Cliente Lineage 2 CERRADO." -ForegroundColor DarkGray',
    '      $StartTime = $null',
    '    }',
    '  }',
    '  $payload = @{',
    '    uid = $MemberUid',
    '    active = $isActive',
    '    processName = if ($proc) { $proc.ProcessName } else { "L2.exe" }',
    '    windowTitle = if ($proc -and $proc.MainWindowTitle) { $proc.MainWindowTitle } else { "Lineage II" }',
    '    sessionMinutesReported = $minutes',
    '  } | ConvertTo-Json -Compress',
    '  try {',
    '    Invoke-RestMethod -Uri $PortalUrl -Method Post -ContentType "application/json" -Body $payload -TimeoutSec 8 | Out-Null',
    '  } catch {',
    '    Write-Host "[$(Get-Date -Format HH:mm:ss)] Esperando conexion con el portal..." -ForegroundColor DarkRed',
    '  }',
    '  Start-Sleep -Seconds $IntervalSec',
    '}',
  ].join('\r\n');

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="lsp_gamer_l2_detector.ps1"');
  res.send(psScript);
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LSP Gamer server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
