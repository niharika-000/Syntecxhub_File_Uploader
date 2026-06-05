// Global state
let selectedFile = null;

// DOM Elements
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const selectedFileContainer = document.getElementById('selectedFileContainer');
const selectedFileName = document.getElementById('selectedFileName');
const selectedFileSize = document.getElementById('selectedFileSize');
const uploadBtn = document.getElementById('uploadBtn');
const cancelSelectBtn = document.getElementById('cancelSelectBtn');
const progressContainer = document.getElementById('progressContainer');
const progressBar = document.getElementById('progressBar');
const progressPercent = document.getElementById('progressPercent');
const refreshBtn = document.getElementById('refreshBtn');
const emptyState = document.getElementById('emptyState');
const filesTableWrapper = document.getElementById('filesTableWrapper');
const filesList = document.getElementById('filesList');
const toastContainer = document.getElementById('toastContainer');
const maxSizeBadge = document.getElementById('max-size-badge');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  fetchFiles();
  setupDragAndDrop();
  setupFileInput();
});

// Toast Notifications
function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  // Choose icon based on type
  let iconSvg = '';
  if (type === 'success') {
    iconSvg = `<svg class="toast-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
  } else if (type === 'error') {
    iconSvg = `<svg class="toast-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;
  } else {
    iconSvg = `<svg class="toast-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
  }

  toast.innerHTML = `
    ${iconSvg}
    <div class="toast-message">${message}</div>
    <button class="toast-close">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>
  `;

  toastContainer.appendChild(toast);
  
  // Slide in
  setTimeout(() => toast.classList.add('show'), 10);

  // Auto remove
  const autoCloseTimer = setTimeout(() => {
    slideOutAndRemove(toast);
  }, 4000);

  // Close button handler
  toast.querySelector('.toast-close').addEventListener('click', () => {
    clearTimeout(autoCloseTimer);
    slideOutAndRemove(toast);
  });
}

function slideOutAndRemove(toast) {
  toast.classList.remove('show');
  toast.addEventListener('transitionend', () => {
    toast.remove();
  });
}

// Drag & Drop Setup
function setupDragAndDrop() {
  // Prevent default drag behaviors
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropzone.addEventListener(eventName, preventDefaults, false);
  });

  function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  // Visual highlights
  ['dragenter', 'dragover'].forEach(eventName => {
    dropzone.addEventListener(eventName, () => dropzone.classList.add('dragover'), false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropzone.addEventListener(eventName, () => dropzone.classList.remove('dragover'), false);
  });

  // Handle dropped files
  dropzone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    if (files.length > 0) {
      handleFileSelection(files[0]);
    }
  });

  // Click to select
  dropzone.addEventListener('click', () => {
    fileInput.click();
  });
}

// File Input Setup
function setupFileInput() {
  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleFileSelection(e.target.files[0]);
    }
  });

  cancelSelectBtn.addEventListener('click', resetSelection);
  uploadBtn.addEventListener('click', uploadSelectedFile);
  refreshBtn.addEventListener('click', fetchFiles);
}

// Process Selected File
function handleFileSelection(file) {
  selectedFile = file;
  selectedFileName.textContent = file.name;
  selectedFileSize.textContent = formatBytes(file.size);
  
  // Show detail panel, hide dropzone core contents (or dropzone itself)
  dropzone.style.display = 'none';
  selectedFileContainer.style.display = 'flex';
  progressContainer.style.display = 'none';
}

// Reset State
function resetSelection() {
  selectedFile = null;
  fileInput.value = '';
  dropzone.style.display = 'flex';
  selectedFileContainer.style.display = 'none';
  progressContainer.style.display = 'none';
  progressBar.style.width = '0%';
  progressPercent.textContent = '0%';
}

// Upload File via XHR for Progress Tracking
function uploadSelectedFile() {
  if (!selectedFile) return;

  const formData = new FormData();
  formData.append('file', selectedFile);

  const xhr = new XMLHttpRequest();
  
  // Setup progress listener
  xhr.upload.addEventListener('progress', (e) => {
    if (e.lengthComputable) {
      const percentComplete = Math.round((e.loaded / e.total) * 100);
      progressContainer.style.display = 'block';
      selectedFileContainer.style.display = 'none'; // hide buttons during upload
      progressBar.style.width = `${percentComplete}%`;
      progressPercent.textContent = `${percentComplete}%`;
    }
  });

  // Setup completion listener
  xhr.addEventListener('load', () => {
    let response = {};
    try {
      response = JSON.parse(xhr.responseText);
    } catch (e) {
      response = { error: 'Invalid response from server.' };
    }

    if (xhr.status >= 200 && xhr.status < 300) {
      showToast(response.message || 'File uploaded successfully!', 'success');
      resetSelection();
      fetchFiles();
    } else {
      showToast(response.error || 'Failed to upload file.', 'error');
      // Show upload action buttons again so user can retry
      progressContainer.style.display = 'none';
      selectedFileContainer.style.display = 'flex';
    }
  });

  xhr.addEventListener('error', () => {
    showToast('A network error occurred during upload.', 'error');
    progressContainer.style.display = 'none';
    selectedFileContainer.style.display = 'flex';
  });

  xhr.open('POST', '/api/files/upload', true);
  xhr.send(formData);
}

// Fetch Files List
async function fetchFiles() {
  // Rotate refresh button icon to give live UI feedback
  const svgIcon = refreshBtn.querySelector('svg');
  if (svgIcon) svgIcon.style.transform = 'rotate(360deg)';

  try {
    const response = await fetch('/api/files');
    if (!response.ok) {
      throw new Error(`Server returned code ${response.status}`);
    }
    const files = await response.json();
    renderFiles(files);
  } catch (err) {
    showToast(`Failed to load files: ${err.message}`, 'error');
  } finally {
    // Reset icon transform
    if (svgIcon) {
      setTimeout(() => {
        svgIcon.style.transform = 'none';
      }, 500);
    }
  }
}

// Render Files to DOM
function renderFiles(files) {
  filesList.innerHTML = '';

  if (files.length === 0) {
    emptyState.style.display = 'flex';
    filesTableWrapper.style.display = 'none';
    return;
  }

  emptyState.style.display = 'none';
  filesTableWrapper.style.display = 'block';

  files.forEach(file => {
    const tr = document.createElement('tr');
    
    // File metadata variables
    const filename = file.filename;
    const size = formatBytes(file.length || 0);
    const date = formatDate(file.uploadDate);
    const mimeType = file.contentType || 'unknown';
    
    // Check if inline preview is supported (images, pdfs, basic media)
    const isPreviewable = /image|pdf|audio|video/i.test(mimeType);
    
    tr.innerHTML = `
      <td class="filename-cell" title="${escapeHtml(filename)}">${escapeHtml(filename)}</td>
      <td>${size}</td>
      <td>${date}</td>
      <td><span class="type-badge">${escapeHtml(mimeType.split('/')[1] || mimeType)}</span></td>
      <td class="actions-col">
        <div class="actions-cell">
          ${isPreviewable ? `
            <a href="/api/files/${file._id}/download?inline=true" target="_blank" class="btn btn-secondary btn-icon-text" title="View inline">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              View
            </a>
          ` : ''}
          <a href="/api/files/${file._id}/download" class="btn btn-secondary btn-icon-text" title="Download file">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Download
          </a>
          <button class="btn btn-danger btn-icon-text delete-btn" data-id="${file._id}" data-name="${escapeHtml(filename)}">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
            Delete
          </button>
        </div>
      </td>
    `;

    filesList.appendChild(tr);
  });

  // Bind Delete buttons
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const button = e.currentTarget;
      const fileId = button.getAttribute('data-id');
      const filename = button.getAttribute('data-name');
      
      if (confirm(`Are you sure you want to delete "${filename}"?`)) {
        await deleteFile(fileId);
      }
    });
  });
}

// Delete File API call
async function deleteFile(id) {
  try {
    const response = await fetch(`/api/files/${id}`, {
      method: 'DELETE'
    });
    const data = await response.json();
    
    if (response.ok) {
      showToast(data.message || 'File deleted successfully.', 'success');
      fetchFiles();
    } else {
      showToast(data.error || 'Failed to delete file.', 'error');
    }
  } catch (err) {
    showToast(`Error deleting file: ${err.message}`, 'error');
  }
}

// Helper Utilities
function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
