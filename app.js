// ==========================================================================
// OneBuild Prototype Application Logic
// ==========================================================================

// Real backend connection configurations
const BACKEND_URL = "http://localhost:3000";
const FRONTEND_URL = "http://localhost:4000";

// State Variables
let currentActiveTemplate = "saas";
let selectedFileName = "src/App.jsx";
let isBuilding = false;
let currentProjectSlug = null;
let currentEventSource = null;

// DOM Elements Selection
const appContainer = document.getElementById("app-container");
const promptInput = document.getElementById("prompt-input");
const submitPromptBtn = document.getElementById("submit-prompt-btn");
const suggestionCards = document.querySelectorAll(".suggestion-card");

const openNewTabBtn = document.getElementById("open-new-tab-btn");
const chatHistory = document.getElementById("chat-history");
const statusIndicator = document.getElementById("status-indicator");
const statusText = document.getElementById("status-text");
const projectTitleDisplay = document.getElementById("current-project-title");
const backToLandingBtn = document.getElementById("back-to-landing-btn");

const tabButtons = document.querySelectorAll(".tab-button");
const tabPanes = document.querySelectorAll(".sandbox-pane");
const consoleBadge = document.getElementById("console-badge");
const browserUrl = document.getElementById("browser-url");
const browserRefreshBtn = document.getElementById("browser-refresh-btn");
const viewportContainer = document.getElementById("preview-viewport");

const fileTreeContainer = document.getElementById("explorer-tree");
const editorActiveFilename = document.getElementById("editor-active-filename");
const editorLineNumbers = document.getElementById("editor-line-numbers");
const codeContent = document.getElementById("code-content");
const copyCodeBtn = document.getElementById("copy-code-btn");

const consoleLogsBody = document.getElementById("console-logs-body");
const clearConsoleBtn = document.getElementById("clear-console-btn");

// ==========================================================================
// Initialization & Listeners
// ==========================================================================

document.addEventListener("DOMContentLoaded", () => {
  // Input Auto-expand height
  setupTextareaAutoexpand(promptInput);

  // Prompt Actions
  submitPromptBtn.addEventListener("click", handleInitialPromptSubmit);
  promptInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleInitialPromptSubmit();
    }
  });

  openNewTabBtn.addEventListener("click", () => window.open(FRONTEND_URL, "_blank", "noopener,noreferrer"));

  // Back Button
  backToLandingBtn.addEventListener("click", () => {
    appContainer.className = "state-landing";
    resetWorkspace();
  });

  // Suggestion Cards click
  suggestionCards.forEach(card => {
    card.addEventListener("click", () => {
      const prompt = card.getAttribute("data-prompt");
      promptInput.value = prompt;
      promptInput.dispatchEvent(new Event('input')); // Recalculate size
      setTimeout(() => {
        handleInitialPromptSubmit();
      }, 300);
    });
  });

  // Tab management
  tabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      const targetTab = btn.getAttribute("data-tab");
      
      tabButtons.forEach(b => b.classList.remove("active"));
      tabPanes.forEach(p => p.classList.remove("active"));
      
      btn.classList.add("active");
      document.getElementById(`pane-${targetTab}`).classList.add("active");

      if (targetTab === "console") {
        consoleBadge.classList.add("hidden");
      }
    });
  });

  // Copy code utility
  copyCodeBtn.addEventListener("click", () => {
    const code = codeContent.innerText;
    navigator.clipboard.writeText(code).then(() => {
      const originalText = copyCodeBtn.innerHTML;
      copyCodeBtn.innerText = "✓ Copied!";
      setTimeout(() => {
        copyCodeBtn.innerHTML = originalText;
      }, 2000);
    });
  });

  // Console Clear
  clearConsoleBtn.addEventListener("click", () => {
    consoleLogsBody.innerHTML = '<div class="console-line system-line">> Clear console</div>';
  });

  // Refresh preview
  browserRefreshBtn.addEventListener("click", () => {
    if (isBuilding) return;
    showNotificationLog("Refreshing live preview server...");
    const root = document.querySelector(".mock-app-root");
    if (root) {
      root.style.opacity = "0.4";
      setTimeout(() => {
        root.style.opacity = "1";
        setupPreviewInteractiveBehaviors();
      }, 400);
    }
  });
});

// ==========================================================================
// Textarea Helper Functions
// ==========================================================================
function setupTextareaAutoexpand(textarea) {
  textarea.addEventListener("input", function() {
    this.style.height = "auto";
    const computedHeight = this.scrollHeight;
    this.style.height = (computedHeight > 200 ? 200 : computedHeight) + "px";
  });
}

// ==========================================================================
// Core State & Logic Methods
// ==========================================================================

function handleInitialPromptSubmit() {
  const promptVal = promptInput.value.trim();
  if (!promptVal || isBuilding) return;

  // Transition layout state
  appContainer.className = "state-workspace";
  
  // Set project title on top bar
  projectTitleDisplay.innerText = "OneBuild Admin Panel";

  // Reset chat sidebars
  // Clear original input values
  promptInput.value = "";
  promptInput.style.height = "auto";

  // Run the real build sequence by posting to the NestJS backend
  triggerRealProjectBuild(promptVal);
}

function handleSidebarPromptSubmit() {
  const promptVal = sidebarPromptInput.value.trim();
  if (!promptVal || isBuilding) return;

  // Check if we have a project slug
  if (!currentProjectSlug) {
    appendChatMessage("bot", "No active project. Please create a project first.");
    return;
  }

  // Append user prompt to chat
  appendChatMessage("user", promptVal);
  sidebarPromptInput.value = "";
  sidebarPromptInput.style.height = "auto";

  // Trigger SSE for prompt execution
  triggerPromptExecution(promptVal);
}

// ==========================================================================
// Chat UI & Message Injectors
// ==========================================================================

function appendChatMessage(sender, content) {
  const msgElement = document.createElement("div");
  msgElement.className = `chat-message ${sender}`;
  
  const senderLabel = document.createElement("span");
  senderLabel.className = "message-sender";
  senderLabel.innerText = sender === "user" ? "You" : "OneBuild AI";
  
  const bubbleElement = document.createElement("div");
  bubbleElement.className = "message-bubble";
  bubbleElement.innerHTML = parseSimpleMarkdown(content);

  msgElement.appendChild(senderLabel);
  msgElement.appendChild(bubbleElement);
  
  chatHistory.appendChild(msgElement);
  chatHistory.scrollTop = chatHistory.scrollHeight;
  return msgElement;
}

function parseSimpleMarkdown(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.*?)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br/>');
}

// ==========================================================================
// Real Project Build & Dev Server Polling
// ==========================================================================

function triggerRealProjectBuild(promptVal) {
  isBuilding = true;
  updateStatus("generating", "Creating...");

  // 1. Inform the user in chat
  appendChatMessage("bot", `I am creating your project and running the initialization on the backend...`);
  
  // 2. Show loading spinner in the preview viewport
  viewportContainer.innerHTML = `
    <div class="viewport-loader">
      <div class="spinner"></div>
      <p id="viewport-loader-text">Connecting to backend via SSE...</p>
    </div>
  `;

  // 3. Close any existing EventSource connection
  if (currentEventSource) {
    currentEventSource.close();
  }

  // 4. Create SSE connection to /api/v1/projects/create
  const sseUrl = `${BACKEND_URL}/api/v1/projects/create?prompt=${encodeURIComponent(promptVal)}`;
  currentEventSource = new EventSource(sseUrl);

  currentEventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      
      switch(data.type) {
        case 'init':
          // Project directory initialized
          console.log('Project initialized:', data.data);
          currentProjectSlug = data.data.slug;
          appendConsoleLog(`✓ [Backend] Project initialized: ${data.data.slug}`, "success-line");
          setViewportLoaderText("Project initialized. Installing packages & starting dev server...");
          break;
          
        case 'thought':
          // Agent's reasoning/thought process
          console.log('Agent thought:', data.data.content);
          displayAgentThought(data.data.content, data.data.turn);
          break;
          
        case 'tool_call':
          // Agent is calling a tool
          console.log('Tool called:', data.data.name, data.data.arguments);
          displayToolCall(data.data.name, data.data.arguments);
          break;
          
        case 'tool_result':
          // Tool execution result
          console.log('Tool result:', data.data.name, data.data.result);
          displayToolResult(data.data.name, data.data.result);
          break;
          
        case 'complete':
          // Agent finished execution
          console.log('Complete:', data.data);
          displayCompletion(data.data);
          currentEventSource.close();
          currentEventSource = null;
          
          // Start polling for dev server
          setViewportLoaderText("Project created! Starting dev server...");
          appendChatMessage("bot", "Project creation complete. Now starting the development server...");
          pollDevServer();
          break;
      }
    } catch (err) {
      console.error('Error parsing SSE event:', err);
    }
  };

  currentEventSource.onerror = (error) => {
    console.error('SSE error:', error);
    appendConsoleLog("✗ [Error] SSE connection failed", "error-line");
    viewportContainer.innerHTML = `
      <div style="padding: 2rem; color: #ef4444; font-family: sans-serif; background: #1e293b; border-radius: 8px; margin: 1rem;">
        <h3 style="margin-top: 0;">SSE Connection Error</h3>
        <p>Failed to connect to the backend SSE stream.</p>
        <button onclick="window.location.reload()" style="margin-top: 1rem; padding: 0.5rem 1rem; background: #3b82f6; color: white; border: none; border-radius: 4px; cursor: pointer;">Try Again</button>
      </div>
    `;
    updateStatus("error", "Connection Failed");
    isBuilding = false;
    currentEventSource.close();
    currentEventSource = null;
  };
}

function triggerPromptExecution(promptVal) {
  isBuilding = true;
  updateStatus("generating", "Processing...");

  // Inform the user in chat
  appendChatMessage("bot", `Processing your request...`);

  // Close any existing EventSource connection
  if (currentEventSource) {
    currentEventSource.close();
  }

  // Create SSE connection to /api/v1/projects/:slug/prompt
  const sseUrl = `${BACKEND_URL}/api/v1/projects/${currentProjectSlug}/prompt?prompt=${encodeURIComponent(promptVal)}`;
  currentEventSource = new EventSource(sseUrl);

  currentEventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      
      switch(data.type) {
        case 'thought':
          // Agent's reasoning/thought process
          console.log('Agent thought:', data.data.content);
          displayAgentThought(data.data.content, data.data.turn);
          break;
          
        case 'tool_call':
          // Agent is calling a tool
          console.log('Tool called:', data.data.name, data.data.arguments);
          displayToolCall(data.data.name, data.data.arguments);
          break;
          
        case 'tool_result':
          // Tool execution result
          console.log('Tool result:', data.data.name, data.data.result);
          displayToolResult(data.data.name, data.data.result);
          break;
          
        case 'complete':
          // Agent finished execution
          console.log('Complete:', data.data);
          displayCompletion(data.data);
          currentEventSource.close();
          currentEventSource = null;
          isBuilding = false;
          updateStatus("running", "Dev Server Active");
          
          // Refresh the preview to show changes
          browserRefreshBtn.click();
          break;
      }
    } catch (err) {
      console.error('Error parsing SSE event:', err);
    }
  };

  currentEventSource.onerror = (error) => {
    console.error('SSE error:', error);
    appendConsoleLog("✗ [Error] SSE connection failed", "error-line");
    appendChatMessage("bot", "Failed to connect to the backend. Please try again.");
    updateStatus("error", "Connection Failed");
    isBuilding = false;
    currentEventSource.close();
    currentEventSource = null;
  };
}

function pollDevServer() {
  let attempts = 0;
  const maxAttempts = 90; // Poll for up to 3 minutes

  const check = () => {
    fetch(FRONTEND_URL, { mode: "no-cors" })
      .then(() => {
        // Dev server is online and responding!
        browserUrl.innerText = FRONTEND_URL;
        viewportContainer.innerHTML = `<iframe src="${FRONTEND_URL}" style="width: 100%; height: 100%; border: none; background: white;"></iframe>`;
        updateStatus("running", "Dev Server Active");
        isBuilding = false;
        
        appendConsoleLog("✓ [Vite] Server started successfully.", "success-line");
        appendConsoleLog("🚀 [Server] Dev server running at " + FRONTEND_URL, "info-line");
        
        appendChatMessage("bot", "Next.js dev server is now online! You can interact with the app in the preview panel.");
      })
      .catch(() => {
        attempts++;
        if (attempts < maxAttempts) {
          setTimeout(check, 2000);
        } else {
          viewportContainer.innerHTML = `
            <div style="padding: 2rem; color: #ef4444; font-family: sans-serif; background: #1e293b; border-radius: 8px; margin: 1rem;">
              <h3 style="margin-top: 0;">Dev Server Connection Timeout</h3>
              <p>Could not connect to the dev server at ${FRONTEND_URL} after 3 minutes.</p>
            </div>
          `;
          updateStatus("error", "Timeout");
          isBuilding = false;
        }
      });
  };

  setTimeout(check, 2000);
}

// ==========================================================================
// Status, logs & helpers
// ==========================================================================

function updateStatus(state, text) {
  statusIndicator.className = `status-badge state-${state}`;
  statusText.innerText = text;
}

function setViewportLoaderText(text) {
  const loaderText = document.getElementById("viewport-loader-text");
  if (loaderText) {
    loaderText.innerText = text;
  }
}

function appendConsoleLog(line, styleClass = "system-line") {
  const lineNode = document.createElement("div");
  lineNode.className = `console-line ${styleClass}`;
  lineNode.innerText = line;
  consoleLogsBody.appendChild(lineNode);
  consoleLogsBody.scrollTop = consoleLogsBody.scrollHeight;
}

function showNotificationLog(text) {
  appendConsoleLog(`[Browser] ${text}`, "system-line");
}

function resetWorkspace() {
  fileTreeContainer.innerHTML = "";
  consoleLogsBody.innerHTML = '<div class="console-line system-line">> npm run dev</div>';
  updateStatus("idle", "Ready");
  isBuilding = false;
  selectedFileName = "src/App.jsx";
  currentProjectSlug = null;
  
  // Close any existing SSE connection
  if (currentEventSource) {
    currentEventSource.close();
    currentEventSource = null;
  }
}

// ==========================================================================
// SSE Event Display Functions
// ==========================================================================

function displayAgentThought(content, turn) {
  const thoughtElement = document.createElement("div");
  thoughtElement.className = "chat-message bot";
  
  const senderLabel = document.createElement("span");
  senderLabel.className = "message-sender";
  senderLabel.innerText = "OneBuild AI";
  
  const bubbleElement = document.createElement("div");
  bubbleElement.className = "message-bubble thought-bubble";
  
  const turnBadge = document.createElement("div");
  turnBadge.className = "thought-turn";
  turnBadge.innerText = `Turn ${turn}`;
  
  const thoughtContent = document.createElement("div");
  thoughtContent.className = "thought-content";
  thoughtContent.innerHTML = parseSimpleMarkdown(content);
  
  bubbleElement.appendChild(turnBadge);
  bubbleElement.appendChild(thoughtContent);
  
  thoughtElement.appendChild(senderLabel);
  thoughtElement.appendChild(bubbleElement);
  
  chatHistory.appendChild(thoughtElement);
  chatHistory.scrollTop = chatHistory.scrollHeight;
}

function displayToolCall(toolName, args) {
  const toolElement = document.createElement("div");
  toolElement.className = "chat-message bot";
  
  const senderLabel = document.createElement("span");
  senderLabel.className = "message-sender";
  senderLabel.innerText = "OneBuild AI";
  
  const bubbleElement = document.createElement("div");
  bubbleElement.className = "message-bubble tool-bubble tool-call";
  
  const toolIcon = document.createElement("div");
  toolIcon.className = "tool-icon";
  toolIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg>`;
  
  const toolNameEl = document.createElement("div");
  toolNameEl.className = "tool-name";
  toolNameEl.innerText = toolName;
  
  const toolArgs = document.createElement("div");
  toolArgs.className = "tool-arguments";
  toolArgs.innerText = JSON.stringify(args, null, 2);
  
  bubbleElement.appendChild(toolIcon);
  bubbleElement.appendChild(toolNameEl);
  bubbleElement.appendChild(toolArgs);
  
  toolElement.appendChild(senderLabel);
  toolElement.appendChild(bubbleElement);
  
  chatHistory.appendChild(toolElement);
  chatHistory.scrollTop = chatHistory.scrollHeight;
  
  appendConsoleLog(`🔧 [Tool] Calling: ${toolName}`, "info-line");
}

function displayToolResult(toolName, result) {
  const resultElement = document.createElement("div");
  resultElement.className = "chat-message bot";
  
  const senderLabel = document.createElement("span");
  senderLabel.className = "message-sender";
  senderLabel.innerText = "OneBuild AI";
  
  const bubbleElement = document.createElement("div");
  bubbleElement.className = "message-bubble tool-bubble tool-result";
  
  const toolNameEl = document.createElement("div");
  toolNameEl.className = "tool-name";
  toolNameEl.innerText = `${toolName} - Result`;
  
  const toolResult = document.createElement("div");
  toolResult.className = "tool-result-content";
  
  if (result.error) {
    toolResult.className += " error";
    toolResult.innerText = `Error: ${result.error}`;
    appendConsoleLog(`✗ [Tool] ${toolName} failed: ${result.error}`, "error-line");
  } else {
    const resultStr = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
    toolResult.innerText = resultStr.length > 500 ? resultStr.substring(0, 500) + '...' : resultStr;
    appendConsoleLog(`✓ [Tool] ${toolName} completed`, "success-line");
  }
  
  bubbleElement.appendChild(toolNameEl);
  bubbleElement.appendChild(toolResult);
  
  resultElement.appendChild(senderLabel);
  resultElement.appendChild(bubbleElement);
  
  chatHistory.appendChild(resultElement);
  chatHistory.scrollTop = chatHistory.scrollHeight;
}

function displayCompletion(data) {
  const completionElement = document.createElement("div");
  completionElement.className = "chat-message bot";
  
  const senderLabel = document.createElement("span");
  senderLabel.className = "message-sender";
  senderLabel.innerText = "OneBuild AI";
  
  const bubbleElement = document.createElement("div");
  bubbleElement.className = "message-bubble completion-bubble";
  
  const completionIcon = document.createElement("div");
  completionIcon.className = "completion-icon";
  completionIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
  
  const completionText = document.createElement("div");
  completionText.className = "completion-text";
  completionText.innerHTML = parseSimpleMarkdown(data.content || "Task completed successfully!");
  
  bubbleElement.appendChild(completionIcon);
  bubbleElement.appendChild(completionText);
  
  completionElement.appendChild(senderLabel);
  completionElement.appendChild(bubbleElement);
  
  chatHistory.appendChild(completionElement);
  chatHistory.scrollTop = chatHistory.scrollHeight;
  
  appendConsoleLog("✓ [Agent] Task completed successfully", "success-line");
}
