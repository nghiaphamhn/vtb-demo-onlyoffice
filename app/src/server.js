const path = require('path');
const express = require('express');
const multer = require('multer');
const {
  config,
  getExtension,
  getMimeType,
  getDocumentType,
  isSupportedExtension,
  resolveOnlyOfficePublicUrl,
} = require('./config');
const minio = require('./minio');
const onlyoffice = require('./onlyoffice');
const { createBlankOfficeFile } = require('./templates');

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
});

function sanitizeFilename(rawName) {
  // Decode UTF-8 filename from multer (latin1 -> utf8) if needed, and strip path traversal
  const base = path.basename(String(rawName || '').trim());
  return base.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
}

// Health check for App, MinIO, and ONLYOFFICE Document Server
app.get('/api/health', async (_req, res) => {
  const status = { app: 'ok', minio: 'unknown', onlyoffice: 'unknown' };

  try {
    await minio.listFiles();
    status.minio = 'ok';
  } catch (err) {
    status.minio = `error: ${err.message}`;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const ooRes = await fetch(`${config.onlyoffice.internalUrl}/healthcheck`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    const text = (await ooRes.text()).trim();
    status.onlyoffice = ooRes.ok && text === 'true' ? 'ok' : `starting (${text || ooRes.status})`;
  } catch (err) {
    status.onlyoffice = `starting (${err.message})`;
  }

  res.json(status);
});

// Metadata for frontend UI
app.get('/api/meta', (req, res) => {
  res.json({
    users: config.mockUsers,
    onlyofficePublicUrl: resolveOnlyOfficePublicUrl(req),
    minioBucket: config.minio.bucket,
  });
});

// List all documents in MinIO
app.get('/api/files', async (_req, res) => {
  try {
    const files = await minio.listFiles();
    const enriched = files.map((f) => ({
      ...f,
      ext: getExtension(f.name),
      documentType: getDocumentType(f.name),
      editable: config.editableExtensions.has(getExtension(f.name)),
    }));
    res.json({ files: enriched });
  } catch (err) {
    console.error('[API] List files error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Upload file to MinIO
app.post('/api/files/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Vui lòng chọn file để tải lên.' });
    }
    // Fix UTF-8 filename encoding from multipart headers
    const decodedName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const filename = sanitizeFilename(decodedName);

    if (!filename || !isSupportedExtension(filename)) {
      return res.status(400).json({
        error: 'Định dạng file không được hỗ trợ. Hỗ trợ: docx, xlsx, pptx, doc, xls, ppt, odt, ods, odp, rtf, txt, csv, pdf.',
      });
    }

    const docKey = onlyoffice.generateDocKey(filename);
    await minio.putFile(filename, req.file.buffer, getMimeType(filename), docKey);
    console.log(`[Upload] Saved "${filename}" to MinIO (docKey=${docKey})`);

    res.status(201).json({
      name: filename,
      size: req.file.size,
      docKey,
    });
  } catch (err) {
    console.error('[API] Upload error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Create a blank Office document (.docx, .xlsx, .pptx)
app.post('/api/files/create', async (req, res) => {
  try {
    const { name, type } = req.body || {};
    const ext = String(type || '').toLowerCase();
    if (!['docx', 'xlsx', 'pptx'].includes(ext)) {
      return res.status(400).json({ error: 'Loại file không hợp lệ. Chỉ hỗ trợ docx, xlsx, pptx.' });
    }

    let cleanName = sanitizeFilename(name || `Tai_lieu_${Date.now()}`);
    if (!cleanName.toLowerCase().endsWith(`.${ext}`)) {
      cleanName = `${cleanName}.${ext}`;
    }

    if (await minio.fileExists(cleanName)) {
      return res.status(409).json({ error: `File "${cleanName}" đã tồn tại.` });
    }

    const buffer = await createBlankOfficeFile(ext);
    const docKey = onlyoffice.generateDocKey(cleanName);
    await minio.putFile(cleanName, buffer, getMimeType(cleanName), docKey);
    console.log(`[Create] Created blank "${cleanName}" in MinIO (docKey=${docKey})`);

    res.status(201).json({ name: cleanName, size: buffer.length, docKey });
  } catch (err) {
    console.error('[API] Create file error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Download file from MinIO to browser
app.get('/api/files/:name/download', async (req, res) => {
  try {
    const filename = sanitizeFilename(req.params.name);
    const { stream, contentType, contentLength } = await minio.getFileStream(filename);
    res.setHeader('Content-Type', contentType);
    if (contentLength) {
      res.setHeader('Content-Length', String(contentLength));
    }
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
    stream.pipe(res);
  } catch (err) {
    if (err?.$metadata?.httpStatusCode === 404 || err?.name === 'NoSuchKey') {
      return res.status(404).json({ error: 'Không tìm thấy file.' });
    }
    console.error('[API] Download error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Delete file from MinIO
app.delete('/api/files/:name', async (req, res) => {
  try {
    const filename = sanitizeFilename(req.params.name);
    await minio.deleteFile(filename);
    console.log(`[Delete] Removed "${filename}" from MinIO`);
    res.json({ deleted: filename });
  } catch (err) {
    console.error('[API] Delete error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Generate ONLYOFFICE editor configuration with MinIO Presigned URL + JWT
app.get('/api/editor/config', async (req, res) => {
  try {
    const filename = sanitizeFilename(req.query.file);
    if (!filename) {
      return res.status(400).json({ error: 'Thiếu tham số file.' });
    }

    const userId = String(req.query.userId || config.mockUsers[0].id);
    const mode = req.query.mode === 'view' ? 'view' : 'edit';
    const editorType = req.query.type === 'mobile' ? 'mobile' : 'desktop';
    const user = config.mockUsers.find((u) => u.id === userId) || config.mockUsers[0];

    const meta = await minio.getFileMetadata(filename);
    const docKey = meta.docKey || onlyoffice.fallbackDocKey(filename, meta.etag);

    // Direct MinIO Presigned GET URL for ONLYOFFICE Document Server (internal Docker network)
    const presignedUrl = await minio.getInternalPresignedGetUrl(filename);
    const callbackUrl = `${config.appInternalUrl}/api/onlyoffice/callback?file=${encodeURIComponent(filename)}`;

    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${config.port}`;
    const logoUrl = `${protocol}://${hostHeader}/vietinbank-logo.png`;

    const editorConfig = onlyoffice.buildEditorConfig({
      objectKey: filename,
      docKey,
      presignedUrl,
      user,
      mode,
      callbackUrl,
      logoUrl,
      editorType,
    });

    res.json({
      onlyofficePublicUrl: resolveOnlyOfficePublicUrl(req),
      config: editorConfig,
      meta: {
        filename,
        docKey,
        user,
        mode: editorConfig.editorConfig.mode,
      },
    });
  } catch (err) {
    if (err?.$metadata?.httpStatusCode === 404 || err?.name === 'NotFound') {
      return res.status(404).json({ error: 'File không tồn tại trên MinIO.' });
    }
    console.error('[API] Editor config error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ONLYOFFICE Document Server Callback Handler (Force Save status=6 & Final Save status=2)
app.post('/api/onlyoffice/callback', async (req, res) => {
  const filename = sanitizeFilename(req.query.file);

  let payload;
  try {
    payload = onlyoffice.verifyCallbackJwt(req);
  } catch (err) {
    console.error(`[Callback] JWT verification failed for "${filename}":`, err.message);
    return res.status(403).json({ error: 1, message: 'Invalid JWT' });
  }

  const { status, url, key, users } = payload;
  console.log(`[Callback] file="${filename}" status=${status} key=${key} users=${JSON.stringify(users || [])}`);

  // status 2: Document is ready for saving (all users closed editor)
  // status 6: Document is being edited, Force Save triggered (Ctrl+S)
  if ((status === 2 || status === 6) && url) {
    try {
      const downloadUrl = onlyoffice.rewriteOnlyOfficeInternalUrl(url);
      console.log(`[Callback] Downloading updated file from ${downloadUrl}`);

      const response = await fetch(downloadUrl);
      if (!response.ok) {
        throw new Error(`ONLYOFFICE download failed: HTTP ${response.status}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // On Force Save (status=6), KEEP the same docKey so active co-editing sessions stay unified.
      // On Final Save (status=2), GENERATE a new docKey so the next editing session loads fresh from MinIO.
      const nextDocKey = status === 6 ? key : onlyoffice.generateDocKey(filename);

      await minio.putFile(filename, buffer, getMimeType(filename), nextDocKey);
      console.log(
        `[Callback] Saved "${filename}" to MinIO (${buffer.length} bytes, status=${status}, nextDocKey=${nextDocKey})`
      );
    } catch (err) {
      console.error(`[Callback] Failed to save "${filename}":`, err);
      return res.status(500).json({ error: 1, message: err.message });
    }
  }

  // ONLYOFFICE requires { "error": 0 } to acknowledge callback
  return res.json({ error: 0 });
});

async function seedSampleFileIfEmpty() {
  const files = await minio.listFiles();
  if (files.length === 0) {
    const sampleName = 'Welcome_OnlyOffice_Demo.docx';
    const buffer = await createBlankOfficeFile(
      'docx',
      'Chào mừng bạn đến với ONLYOFFICE Self-Hosted Demo (MinIO Presigned URL + Force Save + Co-editing)!'
    );
    const docKey = onlyoffice.generateDocKey(sampleName);
    await minio.putFile(sampleName, buffer, getMimeType(sampleName), docKey);
    console.log(`[Seed] Created sample file "${sampleName}" in MinIO.`);
  }
}

async function start() {
  await minio.ensureBucket();
  await seedSampleFileIfEmpty();

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`[App] ONLYOFFICE Self-Hosted Demo running on http://0.0.0.0:${config.port}`);
    console.log(`[App] Internal URL: ${config.appInternalUrl}`);
    console.log(`[App] ONLYOFFICE Internal URL: ${config.onlyoffice.internalUrl}`);
    console.log(`[App] MinIO Endpoint: ${config.minio.internalEndpoint} (bucket: ${config.minio.bucket})`);
  });
}

start().catch((err) => {
  console.error('[App] Fatal startup error:', err);
  process.exit(1);
});
