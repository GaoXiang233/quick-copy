const DEBUG_MODE = false;

function debugLog(...args) {
  if (DEBUG_MODE) console.log('[快捷复制]', ...args);
}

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
let dynamicObserver = null;
let notificationTimeout = null;
let currentNotification = null;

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

function extractCleanText(element) {
  if (!element) return '';
  
  if (element.innerText !== undefined) {
    return smartCleanText(element.innerText);
  }
  
  return smartCleanText(element.textContent);
}

function getPositionStyles(position) {
  const styles = {
    top_right: 'top: 20px; right: 20px;',
    top_left: 'top: 20px; left: 20px;',
    bottom_right: 'bottom: 20px; right: 20px;',
    bottom_left: 'bottom: 20px; left: 20px;',
    center: 'top: 50%; left: 50%; transform: translate(-50%, -50%);'
  };
  return styles[position] || styles.top_right;
}

function showStatus(color, text, type = 'success') {
  removeNotification();
  
  const mark = document.createElement('div');
  
  const positionStyle = getPositionStyles(currentSettings.notificationPosition);
  
  let displayText = text;
  if (!currentSettings.showDetailedNotification) {
    if (text.includes('DOM复制') || text.includes('原生文本')) {
      displayText = '复制成功';
    }
  }
  
  const colorClasses = {
    '#2196F3': 'success',
    '#4CAF50': 'success',
    '#FFC107': 'warning',
    '#F44336': 'error'
  };
  const colorClass = colorClasses[color] || 'success';
  
  mark.className = `quick-copy-notification ${colorClass}`;
  mark.style = `position:fixed;${positionStyle}
               color:white;padding:10px 16px;z-index:999999;
               font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
               border-radius:6px;font-size:13px;font-weight:500;
               box-shadow:0 4px 12px rgba(0,0,0,0.15);
               backdrop-filter:blur(10px);
               background:rgba(76,175,80,0.95);
               animation:quickCopyFadeIn 0.2s ease-out;`;
  
  if (colorClass === 'warning') {
    mark.style.background = 'rgba(255,152,0,0.95)';
  } else if (colorClass === 'error') {
    mark.style.background = 'rgba(244,67,54,0.95)';
  }
  
  mark.textContent = displayText;
  
  const style = document.createElement('style');
  style.textContent = `
    @keyframes quickCopyFadeIn {
      from { opacity: 0; transform: translateY(-10px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes quickCopyFadeOut {
      from { opacity: 1; transform: translateY(0); }
      to { opacity: 0; transform: translateY(-10px); }
    }
  `;
  document.head.appendChild(style);
  
  document.body.appendChild(mark);
  currentNotification = mark;
  
  const duration = Math.max(500, Math.min(5000, currentSettings.notificationDuration || 1500));
  notificationTimeout = setTimeout(() => {
    removeNotification();
  }, duration);
}

function removeNotification() {
  if (notificationTimeout) {
    clearTimeout(notificationTimeout);
    notificationTimeout = null;
  }
  if (currentNotification) {
    currentNotification.style.animation = 'quickCopyFadeOut 0.2s ease-out forwards';
    setTimeout(() => {
      if (currentNotification && currentNotification.parentNode) {
        currentNotification.parentNode.removeChild(currentNotification);
      }
      currentNotification = null;
    }, 200);
  }
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    debugLog('现代API复制失败，尝试回退方案');
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  
  try {
    return document.execCommand('copy');
  } catch (e) {
    console.error('所有复制方法均失败:', e);
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

function formatCopyText(text, url) {
  const format = currentSettings.copyFormat || 'text_url';
  const customTemplate = currentSettings.customFormat || '{text}\n{url}';
  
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

async function saveToHistory(content, text, url) {
  if (!currentSettings.enableHistory) return;
  
  try {
    await chrome.runtime.sendMessage({
      action: "SAVE_HISTORY",
      content: content,
      format: currentSettings.copyFormat,
      text: text,
      url: url
    });
  } catch (e) {
    debugLog('保存历史记录失败:', e);
  }
}

function findLinkByUrl(url) {
  const normalizedUrl = url.replace(/\/+$/, '');
  
  let links = document.querySelectorAll('a[href]');
  
  for (const link of links) {
    try {
      const linkUrl = link.href.replace(/\/+$/, '');
      if (linkUrl === normalizedUrl) {
        const text = extractCleanText(link);
        if (text) {
          return { element: link, text: text };
        }
      }
    } catch (e) {
      continue;
    }
  }
  
  const allElements = document.querySelectorAll('*');
  for (const el of allElements) {
    try {
      const computedStyle = window.getComputedStyle(el);
      if (computedStyle.cursor === 'pointer') {
        const onClick = el.getAttribute('onclick');
        if (onClick && onClick.includes(normalizedUrl)) {
          const text = extractCleanText(el);
          if (text) {
            return { element: el, text: text };
          }
        }
      }
    } catch (e) {
      continue;
    }
  }
  
  return null;
}

function findLinkByClickPath(targetElement, url) {
  let element = targetElement;
  const normalizedUrl = url.replace(/\/+$/, '');
  
  for (let i = 0; i < 10 && element; i++) {
    try {
      if (element.tagName === 'A' && element.href) {
        const linkUrl = element.href.replace(/\/+$/, '');
        if (linkUrl === normalizedUrl) {
          const text = extractCleanText(element);
          if (text) {
            return { element: element, text: text };
          }
        }
      }
    } catch (e) {
      debugLog('检查元素失败:', e);
    }
    element = element.parentElement;
  }
  
  return null;
}

function initDynamicLinkDetection() {
  if (!currentSettings.enableDynamicLinkDetection) {
    return;
  }
  
  if (dynamicObserver) {
    dynamicObserver.disconnect();
  }
  
  try {
    dynamicObserver = new MutationObserver((mutations) => {
      debugLog('检测到DOM变化，刷新链接索引');
    });
    
    dynamicObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href', 'onclick']
    });
    
    debugLog('动态链接检测已启用');
  } catch (e) {
    debugLog('动态链接检测初始化失败:', e);
  }
}

function cleanupDynamicLinkDetection() {
  if (dynamicObserver) {
    dynamicObserver.disconnect();
    dynamicObserver = null;
    debugLog('动态链接检测已停止');
  }
}

chrome.runtime.onMessage.addListener(async (request, sender, sendResponse) => {
  if (request.action !== "QUICK_COPY") return;

  const { url, fallbackText, settings } = request;
  
  currentSettings = { ...DEFAULT_SETTINGS, ...settings };
  
  initDynamicLinkDetection();

  let finalText = '';
  let sourceType = 'url';
  
  try {
    const linkInfo = findLinkByUrl(url);
    if (linkInfo && linkInfo.text && !/^https?:\/\//i.test(linkInfo.text)) {
      finalText = linkInfo.text;
      sourceType = 'dom';
    }
  } catch (e) {
    debugLog('DOM搜索异常:', e);
  }

  if (!finalText && fallbackText) {
    const cleanedFallback = smartCleanText(fallbackText);
    if (cleanedFallback && !/^https?:\/\/|^\W*www\./i.test(cleanedFallback)) {
      finalText = cleanedFallback;
      sourceType = 'fallback';
    }
  }

  const contentToCopy = formatCopyText(finalText, url);
  
  const success = await copyToClipboard(contentToCopy);
  
  if (success) {
    if (sourceType === 'dom') {
      showStatus('#2196F3', 'DOM复制成功');
    } else if (sourceType === 'fallback') {
      showStatus('#FFC107', '使用原生文本');
    } else {
      showStatus('#4CAF50', '复制成功');
    }
    debugLog('复制内容:', contentToCopy);
    
    await saveToHistory(contentToCopy, finalText, url);
  } else {
    showStatus('#F44336', '复制失败');
    debugLog('复制失败');
  }
});

document.addEventListener('click', (e) => {
  if (e.button !== 2) return;
  window._quickCopyLastClicked = e.target;
}, true);

document.addEventListener('contextmenu', (e) => {
  window._quickCopyLastClicked = e.target;
}, true);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cleanupDynamicLinkDetection();
  } else {
    initDynamicLinkDetection();
  }
});

initDynamicLinkDetection();
