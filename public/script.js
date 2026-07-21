document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('chatForm');
  const input = document.getElementById('promptInput');
  const messageArea = document.getElementById('messageArea');
  const sendButton = form.querySelector('button[type="submit"]');
  const regenerateButton = document.getElementById('regenerateButton');
  const clearChatButton = document.getElementById('clearChatButton');

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((error) => {
        console.warn('Service worker registration failed:', error);
      });
    });
  }

  let isSubmitting = false;
  let pendingController = null;
  let pendingTimeout = null;
  let lastPrompt = '';
  let lastAssistantMessage = null;

  const formatTimestamp = () => {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const renderInlineMarkdown = (value) => {
    const escaped = escapeHtml(value);

    return escaped
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  };

  const renderMarkdownToHtml = (text) => {
    const normalized = String(text).replace(/\r\n/g, '\n').trim();

    if (!normalized) {
      return '<p></p>';
    }

    const blocks = normalized
      .split(/\n{2,}/)
      .filter(Boolean)
      .map((block) => block.trim());

    return blocks.map((block) => {
      const trimmedBlock = block.trim();

      const fencedCode = trimmedBlock.match(/^```(\w+)?\s*\n([\s\S]+?)\n```$/);
      if (fencedCode) {
        const lang = fencedCode[1] || '';
        return `<pre><code data-lang="${escapeHtml(lang)}">${escapeHtml(fencedCode[2].trim())}</code></pre>`;
      }

      const lines = trimmedBlock.split('\n').map((line) => line.trim());
      const isList = lines.every((line) => /^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line));

      if (isList) {
        const ordered = lines.every((line) => /^\d+\.\s+/.test(line));
        const items = lines.map((line) => {
          const content = line.replace(/^[-*]\s+/, '').replace(/^\d+\.\s+/, '');
          return `<li>${renderInlineMarkdown(content)}</li>`;
        }).join('');

        return `<${ordered ? 'ol' : 'ul'}>${items}</${ordered ? 'ol' : 'ul'}>`;
      }

      const content = lines.map((line) => renderInlineMarkdown(line)).join('<br>');
      return `<p>${content}</p>`;
    }).join('');
  };

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      if (!messageArea) {
        return;
      }

      messageArea.scrollTo({
        top: messageArea.scrollHeight,
        behavior: 'smooth'
      });
    });
  };

  const createMessage = (text, role) => {
    const wrapper = document.createElement('article');
    wrapper.className = `message ${role}`;

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = role === 'assistant' ? 'N' : 'You';

    const bubble = document.createElement('div');
    bubble.className = 'bubble';

    if (role === 'assistant') {
      bubble.innerHTML = renderMarkdownToHtml(text);
    } else {
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      bubble.appendChild(paragraph);
    }

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);

    const meta = document.createElement('div');
    meta.className = 'message-meta';

    const timestamp = document.createElement('time');
    timestamp.className = 'message-time';
    timestamp.dateTime = new Date().toISOString();
    timestamp.textContent = formatTimestamp();
    meta.appendChild(timestamp);

    if (role === 'assistant') {
      const copyButton = document.createElement('button');
      copyButton.className = 'copy-button';
      copyButton.type = 'button';
      copyButton.textContent = 'Copy';
      copyButton.setAttribute('aria-label', 'Copy assistant response to clipboard');
            copyButton.textContent = 'Copy';
          }, 1500);
        } catch {
          copyButton.textContent = 'Retry';
        }
      });

      meta.appendChild(copyButton);
    }

    wrapper.appendChild(meta);
    messageArea.appendChild(wrapper);
    scrollToBottom();
    return wrapper;
  };

  const createLoadingMessage = () => {
    const wrapper = document.createElement('article');
    wrapper.className = 'message assistant loading';

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = 'N';

    const bubble = document.createElement('div');
    bubble.className = 'bubble typing-bubble';

    const indicator = document.createElement('div');
    indicator.className = 'typing-indicator';
    indicator.setAttribute('aria-label', 'Assistant is typing');
    indicator.innerHTML = '<span></span><span></span><span></span>';
    bubble.appendChild(indicator);

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    messageArea.appendChild(wrapper);
    scrollToBottom();
    return wrapper;
  };

  const setSubmittingState = (busy) => {
    isSubmitting = busy;
    sendButton.disabled = busy;
    input.disabled = busy;
    input.setAttribute('aria-busy', busy ? 'true' : 'false');
  };

  const resetComposer = () => {
    input.value = '';
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
    input.focus();
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    const prompt = input.value.trim();

    if (!prompt) {
      return;
    }

    if (prompt.length > 4000) {
      createMessage('Please keep your message under 4,000 characters.', 'assistant');
      return;
    }

    lastPrompt = prompt;
    setSubmittingState(true);
    createMessage(prompt, 'user');
    resetComposer();

    const loadingMessage = createLoadingMessage();
    const controller = new AbortController();
    pendingController = controller;
    pendingTimeout = window.setTimeout(() => controller.abort(), 20000);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
        signal: controller.signal
      });

      const data = await response.json();
      loadingMessage.remove();

      if (!response.ok) {
        throw new Error(data.error || 'Unable to get a response.');
      }

      lastAssistantMessage = createMessage(data.reply || 'No response was generated.', 'assistant');
    } catch (error) {
      loadingMessage.remove();

      if (error.name === 'AbortError') {
        createMessage('The request timed out. Please try again.', 'assistant');
      } else {
        createMessage(error.message || 'Something went wrong.', 'assistant');
      }
    } finally {
      if (pendingTimeout) {
        clearTimeout(pendingTimeout);
      }

      pendingController = null;
      pendingTimeout = null;
      setSubmittingState(false);
    }
  });

  const clearChat = () => {
    messageArea.innerHTML = '';
    lastPrompt = '';
    lastAssistantMessage = null;
    createMessage('Welcome to Nexus AI.\n\nDescribe your goal and I’ll turn it into a clear, polished response.', 'assistant');
  };

  const regenerateResponse = async () => {
    if (isSubmitting || !lastPrompt) {
      return;
    }

    if (lastAssistantMessage) {
      lastAssistantMessage.remove();
    }

    setSubmittingState(true);
    const loadingMessage = createLoadingMessage();
    const controller = new AbortController();
    pendingController = controller;
    pendingTimeout = window.setTimeout(() => controller.abort(), 20000);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: lastPrompt }),
        signal: controller.signal
      });

      const data = await response.json();
      loadingMessage.remove();

      if (!response.ok) {
        throw new Error(data.error || 'Unable to get a response.');
      }

      lastAssistantMessage = createMessage(data.reply || 'No response was generated.', 'assistant');
    } catch (error) {
      loadingMessage.remove();

      if (error.name === 'AbortError') {
        createMessage('The request timed out. Please try again.', 'assistant');
      } else {
        createMessage(error.message || 'Something went wrong.', 'assistant');
      }
    } finally {
      if (pendingTimeout) {
        clearTimeout(pendingTimeout);
      }

      pendingController = null;
      pendingTimeout = null;
      setSubmittingState(false);
    }
  };

  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();

      if (typeof form.requestSubmit === 'function') {
        form.requestSubmit();
      } else {
        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }
    }
  });

  regenerateButton.addEventListener('click', regenerateResponse);
  clearChatButton.addEventListener('click', clearChat);
});
