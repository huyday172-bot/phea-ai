// ============================================================================
// PHEA AI ULTIMATE - SUPER ADDONS (6 PRO FEATURES: LIVE, CANVAS, FILE, RESEARCH, STYLES, REGEN)
// File: addons.js
// ============================================================================
(function () {
  let attachedFile = null;
  let selectedImgStyle = "";
  let liveCallActive = false;
  let liveRec = null;

  // 1. Add Deep Research Mode Prompt
  if (typeof MODE_PROMPTS !== "undefined") {
    MODE_PROMPTS.research =
      "DEEP RESEARCH MODE (Gemini/Grok Style): Conduct thorough, structured research using Google Search. Break down the topic with clear headings, key data, pros/cons, and a clean comparison summary.";
  }

  function injectAddonUI() {
    // A. Add Deep Research, Live Call & Canvas buttons to Mode Bar
    const grokBtn = document.getElementById("modeBtn-grok");
    if (grokBtn && !document.getElementById("modeBtn-research")) {
      grokBtn.insertAdjacentHTML(
        "afterend",
        `<button onclick="setChatMode('research')" id="modeBtn-research" class="px-3 py-1.5 rounded-xl text-xs font-semibold input-bg text-emerald-300 shrink-0">🔍 Deep Research</button>
         <button onclick="openLiveVoiceCall()" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 shrink-0">🎙️ Live Call</button>
         <button onclick="openCanvasEditor()" class="px-3 py-1.5 rounded-xl text-xs font-semibold input-bg text-purple-300 shrink-0">📝 Canvas</button>`
      );
    }

    // B. Add Image Style Presets Bar (visible in Image Mode)
    const modeBar = grokBtn?.parentElement;
    if (modeBar && !document.getElementById("imgStyleBar")) {
      modeBar.insertAdjacentHTML(
        "afterend",
        `<div id="imgStyleBar" class="hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-[11px]">
          <span class="text-slate-400 shrink-0">ស្ទីល៖</span>
          <button onclick="pickImgStyle('', this)" class="img-st-btn px-2.5 py-1 rounded-lg bg-pink-500 text-slate-950 font-bold shrink-0">ធម្មតា</button>
          <button onclick="pickImgStyle('minimalist luxury vector logo design, clean background', this)" class="img-st-btn px-2.5 py-1 rounded-lg input-bg text-slate-200 shrink-0">💎 Logo</button>
          <button onclick="pickImgStyle('2D anime illustration style, vibrant colors, crisp lineart', this)" class="img-st-btn px-2.5 py-1 rounded-lg input-bg text-slate-200 shrink-0">🎌 2D Anime</button>
          <button onclick="pickImgStyle('photorealistic 8k cinematic photography, natural lighting', this)" class="img-st-btn px-2.5 py-1 rounded-lg input-bg text-slate-200 shrink-0">📸 Realistic</button>
          <button onclick="pickImgStyle('3D Pixar render style, cute lighting, ultra detailed', this)" class="img-st-btn px-2.5 py-1 rounded-lg input-bg text-slate-200 shrink-0">🧊 3D Render</button>
          <button onclick="pickImgStyle('dramatic YouTube thumbnail style, high contrast, eye-catching', this)" class="img-st-btn px-2.5 py-1 rounded-lg input-bg text-slate-200 shrink-0">🔥 Thumbnail</button>
        </div>`
      );
    }

    // C. Add File Upload Button directly in Chat Input Bar
    const micBtn = document.getElementById("micBtn");
    if (micBtn && !document.getElementById("chatFileAttachBtn")) {
      micBtn.insertAdjacentHTML(
        "beforebegin",
        `<label id="chatFileAttachBtn" class="p-2.5 rounded-xl input-bg text-purple-400 cursor-pointer active:scale-95 shrink-0" title="ផ្ញើឯកសារ">
          📎<input id="chatFileInput" type="file" accept=".txt,.srt,.vtt,.html,.js,.css,.json,.csv,.md" class="hidden" onchange="handleChatFileAttach(event)" />
        </label>`
      );
    }

    // D. File Preview Bar
    const imgPrev = document.getElementById("imagePreviewBar");
    if (imgPrev && !document.getElementById("filePreviewBar")) {
      imgPrev.insertAdjacentHTML(
        "afterend",
        `<div id="filePreviewBar" class="hidden mb-2 p-2 rounded-xl card-bg flex items-center justify-between text-xs">
          <span id="attachedFileName" class="text-purple-300 truncate">📎 file.txt</span>
          <button onclick="clearAttachedFile()" class="px-2 py-1 rounded-lg bg-red-500/20 text-red-300">លុប</button>
        </div>`
      );
    }

    // E. Inject Live Voice Call Modal & Canvas Document Editor Modal
    if (!document.getElementById("liveVoiceModal")) {
      document.body.insertAdjacentHTML(
        "beforeend",
        `<div id="liveVoiceModal" class="fixed inset-0 z-50 hidden flex-col items-center justify-center p-6 bg-slate-950/95 backdrop-blur-md text-center space-y-5">
          <div id="liveOrb" class="w-28 h-28 rounded-full bg-gradient-to-tr from-cyan-500 to-emerald-400 flex items-center justify-center text-4xl shadow-2xl animate-pulse">🎙️</div>
          <h3 class="text-lg font-bold text-cyan-300">PHEA AI Live Voice</h3>
          <p id="liveStatusText" class="text-xs text-slate-300 max-w-xs">ចុចប៊ូតុងខាងក្រោមដើម្បីចាប់ផ្ដើមនិយាយឆ្លើយឆ្លងផ្ទាល់...</p>
          <div class="flex gap-3">
            <button id="liveToggleBtn" onclick="toggleLiveListen()" class="px-6 py-3 rounded-2xl bg-emerald-500 text-slate-950 font-bold text-sm">▶️ ចាប់ផ្ដើមនិយាយ</button>
            <button onclick="closeLiveVoiceCall()" class="px-5 py-3 rounded-2xl bg-red-500/20 text-red-300 font-bold text-sm">បិទ ✕</button>
          </div>
        </div>
        <div id="canvasModal" class="fixed inset-0 z-50 hidden flex-col bg-slate-950 p-3 space-y-2">
          <div class="card-bg rounded-2xl p-3 flex items-center justify-between gap-2">
            <span class="font-bold text-sm text-purple-300">📝 Canvas Document Editor</span>
            <div class="flex gap-1.5 text-xs">
              <button onclick="copyCanvasText()" class="px-2.5 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold">📋 Copy</button>
              <button onclick="downloadCanvasDoc()" class="px-2.5 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-bold">📥 .DOC</button>
              <button onclick="downloadCanvasTxt()" class="px-2.5 py-1.5 rounded-xl input-bg text-white">📥 .TXT</button>
              <button onclick="closeCanvasEditor()" class="px-2.5 py-1.5 rounded-xl bg-red-500/20 text-red-300 font-bold">✕</button>
            </div>
          </div>
          <textarea id="canvasTextarea" class="flex-1 w-full p-4 rounded-2xl card-bg text-sm text-slate-100 leading-relaxed outline-none resize-none" placeholder="សរសេរ ឬកែសម្រួលអត្ថបទ រឿងនិទាន ឬស្គ្រីបរបស់អ្នកនៅទីនេះ..."></textarea>
        </div>`
      );
    }
  }

  // 2. Style Presets Helper
  window.pickImgStyle = function (style, btn) {
    selectedImgStyle = style;
    document.querySelectorAll(".img-st-btn").forEach((b) => {
      b.className = "img-st-btn px-2.5 py-1 rounded-lg input-bg text-slate-200 shrink-0";
    });
    if (btn) btn.className = "img-st-btn px-2.5 py-1 rounded-lg bg-pink-500 text-slate-950 font-bold shrink-0";
  };

  // 3. File Upload Helper
  window.handleChatFileAttach = function (e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      attachedFile = { name: file.name, content: String(ev.target.result || "").slice(0, 12000) };
      document.getElementById("attachedFileName").textContent = "📎 " + file.name;
      document.getElementById("filePreviewBar").classList.remove("hidden");
      showToast("📎 បានភ្ជាប់ឯកសារ " + file.name);
    };
    reader.readAsText(file);
  };
  window.clearAttachedFile = function () {
    attachedFile = null;
    const inp = document.getElementById("chatFileInput");
    if (inp) inp.value = "";
    document.getElementById("filePreviewBar")?.classList.add("hidden");
  };

  // 4. Canvas Editor Helpers
  window.openCanvasEditor = function (text = "") {
    if (text) document.getElementById("canvasTextarea").value = text;
    document.getElementById("canvasModal").classList.remove("hidden");
    document.getElementById("canvasModal").classList.add("flex");
  };
  window.closeCanvasEditor = function () {
    document.getElementById("canvasModal").classList.add("hidden");
    document.getElementById("canvasModal").classList.remove("flex");
  };
  window.copyCanvasText = function () {
    navigator.clipboard.writeText(document.getElementById("canvasTextarea").value);
    showToast("📋 បានចម្លងអត្ថបទពី Canvas!");
  };
  window.downloadCanvasTxt = function () {
    downloadTextFile("phea-canvas.txt", document.getElementById("canvasTextarea").value);
  };
  window.downloadCanvasDoc = function () {
    const content = document.getElementById("canvasTextarea").value.replace(/\n/g, "<br>");
    const docHtml = `<html><head><meta charset="utf-8"></head><body style="font-family:sans-serif;line-height:1.6;">${content}</body></html>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([docHtml], { type: "application/msword" }));
    a.download = "phea-canvas.doc";
    a.click();
  };

  // 5. Live Voice Call Helpers
  window.openLiveVoiceCall = function () {
    document.getElementById("liveVoiceModal").classList.remove("hidden");
    document.getElementById("liveVoiceModal").classList.add("flex");
  };
  window.closeLiveVoiceCall = function () {
    liveCallActive = false;
    if (liveRec) try { liveRec.stop(); } catch (_) {}
    window.speechSynthesis?.cancel();
    document.getElementById("liveVoiceModal").classList.add("hidden");
    document.getElementById("liveVoiceModal").classList.remove("flex");
  };
  window.toggleLiveListen = function () {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return showToast("ទូរសព្ទមិនគាំទ្រ Live Voice ទេ");
    if (liveCallActive) {
      liveCallActive = false;
      try { liveRec.stop(); } catch (_) {}
      document.getElementById("liveStatusText").textContent = "បានផ្អាកការស្ដាប់។";
      document.getElementById("liveToggleBtn").textContent = "▶️ ចាប់ផ្ដើមនិយាយ";
      return;
    }
    liveCallActive = true;
    document.getElementById("liveToggleBtn").textContent = "⏹️ ឈប់និយាយ";
    startLiveRound(SR);
  };
  function startLiveRound(SR) {
    if (!liveCallActive) return;
    liveRec = new SR();
    liveRec.lang = state.lang === "km" ? "km-KH" : "en-US";
    document.getElementById("liveStatusText").textContent = "🎙️ កំពុងស្ដាប់អ្នកនិយាយ...";
    liveRec.onresult = async (e) => {
      const spoken = e.results[0][0].transcript;
      document.getElementById("liveStatusText").textContent = `អ្នក៖ "${spoken}"\n⏳ AI កំពុងគិត...`;
      try {
        const res = await apiCall("/api/ai/chat", {
          accountId: state.user?.accountId || "",
          message: spoken,
          systemRole: "Live Voice Call Mode: Answer concisely in 2-3 natural spoken sentences.",
          lang: state.lang
        });
        state.user = res.user; updateUserUI();
        const reply = res.reply.replace(/[*#`]/g, "");
        document.getElementById("liveStatusText").textContent = reply.slice(0, 220);
        if ("speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(reply.slice(0, 450));
          u.lang = /[\u1780-\u17FF]/.test(reply) ? "km-KH" : "en-US";
          u.onend = () => { if (liveCallActive) setTimeout(() => startLiveRound(SR), 400); };
          window.speechSynthesis.speak(u);
        }
      } catch (err) {
        document.getElementById("liveStatusText").textContent = "⚠️ " + err.message;
      }
    };
    liveRec.onerror = () => { if (liveCallActive) document.getElementById("liveStatusText").textContent = "សូមចុចនិយាយម្ដងទៀត"; };
    liveRec.start();
  }

  // 6. Enhance setChatMode, sendChatMessage & renderMessages (Regenerate, Edit, Canvas, File, Style)
  const origSetMode = window.setChatMode;
  window.setChatMode = function (mode) {
    if (origSetMode) origSetMode(mode);
    ["auto", "image", "think", "artifact", "grok", "research"].forEach((m) => {
      const btn = document.getElementById("modeBtn-" + m);
      if (!btn) return;
      btn.className = m === mode
        ? "px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500 text-slate-950 shrink-0"
        : "px-3 py-1.5 rounded-xl text-xs font-semibold input-bg text-slate-200 shrink-0";
    });
    document.getElementById("imgStyleBar")?.classList.toggle("hidden", mode !== "image");
  };

  const origSend = window.sendChatMessage;
  window.sendChatMessage = async function () {
    const input = document.getElementById("chatInput");
    if (attachedFile) {
      const note = input.value.trim() || "សូមអាន សង្ខេប និងវិភាគឯកសារនេះ";
      input.value = `${note}\n\n[ឯកសារ៖ ${attachedFile.name}]\n${attachedFile.content}`;
      clearAttachedFile();
    } else if (activeChatMode === "image" && selectedImgStyle && input.value.trim()) {
      input.value = `${input.value.trim()}, ${selectedImgStyle}`;
    }
    return origSend();
  };

  window.regenerateLastAi = function () {
    const s = getActiveSession();
    if (!s.messages.length) return;
    if (s.messages[s.messages.length - 1].role === "ai") s.messages.pop();
    const lastUser = s.messages.pop();
    if (!lastUser) return;
    document.getElementById("chatInput").value = lastUser.text || "";
    saveSessions(); renderMessages(); sendChatMessage();
  };

  window.editUserMessage = function (idx) {
    const s = getActiveSession();
    const msg = s.messages[idx];
    if (!msg) return;
    document.getElementById("chatInput").value = msg.text || "";
    s.messages = s.messages.slice(0, idx);
    saveSessions(); renderMessages();
    document.getElementById("chatInput").focus();
  };

  const origRender = window.renderMessages;
  window.renderMessages = function () {
    origRender();
    const s = getActiveSession();
    const container = document.getElementById("chatMessages");
    if (!s.messages.length || !container) return;
    const rows = container.children;
    s.messages.forEach((m, i) => {
      const row = rows[i];
      if (!row) return;
      if (m.role === "user") {
        const bubble = row.firstElementChild;
        if (bubble && !bubble.querySelector(".edit-msg-btn")) {
          bubble.insertAdjacentHTML("beforeend", `<div class="text-right"><button onclick="editUserMessage(${i})" class="edit-msg-btn text-[10px] text-cyan-200/80 hover:text-white">✏️ កែសំណួរ</button></div>`);
        }
      } else {
        const actionBar = row.querySelector(".border-t");
        if (actionBar && !actionBar.querySelector(".canvas-open-btn")) {
          const enc = encodeURIComponent(m.text || "");
          actionBar.insertAdjacentHTML(
            "beforeend",
            `<button onclick="openCanvasEditor(decodeURIComponent('${enc}'))" class="canvas-open-btn hover:text-purple-300">📝 Canvas</button>` +
            (i === s.messages.length - 1 ? `<button onclick="regenerateLastAi()" class="hover:text-emerald-300">🔄 ឆ្លើយម្ដងទៀត</button>` : "")
          );
        }
      }
    });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", injectAddonUI);
  else injectAddonUI();
})();
