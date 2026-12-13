const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { config, getExtension, getDocumentType } = require('./config');

function generateDocKey(objectKey) {
  const hash = crypto.createHash('sha1').update(objectKey).digest('hex').slice(0, 12);
  const rand = crypto.randomBytes(4).toString('hex');
  return `doc_${hash}_${Date.now()}_${rand}`;
}

function fallbackDocKey(objectKey, etag) {
  const hash = crypto
    .createHash('sha1')
    .update(`${objectKey}:${etag || '0'}`)
    .digest('hex')
    .slice(0, 24);
  return `doc_${hash}`;
}

function signJwt(payload) {
  return jwt.sign(payload, config.jwtSecret, { algorithm: 'HS256' });
}

function verifyCallbackJwt(req) {
  const authHeader =
    req.headers.authorizationjwt ||
    req.headers.authorization ||
    req.headers.Authorization ||
    '';
  let token = null;

  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.body && typeof req.body.token === 'string') {
    token = req.body.token;
  }

  if (!token) {
    throw new Error('Missing JWT token in ONLYOFFICE callback');
  }

  const decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  // When JWT is sent in Authorization header, ONLYOFFICE wraps the body inside decoded.payload
  return decoded.payload || decoded;
}

/**
 * ONLYOFFICE Document Server generates download URLs using the public origin
 * that the browser used to load the editor (e.g. http://localhost:8080/cache/files/...).
 * Inside Docker, the Node.js app cannot reach localhost:8080; it must use http://onlyoffice:80.
 */
function rewriteOnlyOfficeInternalUrl(rawUrl) {
  if (!rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    const internalBase = new URL(config.onlyoffice.internalUrl);
    parsed.protocol = internalBase.protocol;
    parsed.hostname = internalBase.hostname;
    parsed.port = internalBase.port;
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function buildEditorConfig({ objectKey, docKey, presignedUrl, user, mode, callbackUrl, logoUrl, editorType = 'desktop' }) {
  const ext = getExtension(objectKey);
  const isEditable = config.editableExtensions.has(ext);
  const effectiveMode = mode === 'edit' && isEditable ? 'edit' : 'view';
  const effectiveType = editorType === 'mobile' ? 'mobile' : 'desktop';

  const customization = {
    autosave: true,
    forcesave: true,
    compactHeader: true,
    chat: true,
    comments: true,
  };

  // Official ONLYOFFICE White Label API config (active automatically when using Developer/Enterprise license)
  if (logoUrl) {
    customization.logo = {
      image: logoUrl,
      imageDark: logoUrl,
      imageLight: logoUrl,
      url: '/',
      visible: false,
    };
  }

  const editorPayload = {
    documentType: getDocumentType(objectKey),
    type: effectiveType,
    document: {
      fileType: ext,
      key: docKey,
      title: objectKey,
      url: presignedUrl,
      permissions: {
        edit: effectiveMode === 'edit',
        download: true,
        print: true,
        comment: true,
        review: effectiveMode === 'edit',
        copy: true,
      },
    },
    editorConfig: {
      mode: effectiveMode,
      lang: 'en',
      callbackUrl,
      user: {
        id: user.id,
        name: user.name,
      },
      customization,
    },
  };

  editorPayload.token = signJwt(editorPayload);
  return editorPayload;
}

module.exports = {
  generateDocKey,
  fallbackDocKey,
  signJwt,
  verifyCallbackJwt,
  rewriteOnlyOfficeInternalUrl,
  buildEditorConfig,
};
