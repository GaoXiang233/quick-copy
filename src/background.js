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

let currentSettings = { ...DEFAULT_SETTINGS };

function normalizeWhitespace(text) {
  if (!text) return '';
  
  let result = text;
  
  result = result.replace(/\u00A0/g, ' ');
  
  result = result.replace(/[\t\r]/g, '');
  
  result = result.replace(/\n\s*\n\s*\n/g, '\n\n');
  
  const lines = result.split('\n');
  const cleanedLines = lines.map(line => {
    let trimmed = line.trim();
    trimmed = trimmed.replace(/\s{2,}/g, ' ');
    return trimmed;
  }).filter(line => line.length > 0);
  
  return cleanedLines.join('\n');
}

function smartCleanText(text) {
  if (!text) return '';
  
  let result = text;
  
  result = result.replace(/[\u200B-\u200D\uFEFF]/g, '');
  
  result = result.replace(/\n\s*\n\s*\n/g, '\n\n');
  
  result = normalizeWhitespace(result);
  
  return result;
}

chrome.runtime.onInstalled.addListener(async () => {
  await loadSettings();
  
  chrome.contextMenus.create({
    id: "quick-copy-link",
    title: "快捷复制链接及文字 ★",
    contexts: ["link"],
    documentUrlPatterns: ["<all_urls>"]
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.quickCopySettings) {
    currentSettings = { ...DEFAULT_SETTINGS, ...changes.quickCopySettings.newValue };
  }
});

async function loadSettings() {
  try {
    const result = await chrome.storage.local.get('quickCopySettings');
    if (result.quickCopySettings) {
      currentSettings = { ...DEFAULT_SETTINGS, ...result.quickCopySettings };
    }
  } catch (e) {
    console.error('加载设置失败:', e);
    currentSettings = { ...DEFAULT_SETTINGS };
  }
}

async function saveToHistory(content, format, text, url) {
  if (!currentSettings.enableHistory) return;
  
  try {
    const result = await chrome.storage.local.get('quickCopyHistory');
    let history = result.quickCopyHistory || [];
    
    const historyItem = {
      content: content,
      format: format,
      text: text,
      url: url,
      timestamp: Date.now()
    };
    
    history.unshift(historyItem);
    
    const limit = Math.max(0, Math.min(100, currentSettings.historyLimit || 20));
    if (history.length > limit) {
      history = history.slice(0, limit);
    }
    
    await chrome.storage.local.set({ quickCopyHistory: history });
  } catch (e) {
    console.error('保存历史记录失败:', e);
  }
}

function formatCopyText(text, url, settings) {
  const format = settings.copyFormat || 'text_url';
  const customTemplate = settings.customFormat || '{text}\n{url}';
  
  const cleanedText = smartCleanText(text);
  const validText = (cleanedText && !/^https?:\/\/|^\W*www\./i.test(cleanedText)) ? cleanedText : '';
  
  let result = '';
  
  switch (format) {
    case 'text_only':
      result = validText || url;
      break;
    case 'url_only':
      result = url;
      break;
    case 'custom':
      result = customTemplate
        .replace(/\\n/g, '\n')
        .replace(/\{text\}/g, validText || '')
        .replace(/\{url\}/g, url);
      break;
    case 'text_url':
    default:
      if (validText) {
        result = `${validText}\n${url}`;
      } else {
        result = url;
      }
      break;
  }
  
  return result;
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  
  try {
    await loadSettings();
    
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['src/content.js']
    });
    
    await chrome.tabs.sendMessage(tab.id, {
      action: "QUICK_COPY",
      url: info.linkUrl,
      fallbackText: info.linkText || '',
      settings: currentSettings
    });
  } catch (err) {
    console.error('复制失败:', err);
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "SAVE_HISTORY") {
    saveToHistory(
      request.content,
      request.format,
      request.text,
      request.url
    );
    sendResponse({ success: true });
    return true;
  }
  
  if (request.action === "FORMAT_TEXT") {
    const result = formatCopyText(
      request.text,
      request.url,
      request.settings || currentSettings
    );
    sendResponse({ result: result });
    return true;
  }
  
  if (request.action === "GET_SETTINGS") {
    loadSettings().then(() => {
      sendResponse({ settings: currentSettings });
    });
    return true;
  }
});
