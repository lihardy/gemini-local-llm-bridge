// ==UserScript==
// @name         Gemini <-> Local LLM Bridge (EN/ZH)
// @name:zh-CN   Gemini <-> 本地大模型双向联动 (中英双语)
// @namespace    https://github.com/lihardy/gemini-local-llm-bridge
// @version      2.0.1
// @description  Auto-detect local LLMs (Ollama/LM Studio/vLLM/llama.cpp) and bridge them with Gemini Web (Selection, Full Reply & Auto-Loop).
// @description:zh-CN 自动探测本地大模型端口与模型列表，支持划词发送、全页抓取及与网页版 Gemini 自动互聊。
// @homepageURL  https://github.com/lihardy/gemini-local-llm-bridge
// @supportURL   https://github.com/lihardy/gemini-local-llm-bridge/issues
// @updateURL    https://raw.githubusercontent.com/lihardy/gemini-local-llm-bridge/main/gemini-local-llm-bridge.user.js
// @downloadURL  https://raw.githubusercontent.com/lihardy/gemini-local-llm-bridge/main/gemini-local-llm-bridge.user.js
// @match        https://gemini.google.com/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      127.0.0.1
// @connect      localhost
// ==/UserScript==


(function () {
    'use strict';

    // ====== 1. 多语言字典 ======
    const I18N = {
        zh: {
            title: '本地模型联动 v2.0',
            autoLoop: '互聊',
            turnsUnit: '轮',
            btnScan: '自动探测',
            scanning: '探测中...',
            placeholderUrl: '本地 /v1 接口地址',
            noSelection: '未划选文本（在页面划词可锁定）',
            lockedSelection: (len, preview) => `已锁定划选 (${len}字): ${preview}...`,
            btnSendSelection: '发划选给本地',
            btnSendFull: '发最新回复给本地',
            btnSendBack: '把本地结果回传给 Gemini',
            waiting: '等待触发...',
            foundEndpoint: (name, count) => `已自动连接 ${name}，加载了 ${count} 个模型。`,
            noEndpoint: '未探测到运行中的本地模型服务（已检查 11434/1234/8080/8000）。请启动服务并开启跨域后重试。',
            noLocalReply: '本地模型还没有输出内容，无法回传。',
            noInputBox: '未找到 Gemini 输入框。',
            noSelectionAlert: '请先在页面上用鼠标划选一段文字，状态条变黄后再点此按钮。',
            noReplyDetected: '未检测到 Gemini 模型回复内容。',
            requesting: (m) => `正在请求本地 ${m}...`,
            emptyReply: '本地模型返回为空：',
            parseError: '解析失败：',
            connectError: (base) => `连接 ${base} 失败，请检查本地服务是否启动并允许跨域 (CORS)。`,
            autoTurnStatus: (cur, max) => `[自动互聊 第 ${cur}/${max} 轮，已回传给 Gemini]\n\n`,
            autoTurnDone: (max) => `[已达 ${max} 轮上限，自动互聊已暂停]\n\n`,
            feedbackPrefix: (m) => `【来自本地 ${m} 的反馈】：\n`,
            systemPrompt: '你是一个本地代码与技术助手。请针对上游内容给出简洁、有针对性的技术反馈或补充（尽量控制在 100 字以内），便于继续讨论。'
        },
        en: {
            title: 'Local LLM Bridge v2.0',
            autoLoop: 'Loop',
            turnsUnit: 'turns',
            btnScan: 'Auto-Detect',
            scanning: 'Scanning...',
            placeholderUrl: 'Local /v1 API Endpoint',
            noSelection: 'No text selected (highlight text on page)',
            lockedSelection: (len, preview) => `Locked (${len} chars): ${preview}...`,
            btnSendSelection: 'Send Selection',
            btnSendFull: 'Send Latest Reply',
            btnSendBack: 'Send Local Reply to Gemini',
            waiting: 'Ready...',
            foundEndpoint: (name, count) => `Connected to ${name} (${count} models loaded).`,
            noEndpoint: 'No local LLM detected on ports 11434/1234/8080/8000. Start your server with CORS enabled.',
            noLocalReply: 'No local model reply yet.',
            noInputBox: 'Gemini input box not found.',
            noSelectionAlert: 'Highlight some text on the page first.',
            noReplyDetected: 'No Gemini model reply detected.',
            requesting: (m) => `Querying local ${m}...`,
            emptyReply: 'Empty response from local model: ',
            parseError: 'Parse error: ',
            connectError: (base) => `Failed to connect to ${base}. Check if server is running with CORS enabled.`,
            autoTurnStatus: (cur, max) => `[Auto-Loop Turn ${cur}/${max} sent to Gemini]\n\n`,
            autoTurnDone: (max) => `[Reached ${max}-turn limit. Auto-Loop paused]\n\n`,
            feedbackPrefix: (m) => `[Feedback from local ${m}]:\n`,
            systemPrompt: 'You are a local technical assistant. Provide concise, constructive feedback or additions (under 80 words) based on the upstream message to continue the discussion.'
        }
    };

    // 常见本地引擎端口列表
    const KNOWN_ENDPOINTS = [
        { name: 'Ollama', url: 'http://127.0.0.1:11434/v1' },
        { name: 'LM Studio', url: 'http://127.0.0.1:1234/v1' },
        { name: 'llama.cpp', url: 'http://127.0.0.1:8080/v1' },
        { name: 'vLLM', url: 'http://127.0.0.1:8000/v1' }
    ];

    // 状态变量
    let lang = localStorage.getItem('gllb_lang') || (navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en');
    let cachedSelection = '';
    let lastLocalReply = '';
    let autoTurnCount = 0;
    let isCollapsed = false;

    const t = (key, ...args) => {
        const val = I18N[lang][key];
        return typeof val === 'function' ? val(...args) : val;
    };

    // ====== 2. 构建纯 DOM 悬浮面板（兼容 Trusted Types） ======
    const panel = document.createElement('div');
    panel.id = 'gemini-local-llm-bridge';
    panel.style.cssText = `
        position: fixed; bottom: 20px; right: 20px; z-index: 99999;
        width: 360px; background: #1e1e1e; color: #e0e0e0;
        border: 1px solid #444; border-radius: 10px; padding: 12px;
        font-family: system-ui, -apple-system, sans-serif; font-size: 13px;
        box-shadow: 0 4px 16px rgba(0,0,0,0.5); display: flex; flex-direction: column; gap: 8px;
    `;

    // 顶部栏
    const header = document.createElement('div');
    header.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:6px;';

    const titleEl = document.createElement('strong');
    titleEl.style.cssText = 'font-size:13px; white-space:nowrap;';

    const headerRight = document.createElement('div');
    headerRight.style.cssText = 'display:flex; align-items:center; gap:6px;';

    const btnLang = document.createElement('button');
    btnLang.textContent = lang === 'zh' ? 'EN' : '中';
    btnLang.style.cssText = 'padding:2px 6px; background:#374151; color:#fff; border:none; border-radius:4px; cursor:pointer; font-size:11px;';

    const btnCollapse = document.createElement('button');
    btnCollapse.textContent = '−';
    btnCollapse.style.cssText = 'padding:2px 7px; background:#374151; color:#fff; border:none; border-radius:4px; cursor:pointer; font-size:12px; font-weight:bold;';

    headerRight.appendChild(btnLang);
    headerRight.appendChild(btnCollapse);
    header.appendChild(titleEl);
    header.appendChild(headerRight);

    // 主体容器（用于折叠）
    const bodyContainer = document.createElement('div');
    bodyContainer.style.cssText = 'display:flex; flex-direction:column; gap:8px;';

    // 自动互聊控制条
    const autoRow = document.createElement('div');
    autoRow.style.cssText = 'display:flex; align-items:center; justify-content:space-between; font-size:12px; color:#fbbf24; background:#262626; padding:5px 8px; border-radius:6px;';

    const autoLeft = document.createElement('label');
    autoLeft.style.cssText = 'display:flex; align-items:center; gap:5px; cursor:pointer;';
    const autoLoopToggle = document.createElement('input');
    autoLoopToggle.type = 'checkbox';
    const autoLabelText = document.createElement('span');
    autoLeft.appendChild(autoLoopToggle);
    autoLeft.appendChild(autoLabelText);

    const turnsWrap = document.createElement('div');
    turnsWrap.style.cssText = 'display:flex; align-items:center; gap:4px;';
    const maxTurnsInput = document.createElement('input');
    maxTurnsInput.type = 'number';
    maxTurnsInput.min = '1';
    maxTurnsInput.max = '50';
    maxTurnsInput.value = localStorage.getItem('gllb_turns') || '3';
    maxTurnsInput.style.cssText = 'width:42px; padding:2px 4px; background:#1e1e1e; color:#fbbf24; border:1px solid #555; border-radius:4px; font-size:12px; text-align:center;';
    const turnUnitEl = document.createElement('span');
    turnsWrap.appendChild(maxTurnsInput);
    turnsWrap.appendChild(turnUnitEl);

    autoRow.appendChild(autoLeft);
    autoRow.appendChild(turnsWrap);

    // 接口地址栏 + 自动探测按钮
    const apiRow = document.createElement('div');
    apiRow.style.cssText = 'display:flex; gap:6px;';

    const baseUrlInput = document.createElement('input');
    baseUrlInput.type = 'text';
    baseUrlInput.value = localStorage.getItem('gllb_url') || KNOWN_ENDPOINTS[0].url;
    baseUrlInput.style.cssText = 'flex:1; padding:4px 6px; background:#2b2b2b; color:#ccc; border:1px solid #555; border-radius:6px; font-size:11px;';

    const btnScan = document.createElement('button');
    btnScan.style.cssText = 'padding:4px 8px; background:#4b5563; color:#fff; border:none; border-radius:6px; cursor:pointer; font-size:11px; white-space:nowrap;';

    apiRow.appendChild(baseUrlInput);
    apiRow.appendChild(btnScan);

    // 模型下拉框
    const modelSelect = document.createElement('select');
    modelSelect.style.cssText = 'padding:5px; background:#2b2b2b; color:#fff; border:1px solid #555; border-radius:6px; font-size:12px;';

    // 划词高亮条
    const selectionBar = document.createElement('div');
    selectionBar.style.cssText = 'font-size:11px; padding:4px 8px; border-radius:4px; background:#2a2a2a; color:#aaa; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;';

    // 发送按钮组
    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex; gap:6px;';

    const btnSelection = document.createElement('button');
    btnSelection.style.cssText = 'flex:1; padding:6px; background:#16a34a; color:#fff; border:none; border-radius:6px; cursor:pointer; font-size:12px;';

    const btnFull = document.createElement('button');
    btnFull.style.cssText = 'flex:1; padding:6px; background:#2563eb; color:#fff; border:none; border-radius:6px; cursor:pointer; font-size:12px;';

    btnRow.appendChild(btnSelection);
    btnRow.appendChild(btnFull);

    // 回传按钮
    const btnSendBack = document.createElement('button');
    btnSendBack.style.cssText = 'padding:6px; background:#d97706; color:#fff; border:none; border-radius:6px; cursor:pointer; font-size:12px;';

    // 输出框
    const outputBox = document.createElement('div');
    outputBox.style.cssText = 'overflow-y:auto; max-height:220px; white-space:pre-wrap; background:#111; padding:8px; border-radius:6px; font-size:12px;';

    bodyContainer.appendChild(autoRow);
    bodyContainer.appendChild(apiRow);
    bodyContainer.appendChild(modelSelect);
    bodyContainer.appendChild(selectionBar);
    bodyContainer.appendChild(btnRow);
    bodyContainer.appendChild(btnSendBack);
    bodyContainer.appendChild(outputBox);

    panel.appendChild(header);
    panel.appendChild(bodyContainer);
    document.body.appendChild(panel);

    // 更新界面文字
    function applyLanguage() {
        titleEl.textContent = t('title');
        btnLang.textContent = lang === 'zh' ? 'EN' : '中';
        autoLabelText.textContent = t('autoLoop');
        turnUnitEl.textContent = t('turnsUnit');
        btnScan.textContent = t('btnScan');
        baseUrlInput.placeholder = t('placeholderUrl');
        btnSelection.textContent = t('btnSendSelection');
        btnFull.textContent = t('btnSendFull');
        btnSendBack.textContent = t('btnSendBack');
        if (!cachedSelection) {
            selectionBar.textContent = t('noSelection');
        } else {
            selectionBar.textContent = t('lockedSelection', cachedSelection.length, cachedSelection.slice(0, 22));
        }
        if (!lastLocalReply && !outputBox.textContent) {
            outputBox.textContent = t('waiting');
        }
    }
    applyLanguage();
    outputBox.textContent = t('waiting');

    btnLang.addEventListener('click', () => {
        lang = lang === 'zh' ? 'en' : 'zh';
        localStorage.setItem('gllb_lang', lang);
        applyLanguage();
    });

    btnCollapse.addEventListener('click', () => {
        isCollapsed = !isCollapsed;
        bodyContainer.style.display = isCollapsed ? 'none' : 'flex';
        btnCollapse.textContent = isCollapsed ? '+' : '−';
        panel.style.width = isCollapsed ? '210px' : '360px';
    });

    maxTurnsInput.addEventListener('change', () => {
        localStorage.setItem('gllb_turns', maxTurnsInput.value);
    });

    baseUrlInput.addEventListener('change', () => {
        localStorage.setItem('gllb_url', baseUrlInput.value.trim());
    });

    function setModelOptions(models) {
        while (modelSelect.firstChild) modelSelect.removeChild(modelSelect.firstChild);
        models.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m;
            opt.textContent = m;
            modelSelect.appendChild(opt);
        });
    }

    // ====== 3. 自动探测 localhost 端口与模型 ======
    function probeUrl(url) {
        return new Promise((resolve) => {
            const clean = url.replace(/\/+$/, '');
            GM_xmlhttpRequest({
                method: 'GET',
                url: `${clean}/models`,
                timeout: 1500,
                onload: (res) => {
                    if (res.status >= 200 && res.status < 300) {
                        try {
                            const data = JSON.parse(res.responseText);
                            const list = (data.data || []).map(item => item.id).filter(Boolean);
                            if (list.length > 0) return resolve({ url: clean, models: list });
                        } catch (_) {}
                    }
                    resolve(null);
                },
                onerror: () => resolve(null),
                ontimeout: () => resolve(null)
            });
        });
    }

    async function autoDetectLocalLLM() {
        btnScan.textContent = t('scanning');
        const candidates = [];
        const currentInput = baseUrlInput.value.trim();
        if (currentInput) candidates.push({ name: 'Custom/Saved', url: currentInput });
        KNOWN_ENDPOINTS.forEach(ep => {
            if (!candidates.some(c => c.url === ep.url)) candidates.push(ep);
        });

        for (const ep of candidates) {
            const result = await probeUrl(ep.url);
            if (result) {
                baseUrlInput.value = result.url;
                localStorage.setItem('gllb_url', result.url);
                setModelOptions(result.models);
                outputBox.textContent = t('foundEndpoint', ep.name, result.models.length);
                btnScan.textContent = t('btnScan');
                return;
            }
        }
        btnScan.textContent = t('btnScan');
        outputBox.textContent = t('noEndpoint');
    }

    btnScan.addEventListener('click', autoDetectLocalLLM);
    autoDetectLocalLLM();

    // ====== 4. 划词监听 ======
    document.addEventListener('mouseup', (e) => {
        if (panel.contains(e.target)) return;
        const text = window.getSelection()?.toString().trim();
        if (text && text.length > 0) {
            cachedSelection = text;
            selectionBar.textContent = t('lockedSelection', text.length, text.slice(0, 22));
            selectionBar.style.background = '#422006';
            selectionBar.style.color = '#fde047';
        }
    });

    // ====== 5. Gemini 页面检测与抓取 ======
    function isGeminiGenerating() {
        const stopBtn = Array.from(document.querySelectorAll('button[aria-label*="Stop" i], button[aria-label*="停止"]'))
            .find(b => !panel.contains(b) && b.offsetParent !== null);
        return Boolean(stopBtn);
    }

    function getLatestGeminiReply() {
        const feedbackSelector = [
            'button[aria-label*="Good" i]',
            'button[aria-label*="Like" i]',
            'button[aria-label*="Thumb" i]',
            'button[aria-label*="赞"]',
            'button[aria-label*="好评"]',
            'button[aria-label*="Copy" i]:not([aria-label*="code" i])',
            'button[aria-label*="复制"]:not([aria-label*="代码"])'
        ].join(', ');

        const actionBtns = Array.from(document.querySelectorAll(feedbackSelector))
            .filter(b => !panel.contains(b) && b.offsetParent !== null);

        if (actionBtns.length === 0) return null;

        const lastBtn = actionBtns[actionBtns.length - 1];
        let curr = lastBtn.parentElement;
        while (curr && curr !== document.body) {
            const hasContent = curr.querySelector('p[dir="ltr"], ol[dir="ltr"], ul[dir="ltr"], div[dir="ltr"]');
            if (hasContent) {
                const text = curr.innerText.trim();
                if (text.length > 5 && !text.startsWith('【来自本地') && !text.startsWith('[Feedback from local')) {
                    return text;
                }
            }
            curr = curr.parentElement;
        }
        return null;
    }

    // ====== 6. 回传给 Gemini ======
    function sendReplyToGemini(text) {
        if (!text) {
            outputBox.textContent = t('noLocalReply');
            return;
        }
        const inputEl = Array.from(document.querySelectorAll('div[contenteditable="true"][role="textbox"], div[contenteditable="true"]'))
            .find(el => !panel.contains(el) && el.offsetParent !== null);

        if (!inputEl) {
            outputBox.textContent = t('noInputBox');
            return;
        }

        const payload = t('feedbackPrefix', modelSelect.value) + text;
        inputEl.focus();
        document.execCommand('selectAll', false, null);
        document.execCommand('insertText', false, payload);
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));

        setTimeout(() => {
            const sendBtn = Array.from(document.querySelectorAll('button[aria-label*="Send" i], button[aria-label*="发送"], button.send-button'))
                .find(b => !panel.contains(b) && !b.disabled && b.offsetParent !== null);
            if (sendBtn) {
                sendBtn.click();
            } else {
                inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
            }
        }, 500);
    }

    // ====== 7. 请求本地大模型 ======
    function sendToLocalLLM(text, isAuto = false) {
        if (!text) {
            outputBox.textContent = t('noReplyDetected');
            return;
        }
        const base = baseUrlInput.value.trim().replace(/\/+$/, '');
        const selectedModel = modelSelect.value;
        const maxTurns = Math.max(1, parseInt(maxTurnsInput.value, 10) || 3);
        outputBox.textContent = t('requesting', selectedModel);

        GM_xmlhttpRequest({
            method: 'POST',
            url: `${base}/chat/completions`,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer local-no-key'
            },
            data: JSON.stringify({
                model: selectedModel,
                stream: false,
                messages: [
                    { role: 'system', content: t('systemPrompt') },
                    { role: 'user', content: text }
                ]
            }),
            onload: function (res) {
                try {
                    const data = JSON.parse(res.responseText);
                    const reply = data.choices?.[0]?.message?.content || '';
                    if (!reply) {
                        outputBox.textContent = t('emptyReply') + res.responseText;
                        return;
                    }
                    lastLocalReply = reply;
                    outputBox.textContent = reply;

                    if (isAuto && autoLoopToggle.checked && autoTurnCount < maxTurns) {
                        autoTurnCount++;
                        outputBox.textContent = t('autoTurnStatus', autoTurnCount, maxTurns) + reply;
                        sendReplyToGemini(reply);
                    } else if (isAuto && autoTurnCount >= maxTurns) {
                        autoLoopToggle.checked = false;
                        autoTurnCount = 0;
                        outputBox.textContent = t('autoTurnDone', maxTurns) + reply;
                    }
                } catch (e) {
                    outputBox.textContent = t('parseError') + res.responseText;
                }
            },
            onerror: function () {
                outputBox.textContent = t('connectError', base);
            }
        });
    }

    btnSelection.addEventListener('click', () => {
        if (!cachedSelection) {
            outputBox.textContent = t('noSelectionAlert');
            return;
        }
        sendToLocalLLM(cachedSelection, false);
    });

    btnFull.addEventListener('click', () => {
        sendToLocalLLM(getLatestGeminiReply(), false);
    });

    btnSendBack.addEventListener('click', () => {
        sendReplyToGemini(lastLocalReply);
    });

    autoLoopToggle.addEventListener('change', () => {
        if (autoLoopToggle.checked) {
            autoTurnCount = 0;
            lastSentText = getLatestGeminiReply() || '';
        }
    });

    // ====== 8. 自动监听 ======
    let lastSentText = '';
    let debounceTimer = null;
    const observer = new MutationObserver(() => {
        if (!autoLoopToggle.checked) return;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            if (isGeminiGenerating()) return;
            const currentText = getLatestGeminiReply();
            if (currentText && currentText !== lastSentText) {
                lastSentText = currentText;
                sendToLocalLLM(currentText, true);
            }
        }, 2500);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
})();
