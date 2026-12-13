const userSelect = document.getElementById('user-select');
const modeSelect = document.getElementById('mode-select');
const fileListEl = document.getElementById('file-list');
const uploadForm = document.getElementById('upload-form');
const fileInput = document.getElementById('file-input');
const createForm = document.getElementById('create-form');
const newFileNameInput = document.getElementById('new-file-name');
const newFileTypeSelect = document.getElementById('new-file-type');
const refreshBtn = document.getElementById('refresh-btn');
const toastEl = document.getElementById('toast');
const statusMinioEl = document.getElementById('status-minio');
const statusOoEl = document.getElementById('status-oo');

function showToast(message, type = 'success') {
  toastEl.textContent = message;
  toastEl.className = `toast ${type}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toastEl.className = 'toast hidden';
  }, 4500);
}

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();

    if (data.minio === 'ok') {
      statusMinioEl.textContent = 'MinIO: Sẵn sàng';
      statusMinioEl.className = 'badge badge-ok';
    } else {
      statusMinioEl.textContent = `MinIO: ${data.minio}`;
      statusMinioEl.className = 'badge badge-err';
    }

    if (data.onlyoffice === 'ok') {
      statusOoEl.textContent = 'ONLYOFFICE: Sẵn sàng';
      statusOoEl.className = 'badge badge-ok';
    } else {
      statusOoEl.textContent = 'ONLYOFFICE: đang khởi động...';
      statusOoEl.className = 'badge badge-warn';
    }
  } catch {
    statusMinioEl.textContent = 'MinIO: lỗi kết nối';
    statusMinioEl.className = 'badge badge-err';
    statusOoEl.textContent = 'ONLYOFFICE: lỗi kết nối';
    statusOoEl.className = 'badge badge-err';
  }
}

async function loadMeta() {
  const res = await fetch('/api/meta');
  const data = await res.json();
  userSelect.innerHTML = data.users
    .map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)} (${escapeHtml(u.id)})</option>`)
    .join('');

  const savedUser = localStorage.getItem('oo_demo_user');
  if (savedUser && data.users.some((u) => u.id === savedUser)) {
    userSelect.value = savedUser;
  }
  const savedMode = localStorage.getItem('oo_demo_mode');
  if (savedMode) {
    modeSelect.value = savedMode;
  }
}

userSelect.addEventListener('change', () => {
  localStorage.setItem('oo_demo_user', userSelect.value);
});

modeSelect.addEventListener('change', () => {
  localStorage.setItem('oo_demo_mode', modeSelect.value);
});

function openEditor(filename) {
  const userId = userSelect.value || 'user-a';
  const mode = modeSelect.value || 'edit';
  const url = `/editor.html?file=${encodeURIComponent(filename)}&userId=${encodeURIComponent(userId)}&mode=${encodeURIComponent(mode)}`;
  if (window.innerWidth <= 768) {
    window.location.href = url;
  } else {
    window.open(url, '_blank');
  }
}

async function loadFiles() {
  try {
    const res = await fetch('/api/files');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Lỗi tải danh sách file');

    if (!data.files.length) {
      fileListEl.innerHTML = '<tr><td colspan="5" class="empty">Chưa có file nào trên MinIO. Hãy tải lên hoặc tạo file mới!</td></tr>';
      return;
    }

    fileListEl.innerHTML = data.files
      .map((f) => {
        const typeClass = `type-${f.documentType || 'word'}`;
        return `
          <tr>
            <td data-label="Tên file" class="file-name-cell"><strong>${escapeHtml(f.name)}</strong></td>
            <td data-label="Loại"><span class="type-pill ${typeClass}">${escapeHtml(f.ext || '?')}</span></td>
            <td data-label="Kích thước">${formatBytes(f.size)}</td>
            <td data-label="Cập nhật">${formatDate(f.lastModified)}</td>
            <td data-label="Thao tác" class="actions-cell">
              <button class="btn btn-primary btn-sm" data-action="open" data-file="${escapeHtml(f.name)}">Mở trình sửa</button>
              <a class="btn btn-secondary btn-sm" href="/api/files/${encodeURIComponent(f.name)}/download">Tải về</a>
              <button class="btn btn-danger btn-sm" data-action="delete" data-file="${escapeHtml(f.name)}">Xóa</button>
            </td>
          </tr>
        `;
      })
      .join('');
  } catch (err) {
    fileListEl.innerHTML = `<tr><td colspan="5" class="empty">Lỗi: ${escapeHtml(err.message)}</td></tr>`;
  }
}

fileListEl.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const filename = btn.dataset.file;

  if (action === 'open') {
    openEditor(filename);
  } else if (action === 'delete') {
    if (!confirm(`Bạn có chắc muốn xóa "${filename}" khỏi MinIO?`)) return;
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(filename)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Xóa thất bại');
      showToast(`Đã xóa "${filename}".`);
      await loadFiles();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
});

uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = fileInput.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await fetch('/api/files/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload thất bại');
    fileInput.value = '';
    showToast(`Đã tải lên "${data.name}" vào MinIO.`);
    await loadFiles();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

createForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = newFileNameInput.value.trim();
  const type = newFileTypeSelect.value;
  if (!name) return;

  try {
    const res = await fetch('/api/files/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, type }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Tạo file thất bại');
    newFileNameInput.value = '';
    showToast(`Đã tạo "${data.name}".`);
    await loadFiles();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

refreshBtn.addEventListener('click', () => {
  loadFiles();
  checkHealth();
});

(async function bootstrap() {
  await loadMeta();
  await loadFiles();
  await checkHealth();
  setInterval(checkHealth, 5000);
})();
