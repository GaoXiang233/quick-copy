const DEFAULT_SETTINGS = {
  enableHistory: true,
  historyLimit: 20
};

let historyList = [];
let currentSettings = { ...DEFAULT_SETTINGS };

async function loadSettings() {
  try {
    const result = await chrome.storage.local.get('quickCopySettings');
    if (result.quickCopySettings) {
      currentSettings = { ...DEFAULT_SETTINGS, ...result.quickCopySettings };
    }
  } catch (e) {
    console.error('加载设置失败:', e);
  }
}

async function loadHistory() {
  try {
    const result = await chrome.storage.local.get('quickCopyHistory');
    if (result.quickCopyHistory) {
      historyList = result.quickCopyHistory;
    } else {
      historyList = [];
    }
  } catch (e) {
    console.error('加载历史记录失败:', e);
    historyList = [];
  }
}

function formatTime(timestamp) {
  const now = Date.now();
  const diff = now - timestamp;
  
  if (diff < 60000) {
    return '刚刚';
  }
  
  if (diff < 3600000) {
    return `${Math.floor(diff / 60000)}分钟前`;
  }
  
  if (diff < 86400000) {
    return `${Math.floor(diff / 3600000)}小时前`;
  }
  
  const date = new Date(timestamp);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  
  if (diff < 604800000) {
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return `${weekdays[date.getDay()]} ${hours}:${minutes}`;
  }
  
  return `${month}/${day} ${hours}:${minutes}`;
}

function getFormatLabel(format) {
  const labels = {
    'text_url': '文本+URL',
    'text_only': '仅文本',
    'url_only': '仅URL',
    'custom': '自定义'
  };
  return labels[format] || '文本+URL';
}

function renderHistory() {
  const historyListEl = document.getElementById('historyList');
  const emptyState = document.getElementById('emptyState');
  const historyCount = document.getElementById('historyCount');
  const disabledHint = document.getElementById('disabledHint');
  const footer = document.getElementById('footer');
  
  if (!currentSettings.enableHistory) {
    if (disabledHint) disabledHint.style.display = 'block';
    if (emptyState) emptyState.style.display = 'none';
    if (historyListEl) historyListEl.innerHTML = '';
    if (footer) footer.style.display = 'none';
    return;
  } else {
    if (disabledHint) disabledHint.style.display = 'none';
    if (footer) footer.style.display = 'flex';
  }
  
  if (historyList.length === 0) {
    if (emptyState) emptyState.style.display = 'flex';
    if (historyListEl) historyListEl.innerHTML = '';
    if (historyCount) historyCount.textContent = '共 0 条记录';
    return;
  }
  
  if (emptyState) emptyState.style.display = 'none';
  
  historyListEl.innerHTML = '';
  
  historyList.forEach((item, index) => {
    const div = document.createElement('div');
    div.className = 'history-item';
    div.dataset.index = index;
    
    const displayContent = item.content.length > 100 
      ? item.content.substring(0, 100) + '...' 
      : item.content;
    
    div.innerHTML = `
      <div class="history-content" title="${escapeHtml(item.content)}">${escapeHtml(displayContent)}</div>
      <div class="history-meta">
        <div class="history-time">🕐 ${formatTime(item.timestamp)}</div>
        <span class="history-format">${getFormatLabel(item.format)}</span>
      </div>
      <div class="history-actions">
        <button class="action-btn copy" data-index="${index}">复制</button>
        <button class="action-btn delete" data-index="${index}">删除</button>
      </div>
    `;
    
    div.addEventListener('click', (e) => {
      if (e.target.classList.contains('action-btn')) return;
      copyItem(index);
    });
    
    historyListEl.appendChild(div);
  });
  
  if (historyCount) {
    historyCount.textContent = `共 ${historyList.length} 条记录`;
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

async function copyItem(index) {
  const item = historyList[index];
  if (!item) return;
  
  try {
    await navigator.clipboard.writeText(item.content);
    showToast('已复制', 'success');
    
    if (currentSettings.enableHistory) {
      item.timestamp = Date.now();
      historyList.splice(index, 1);
      historyList.unshift(item);
      await saveHistory();
      renderHistory();
    }
  } catch (e) {
    console.error('复制失败:', e);
    showToast('复制失败', 'error');
  }
}

async function deleteItem(index) {
  historyList.splice(index, 1);
  await saveHistory();
  renderHistory();
}

async function clearAllHistory() {
  if (historyList.length === 0) return;
  
  if (confirm('确定要清除所有历史记录吗？')) {
    historyList = [];
    await saveHistory();
    renderHistory();
    showToast('已清除所有历史', 'success');
  }
}

async function saveHistory() {
  try {
    await chrome.storage.local.set({ quickCopyHistory: historyList });
  } catch (e) {
    console.error('保存历史记录失败:', e);
  }
}

let toastTimeout = null;
function showToast(message, type = '') {
  const toast = document.getElementById('toast');
  if (!toast) return;

  if (toastTimeout) {
    clearTimeout(toastTimeout);
    toastTimeout = null;
  }

  toast.textContent = message;
  toast.className = 'toast show';
  if (type) {
    toast.classList.add(type);
  }

  toastTimeout = setTimeout(() => {
    toast.classList.remove('show');
    toastTimeout = null;
  }, 1500);
}

function initEventListeners() {
  const settingsBtn = document.getElementById('settingsBtn');
  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
    });
  }

  const clearAllBtn = document.getElementById('clearAllBtn');
  if (clearAllBtn) {
    clearAllBtn.addEventListener('click', clearAllHistory);
  }

  const openSettingsLink = document.getElementById('openSettingsLink');
  if (openSettingsLink) {
    openSettingsLink.addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
    });
  }

  document.addEventListener('click', (e) => {
    if (e.target.classList.contains('action-btn')) {
      const index = parseInt(e.target.dataset.index, 10);
      if (e.target.classList.contains('copy')) {
        copyItem(index);
      } else if (e.target.classList.contains('delete')) {
        deleteItem(index);
      }
    }
  });
}

async function init() {
  await loadSettings();
  await loadHistory();
  initEventListeners();
  renderHistory();
}

document.addEventListener('DOMContentLoaded', init);
