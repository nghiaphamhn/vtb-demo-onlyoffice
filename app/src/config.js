const path = require('path');

const MIME_TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  odt: 'application/vnd.oasis.opendocument.text',
  rtf: 'application/rtf',
  txt: 'text/plain',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  csv: 'text/csv',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ppt: 'application/vnd.ms-powerpoint',
  odp: 'application/vnd.oasis.opendocument.presentation',
  pdf: 'application/pdf',
};

const DOCUMENT_TYPES = {
  word: ['docx', 'doc', 'odt', 'rtf', 'txt', 'pdf'],
  cell: ['xlsx', 'xls', 'ods', 'csv'],
  slide: ['pptx', 'ppt', 'odp'],
};

const EDITABLE_EXTENSIONS = new Set(['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'txt', 'csv']);

const MOCK_USERS = [
  { id: 'user-a', name: 'Nguyễn Văn A', color: '#2563eb' },
  { id: 'user-b', name: 'Trần Thị B', color: '#16a34a' },
  { id: 'user-c', name: 'Lê Hoàng C', color: '#9333ea' },
];

const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  appInternalUrl: (process.env.APP_INTERNAL_URL || 'http://app:3000').replace(/\/+$/, ''),
  onlyoffice: {
    port: parseInt(process.env.ONLYOFFICE_PORT || '8080', 10),
    internalUrl: (process.env.ONLYOFFICE_INTERNAL_URL || 'http://onlyoffice:80').replace(/\/+$/, ''),
    publicUrl: (process.env.ONLYOFFICE_PUBLIC_URL || '').replace(/\/+$/, ''),
  },
  jwtSecret: process.env.JWT_SECRET || 'super-secret-onlyoffice-jwt-key-change-me',
  minio: {
    internalEndpoint: (process.env.MINIO_INTERNAL_ENDPOINT || 'http://minio:9000').replace(/\/+$/, ''),
    accessKey: process.env.MINIO_ROOT_USER || 'minioadmin',
    secretKey: process.env.MINIO_ROOT_PASSWORD || 'minioadmin123',
    bucket: process.env.MINIO_BUCKET || 'documents',
    presignExpiresSeconds: parseInt(process.env.MINIO_PRESIGN_EXPIRES_SECONDS || '3600', 10),
  },
  mimeTypes: MIME_TYPES,
  documentTypes: DOCUMENT_TYPES,
  editableExtensions: EDITABLE_EXTENSIONS,
  mockUsers: MOCK_USERS,
};

function getExtension(filename) {
  return path.extname(filename || '').replace(/^\./, '').toLowerCase();
}

function getMimeType(filename) {
  const ext = getExtension(filename);
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function getDocumentType(filename) {
  const ext = getExtension(filename);
  for (const [docType, exts] of Object.entries(DOCUMENT_TYPES)) {
    if (exts.includes(ext)) return docType;
  }
  return 'word';
}

function isSupportedExtension(filename) {
  const ext = getExtension(filename);
  return Object.prototype.hasOwnProperty.call(MIME_TYPES, ext);
}

function resolveOnlyOfficePublicUrl(req) {
  if (config.onlyoffice.publicUrl) {
    return config.onlyoffice.publicUrl;
  }
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
  const hostname = hostHeader.split(':')[0];
  return `${protocol}://${hostname}:${config.onlyoffice.port}`;
}

module.exports = {
  config,
  getExtension,
  getMimeType,
  getDocumentType,
  isSupportedExtension,
  resolveOnlyOfficePublicUrl,
};
