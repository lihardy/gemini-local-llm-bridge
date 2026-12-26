# Gemini <-> Local LLM Bridge

[English](#english) | [中文说明](#中文说明)

---

## English

A Tampermonkey userscript that bridges **Gemini Web** (`gemini.google.com`) with **local OpenAI-compatible LLMs** (Ollama, LM Studio, llama.cpp, vLLM, etc.) — zero API cost, auto-detects localhost ports and models.

### Features
- **Auto-Detect Local LLMs**: Automatically scans common ports (`11434`, `1234`, `8080`, `8000`) and fetches installed models.
- **Highlight-to-Send**: Select any text on the page to lock and send only that snippet to your local model.
- **Full Reply Capture**: Grab the latest Gemini response with one click.
- **Two-Way Auto-Loop**: Automatically feed Gemini's reply to your local model and send the local feedback back to Gemini with a customizable turn limit (1–50 turns).
- **Bilingual UI**: Switch between English and Chinese anytime; collapsible floating panel.

### Prerequisites
1. Install **[Tampermonkey](https://www.tampermonkey.net/)** in Chrome/Edge.
2. Open `chrome://extensions/` → **Tampermonkey** → **Details** → enable **Allow User Scripts**.
3. Enable **CORS** on your local LLM server:
   - **Ollama (Windows PowerShell)**:
     ```powershell
     [System.Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "*", "User")
     ```
     Then completely quit Ollama from the system tray and relaunch it.
   - **LM Studio**: Enable **Local Server** and turn on **CORS** in server settings.

### Installation
👉 **[Click here to install via Tampermonkey](https://raw.githubusercontent.com/lihardy/gemini-local-llm-bridge/main/gemini-local-llm-bridge.user.js)**

*(First time connecting to `127.0.0.1`, click **Always allow** on the Tampermonkey cross-origin prompt.)*

---

## 中文说明

一个用于将 **网页版 Gemini**（`gemini.google.com`）与 **本地大模型**（Ollama、LM Studio、llama.cpp、vLLM 等）双向联动的油猴脚本。零 API 费用，自动探测本地端口和已安装模型。

### 核心功能
- **自动探测本地引擎与模型**：启动时自动扫描常见本地端口（`11434`、`1234`、`8080`、`8000`），并自动拉取模型列表。
- **划词精准发送**：在页面上鼠标划选任意文字即可锁定，仅将选中内容发送给本地模型。
- **全页最新回复抓取**：一键抓取 Gemini 最新一条完整回复交给本地处理。
- **双向自动互聊**：支持将本地模型的反馈自动填入 Gemini 输入框并发送，可自由设定互聊轮数（1~50 轮）。
- **中英双语 + 可折叠面板**：支持一键切换界面语言，不用时可收起面板。

### 使用前准备
1. 浏览器安装 **[Tampermonkey（篡改猴）](https://www.tampermonkey.net/)** 扩展。
2. 打开 `chrome://extensions/` → 找到 **Tampermonkey** → 点击 **详情（Details）** → 开启 **允许用户脚本（Allow User Scripts）**。
3. 开启本地模型的跨域权限（CORS）：
   - **Ollama（Windows PowerShell）**：
     ```powershell
     [System.Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "*", "User")
     ```
     执行后右键任务栏右下角 Ollama 图标点 **Quit Ollama** 彻底退出，再重新启动。
   - **LM Studio**：在 Local Server 设置中勾选 **Enable CORS**。

### 一键安装
👉 **[点击此处通过 Tampermonkey 一键安装](https://raw.githubusercontent.com/lihardy/gemini-local-llm-bridge/main/gemini-local-llm-bridge.user.js)**

*（首次请求 `127.0.0.1` 时，油猴会弹出跨域确认提示，点击 **总是允许** 即可。）*
