const DEFAULT_SETTINGS = {
  copyFormat: 'text_url',
  customFormat: '{text}\n{url}',
  historyLimit: 20,
  enableHistory: true,
  notificationPosition: 'top_right',
  notificationDuration: 1500,
  showDetailedNotification: false,
  enableDynamicLinkDetection: true
};

const PREVIEW_SAMPLE = {
  text: '示例链接文本',
  url: 'https://example.com/page/article'
};

let currentSettings = { ...DEFAULT_SETTINGS };

async function loadSettings() {
  try {
    const result = await chrome.storage.local.get('quickCopySettings');
    if (result.quickCopySettings) {
      currentSettings = { ...DEFAULT_SETTINGS, ...result.quickCopySettings };
    }
    applySettingsToUI();
  } catch (e) {
    console.error('加载设置失败:', e);
    applySettingsToUI();
  }
}

function applySettingsToUI() {
  const radioButtons = document.querySelectorAll('input[name="copyFormat"]');
  radioButtons.forEach(radio => {
    if (radio.value === currentSettings.copyFormat) {
      radio.checked = true;
      const option = radio.closest('.format-option');
      document.querySelectorAll('.format-option').forEach(o => o.classList.remove('active'));
      if (option) option.classList.add('active');
    }
  });

  toggleCustomFormatContainer(currentSettings.copyFormat === 'custom');

  const customFormatInput = document.getElementById('customFormat');
  if (customFormatInput) {
    customFormatInput.value = currentSettings.customFormat || '';
  }

  updateFormatPreview();

  const historyLimit = document.getElementById('historyLimit');
  if (historyLimit) {
    historyLimit.value = currentSettings.historyLimit;
  }

  const enableHistory = document.getElementById('enableHistory');
  if (enableHistory) {
    enableHistory.checked = currentSettings.enableHistory;
  }

  const notificationPosition = document.getElementById('notificationPosition');
  if (notificationPosition) {
    notificationPosition.value = currentSettings.notificationPosition;
  }

  const notificationDuration = document.getElementById('notificationDuration');
  if (notificationDuration) {
    notificationDuration.value = currentSettings.notificationDuration;
  }

  const showDetailedNotification = document.getElementById('showDetailedNotification');
  if (showDetailedNotification) {
    showDetailedNotification.checked = currentSettings.showDetailedNotification;
  }

  const enableDynamicLinkDetection = document.getElementById('enableDynamicLinkDetection');
  if (enableDynamicLinkDetection) {
    enableDynamicLinkDetection.checked = currentSettings.enableDynamicLinkDetection;
  }
}

function toggleCustomFormatContainer(show) {
  const container = document.getElementById('customFormatContainer');
  if (container) {
    if (show) {
      container.classList.add('visible');
    } else {
      container.classList.remove('visible');
    }
  }
}

function formatCustomText(template, text, url) {
  if (!template) return `${text}\n${url}`;
  
  let result = template
    .replace(/\\n/g, '\n')
    .replace(/\{text\}/g, text)
    .replace(/\{url\}/g, url);
  
  return result;
}

function updateFormatPreview() {
  const previewContent = document.getElementById('previewContent');
  if (!previewContent) return;

  let previewText = '';
  const { text, url } = PREVIEW_SAMPLE;

  switch (currentSettings.copyFormat) {
    case 'text_url':
      previewText = `${text}\n${url}`;
      break;
    case 'text_only':
      previewText = text;
      break;
    case 'url_only':
      previewText = url;
      break;
    case 'custom':
      previewText = formatCustomText(
        document.getElementById('customFormat')?.value || currentSettings.customFormat,
        text,
        url
      );
      break;
    default:
      previewText = `${text}\n${url}`;
  }

  previewContent.textContent = previewText;
}

async function saveSettings() {
  const settings = {
    copyFormat: document.querySelector('input[name="copyFormat"]:checked')?.value || 'text_url',
    customFormat: document.getElementById('customFormat')?.value || '{text}\n{url}',
    historyLimit: parseInt(document.getElementById('historyLimit')?.value || '20', 10),
    enableHistory: document.getElementById('enableHistory')?.checked !== false,
    notificationPosition: document.getElementById('notificationPosition')?.value || 'top_right',
    notificationDuration: parseInt(document.getElementById('notificationDuration')?.value || '1500', 10),
    showDetailedNotification: document.getElementById('showDetailedNotification')?.checked === true,
    enableDynamicLinkDetection: document.getElementById('enableDynamicLinkDetection')?.checked !== false
  };

  try {
    await chrome.storage.local.set({ quickCopySettings: settings });
    currentSettings = { ...settings };
    showToast('设置已保存', 'success');
  } catch (e) {
    console.error('保存设置失败:', e);
    showToast('保存失败，请重试', 'error');
  }
}

async function resetToDefaults() {
  try {
    await chrome.storage.local.set({ quickCopySettings: DEFAULT_SETTINGS });
    currentSettings = { ...DEFAULT_SETTINGS };
    applySettingsToUI();
    showToast('已恢复默认设置', 'success');
  } catch (e) {
    console.error('恢复默认设置失败:', e);
    showToast('恢复失败，请重试', 'error');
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
  }, 2000);
}

function initEventListeners() {
  const formatOptions = document.querySelectorAll('.format-option');
  formatOptions.forEach(option => {
    option.addEventListener('click', (e) => {
      const radio = option.querySelector('input[type="radio"]');
      if (radio) {
        radio.checked = true;
        currentSettings.copyFormat = radio.value;
        
        formatOptions.forEach(o => o.classList.remove('active'));
        option.classList.add('active');
        
        toggleCustomFormatContainer(radio.value === 'custom');
        updateFormatPreview();
      }
    });
  });

  const customFormatInput = document.getElementById('customFormat');
  if (customFormatInput) {
    customFormatInput.addEventListener('input', () => {
      currentSettings.customFormat = customFormatInput.value;
      updateFormatPreview();
    });
  }

  const saveBtn = document.getElementById('saveBtn');
  if (saveBtn) {
    saveBtn.addEventListener('click', saveSettings);
  }

  const resetBtn = document.getElementById('resetBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      if (confirm('确定要恢复所有默认设置吗？')) {
        resetToDefaults();
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      saveSettings();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  initEventListeners();
});
