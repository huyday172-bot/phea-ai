// ============================================================================
// PHEA AI ULTIMATE - SUPER ADDONS (GRID SHEET OCR 10X + CHUNKED PROOFREAD)
// File: addons.js
// ============================================================================
(function () {
  let attachedFile = null;
  let selectedImgStyle = "";
  let liveCallActive = false;
  let liveRec = null;
  let srtAbortFlag = false;
  let selectedSrtFile = null;

  if (typeof MODE_PROMPTS !== "undefined") {
    MODE_PROMPTS.research =
      "DEEP RESEARCH MODE (Gemini/Grok Style): Conduct thorough, structured research using Google Search. Break down the topic with clear headings, key data, pros/cons, and a clean comparison summary.";
  }

  function injectAddonUI() {
    const grokBtn = document.getElementById("modeBtn-grok");
    if (grokBtn && !document.getElementById("modeBtn-research")) {
      grokBtn.insertAdjacentHTML(
        "afterend",
        `<button onclick="setChatMode('research')" id="modeBtn-research" class="px-3 py-1.5 rounded-xl text-xs font-semibold input-bg text-emerald-300 shrink-0">🔍 Deep Research</button>
         <button onclick="openLiveVoiceCall()" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 shrink-0">🎙️ Live Call</button>
         <button onclick="openCanvasEditor()" class="px-3 py-1.5 rounded-xl text-xs font-semibold input-bg text-purple-300 shrink-0">📝 Canvas</button>`
      );
    }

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

    const micBtn = document.getElementById("micBtn");
    if (micBtn && !document.getElementById("chatFileAttachBtn")) {
      micBtn.insertAdjacentHTML(
        "beforebegin",
        `<label id="chatFileAttachBtn" class="p-2.5 rounded-xl input-bg text-purple-400 cursor-pointer active:scale-95 shrink-0" title="ផ្ញើឯកសារ">
          📎<input id="chatFileInput" type="file" accept=".txt,.srt,.vtt,.html,.js,.css,.json,.csv,.md" class="hidden" onchange="handleChatFileAttach(event)" />
        </label>`
      );
    }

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
          <textarea id="canvasTextarea" class="flex-1 w-full p-4 rounded-2xl card-bg text-sm text-slate-100 leading-relaxed outline-none resize-none" placeholder="សរសេរ ឬកែសម្រួលអត្ថបទ..."></textarea>
        </div>`
      );
    }
  }

  // Style Presets & File Upload
  window.pickImgStyle = function (style, btn) {
    selectedImgStyle = style;
    document.querySelectorAll(".img-st-btn").forEach((b) => { b.className = "img-st-btn px-2.5 py-1 rounded-lg input-bg text-slate-200 shrink-0"; });
    if (btn) btn.className = "img-st-btn px-2.5 py-1 rounded-lg bg-pink-500 text-slate-950 font-bold shrink-0";
  };
  window.handleChatFileAttach = function (e) {
    const file = e.target.files[0]; if (!file) return;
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
    const inp = document.getElementById("chatFileInput"); if (inp) inp.value = "";
    document.getElementById("filePreviewBar")?.classList.add("hidden");
  };

  // Canvas Editor
  window.openCanvasEditor = function (text = "") {
    if (text) document.getElementById("canvasTextarea").value = text;
    document.getElementById("canvasModal").classList.remove("hidden");
    document.getElementById("canvasModal").classList.add("flex");
  };
  window.closeCanvasEditor = function () {
    document.getElementById("canvasModal").classList.add("hidden");
    document.getElementById("canvasModal").classList.remove("flex");
  };
  window.copyCanvasText = function () { navigator.clipboard.writeText(document.getElementById("canvasTextarea").value); showToast("📋 បានចម្លង!"); };
  window.downloadCanvasTxt = function () { downloadTextFile("phea-canvas.txt", document.getElementById("canvasTextarea").value); };
  window.downloadCanvasDoc = function () {
    const html = `<html><head><meta charset="utf-8"></head><body style="font-family:sans-serif;line-height:1.6;">${document.getElementById("canvasTextarea").value.replace(/\n/g, "<br>")}</body></html>`;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "application/msword" })); a.download = "phea-canvas.doc"; a.click();
  };

  // Live Voice Call
  window.openLiveVoiceCall = function () { document.getElementById("liveVoiceModal").classList.remove("hidden"); document.getElementById("liveVoiceModal").classList.add("flex"); };
  window.closeLiveVoiceCall = function () {
    liveCallActive = false; if (liveRec) try { liveRec.stop(); } catch (_) {}
    window.speechSynthesis?.cancel();
    document.getElementById("liveVoiceModal").classList.add("hidden"); document.getElementById("liveVoiceModal").classList.remove("flex");
  };
  window.toggleLiveListen = function () {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return showToast("ទូរសព្ទមិនគាំទ្រ Live Voice ទេ");
    if (liveCallActive) {
      liveCallActive = false; try { liveRec.stop(); } catch (_) {}
      document.getElementById("liveStatusText").textContent = "បានផ្អាកការស្ដាប់។";
      document.getElementById("liveToggleBtn").textContent = "▶️ ចាប់ផ្ដើមនិយាយ";
      return;
    }
    liveCallActive = true; document.getElementById("liveToggleBtn").textContent = "⏹️ ឈប់និយាយ";
    startLiveRound(SR);
  };
  function startLiveRound(SR) {
    if (!liveCallActive) return;
    liveRec = new SR(); liveRec.lang = state.lang === "km" ? "km-KH" : "en-US";
    document.getElementById("liveStatusText").textContent = "🎙️ កំពុងស្ដាប់អ្នកនិយាយ...";
    liveRec.onresult = async (e) => {
      const spoken = e.results[0][0].transcript;
      document.getElementById("liveStatusText").textContent = `អ្នក៖ "${spoken}"\n⏳ AI កំពុងគិត...`;
      try {
        const res = await apiCall("/api/ai/chat", { accountId: state.user?.accountId || "", message: spoken, systemRole: "Live Voice Call Mode: Answer concisely in 2-3 natural spoken sentences.", lang: state.lang });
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
      } catch (err) { document.getElementById("liveStatusText").textContent = "⚠️ " + err.message; }
    };
    liveRec.onerror = () => { if (liveCallActive) document.getElementById("liveStatusText").textContent = "សូមចុចនិយាយម្ដងទៀត"; };
    liveRec.start();
  }

  // ==========================================================================
  // GRID SHEET OCR (10 FRAMES IN 1 IMAGE = 10X FASTER + KHMER DICTIONARY)
  // ==========================================================================
  const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));
  const fmtSrtTime = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    const ms = Math.floor((sec - s) * 1000);
    return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  };
  const parseSrtTime = (str) => {
    const m = String(str).match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000 : 0;
  };
  function isSimilarSubtitle(a, b) {
    const clean = (s) => String(s || "").normalize("NFC").replace(/[\s។.,!?«»"'()\-–—]+/g, "").toLowerCase();
    const s1 = clean(a), s2 = clean(b);
    if (!s1 || !s2) return false;
    if (s1 === s2 || s1.includes(s2) || s2.includes(s1)) return true;
    const bigrams = (s) => { const m = new Set(); for (let i = 0; i < s.length - 1; i++) m.add(s.slice(i, i + 2)); return m; };
    const b1 = bigrams(s1), b2 = bigrams(s2);
    if (!b1.size || !b2.size) return false;
    let same = 0; b1.forEach((x) => { if (b2.has(x)) same++; });
    return (2 * same) / (b1.size + b2.size) >= 0.72;
  }
  function getFrameFingerprint(srcCanvas, tinyCanvas, tinyCtx) {
    tinyCtx.drawImage(srcCanvas, 0, 0, tinyCanvas.width, tinyCanvas.height);
    const data = tinyCtx.getImageData(0, 0, tinyCanvas.width, tinyCanvas.height).data;
    const gray = new Uint8Array(tinyCanvas.width * tinyCanvas.height);
    for (let i = 0, j = 0; i < data.length; i += 4, j++) gray[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    return gray;
  }
  function calcFrameDiff(a, b) {
    if (!a || !b || a.length !== b.length) return 1;
    let changed = 0;
    for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 22) changed++;
    return changed / a.length;
  }

  window.onSrtVideoSelected = function (e) {
    const file = e.target.files?.[0];
    if (!file) return;
    selectedSrtFile = file;
    const status = document.getElementById("srtVideoStatus");
    const vid = document.getElementById("srtPreviewVideo");
    const wrap = document.getElementById("srtPreviewWrap");
    if (status) status.textContent = `✅ បានជ្រើស៖ ${file.name} (${(file.size / 1048576).toFixed(1)} MB)`;
    if (vid && wrap) {
      if (vid.src && vid.src.startsWith("blob:")) URL.revokeObjectURL(vid.src);
      vid.src = URL.createObjectURL(file);
      vid.load();
      wrap.classList.remove("hidden");
    }
    showToast("✅ វីដេអូចូលរួចហើយ!");
  };

  window.downloadEditedSrt = function () {
    const txt = document.getElementById("stSrtEditBox")?.value?.trim();
    if (!txt) return showToast("មិនទាន់មានអក្សរ .SRT ទេ!");
    downloadTextFile("phea-subtitles.srt", txt);
    showToast("📥 បានទាញយក .SRT!");
  };
  window.copyEditedSrt = function () {
    const txt = document.getElementById("stSrtEditBox")?.value?.trim();
    if (!txt) return;
    navigator.clipboard.writeText(txt);
    showToast("📋 បានចម្លង .SRT!");
  };

  window.runStudioSrt = function () {
    const src = document.getElementById("stSrtSource")?.value?.trim();
    if (!src) return showToast("សូមបញ្ចូលអត្ថបទ!");
    const sentences = src.split(/(?<=[។.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
    let sec = 0;
    const srt = sentences.map((l, i) => {
      const d = Math.max(2, Math.min(7, Math.ceil(l.length / 18)));
      const b = `${i + 1}\n${fmtSrtTime(sec)} --> ${fmtSrtTime(sec + d)}\n${l}`;
      sec += d;
      return b;
    }).join("\n\n");
    const area = document.getElementById("stSrtEditBox");
    if (area) area.value = srt;
    downloadTextFile("phea-subtitles.srt", srt);
    showToast("💬 បានបង្កើត និងទាញយក .SRT!");
  };

  async function apiCallWithRetry(endpoint, payload, retries = 3) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try { return await apiCall(endpoint, payload); }
      catch (err) {
        if (err.data?.needUpgrade || attempt === retries) throw err;
        await waitMs(2200 * (attempt + 1));
      }
    }
  }

  window.proofreadSrtKhmer = async function (silent = false) {
    const area = document.getElementById("stSrtEditBox");
    const status = document.getElementById("srtVideoStatus");
    const raw = area?.value?.trim();
    if (!raw) return showToast("មិនមានអក្សរ .SRT សម្រាប់កែទេ!");
    srtAbortFlag = false;
    const blocks = raw.replace(/\r\n/g, "\n").split(/\n\n+/).map((b) => b.trim()).filter(Boolean);
    const chunkSize = 15, totalChunks = Math.ceil(blocks.length / chunkSize);
    const fixedBlocks = [...blocks];

    for (let c = 0; c < totalChunks; c++) {
      if (srtAbortFlag) break;
      const start = c * chunkSize, slice = blocks.slice(start, start + chunkSize);
      if (status) status.textContent = `✨ កំពុងកែអក្ខរាវិរុទ្ធខ្មែរ ផ្នែកទី ${c + 1}/${totalChunks}...`;
      try {
        const res = await apiCallWithRetry("/api/ai/chat", {
          accountId: state.user?.accountId || "",
          mode: "studio",
          message: `You are an expert Khmer Chuon Nath Dictionary proofreader. Fix ONLY Khmer spelling, vowels, and subscripts (ជើង) in this .SRT chunk. Keep EVERY index and timestamp 100% UNCHANGED. Output ONLY raw .SRT:\n\n${slice.join("\n\n")}`
        }, 3);
        if (res.user) { state.user = res.user; updateUserUI(); }
        const fixed = (res.reply || "").normalize("NFC").replace(/```[a-z]*\n?/gi, "").replace(/```/g, "").trim();
        if (fixed && fixed.includes("-->")) {
          const outParts = fixed.split(/\n\n+/).map((b) => b.trim()).filter(Boolean);
          if (outParts.length === slice.length) {
            for (let k = 0; k < outParts.length; k++) fixedBlocks[start + k] = outParts[k];
          } else fixedBlocks.splice(start, slice.length, fixed);
          area.value = fixedBlocks.join("\n\n");
        }
      } catch (err) {
        if (err.data?.needUpgrade) { openVipModal(); break; }
      }
      if (c < totalChunks - 1 && !srtAbortFlag) await waitMs(1500);
    }
    if (status) status.textContent = "✅ បានកែអក្ខរាវិរុទ្ធតាមវចនានុក្រមខ្មែររួចរាល់!";
    if (!silent) showToast("✨ កែអក្ខរាវិរុទ្ធខ្មែរជោគជ័យ!");
  };

  function shiftSrtBlock(rawSrt, offsetSec, startIndex) {
    const blocks = rawSrt.replace(/\r\n/g, "\n").trim().split(/\n\n+/);
    let idx = startIndex; const out = [];
    for (const b of blocks) {
      const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
      const timeIdx = lines.findIndex((l) => l.includes("-->"));
      if (timeIdx === -1) continue;
      const [a, z] = lines[timeIdx].split("-->").map((x) => parseSrtTime(x.trim()) + offsetSec);
      const text = lines.slice(timeIdx + 1).join("\n");
      if (text) out.push(`${idx++}\n${fmtSrtTime(a)} --> ${fmtSrtTime(z)}\n${text}`);
    }
    return { text: out.join("\n\n"), nextIndex: idx };
  }
  function encodeMonoWavBase64(samples, sampleRate = 16000) {
    const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); ws(8, "WAVE"); ws(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); ws(36, "data"); v.setUint32(40, samples.length * 2, true);
    let off = 44;
    for (let i = 0; i < samples.length; i++, off += 2) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    const bytes = new Uint8Array(buf); let bin = "";
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(bin);
  }
  function downsampleTo16k(audioBuffer) {
    const srcRate = audioBuffer.sampleRate, ch0 = audioBuffer.getChannelData(0);
    if (srcRate === 16000) return ch0;
    const ratio = srcRate / 16000, len = Math.floor(ch0.length / ratio), out = new Float32Array(len);
    for (let i = 0; i < len; i++) out[i] = ch0[Math.floor(i * ratio)];
    return out;
  }

  window.stopSrtJob = function () { srtAbortFlag = true; showToast("⏹️ កំពុងឈប់..."); };

  window.runVideoAudioToSrt = async function () {
    const file = selectedSrtFile || document.getElementById("srtVideoFile")?.files?.[0];
    if (!file) return showToast("សូមចុចជ្រើសវីដេអូ ឬសំឡេងជាមុនសិន!");
    const status = document.getElementById("srtVideoStatus");
    srtAbortFlag = false;
    status.textContent = "🎵 កំពុងទាញយកសំឡេង (16kHz) ចេញពីវីដេអូ...";
    try {
      const arrayBuf = await file.arrayBuffer();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      const mono16k = downsampleTo16k(decoded);
      try { await ctx.close(); } catch (_) {}

      const chunkSec = 90, chunkSamples = chunkSec * 16000, totalChunks = Math.ceil(mono16k.length / chunkSamples);
      let allParts = [], nextIdx = 1;
      for (let c = 0; c < totalChunks; c++) {
        if (srtAbortFlag) break;
        const offsetSec = c * chunkSec;
        status.textContent = `🎙️ កំពុងស្ដាប់ផ្នែកទី ${c + 1}/${totalChunks}...`;
        const slice = mono16k.subarray(c * chunkSamples, Math.min(mono16k.length, (c + 1) * chunkSamples));
        const res = await apiCallWithRetry("/api/ai/chat", {
          accountId: state.user?.accountId || "",
          mode: "vision",
          imageBase64: encodeMonoWavBase64(slice, 16000),
          imageMimeType: "audio/wav",
          message: "Transcribe all speech in this audio into valid .SRT format starting from 00:00:00,000. Use accurate Khmer Chuon Nath dictionary spelling if Khmer. Output ONLY raw SRT content."
        });
        state.user = res.user; updateUserUI();
        const cleaned = (res.reply || "").replace(/```[a-z]*\n?/gi, "").replace(/```/g, "").trim();
        const shifted = shiftSrtBlock(cleaned, offsetSec, nextIdx);
        if (shifted.text) { allParts.push(shifted.text); nextIdx = shifted.nextIndex; }
      }
      const finalSrt = allParts.join("\n\n");
      if (!finalSrt) { status.textContent = "⚠️ មិនអាចដកស្រង់សំឡេងបានទេ។"; return; }
      document.getElementById("stSrtEditBox").value = finalSrt;
      status.textContent = "✅ បង្កើត .SRT ពីសំឡេងរួចរាល់!";
    } catch (err) {
      status.textContent = "⚠️ មិនអាចទាញសំឡេងបានទេ៖ " + err.message;
    }
  };

  // GRID SHEET OCR: Stacks 10 changed subtitle strips into 1 image -> 10x faster!
  window.runVideoOcrToSrt = async function () {
    const file = selectedSrtFile || document.getElementById("srtVideoFile")?.files?.[0];
    if (!file) return showToast("សូមចុចជ្រើសវីដេអូជាមុនសិន!");
    const stepSec = Number(document.getElementById("srtOcrStep")?.value || 1.5);
    const cropMode = document.getElementById("srtOcrCrop")?.value || "bottom35";
    const status = document.getElementById("srtVideoStatus");
    const video = document.getElementById("srtPreviewVideo");
    srtAbortFlag = false;
    status.textContent = "🚀 កំពុងត្រៀមវីដេអូសម្រាប់ Grid Sheet OCR (10x)...";

    if (!video.src) { video.src = URL.createObjectURL(file); video.load(); }
    if (video.readyState < 1) {
      await new Promise((res, rej) => { video.onloadedmetadata = res; video.onerror = rej; setTimeout(res, 4000); });
    }
    const duration = video.duration || 0;
    if (!duration) { status.textContent = "⚠️ សូមចុច Play វីដេអូ ១ វិនាទី រួចចុចស្កេនម្ដងទៀត!"; return; }

    const stripCanvas = document.createElement("canvas"), stripCtx = stripCanvas.getContext("2d");
    const tinyCanvas = document.createElement("canvas");
    tinyCanvas.width = 64; tinyCanvas.height = 24;
    const tinyCtx = tinyCanvas.getContext("2d", { willReadFrequently: true });

    const BATCH_SIZE = 10;
    const entries = [];
    let batch = [];
    let lastFp = null;
    let aiCalls = 0;
    let skippedFrames = 0;

    async function flushGridSheet10x() {
      if (!batch.length) return;
      const cur = batch;
      batch = [];
      aiCalls++;
      status.textContent = `🚀 កំពុងផ្ញើរូប Grid ទី #${aiCalls} (${cur.length} ឈុតក្នុង ១ រូប) • បាន ${entries.length} ឃ្លា...`;

      // Stitch all strips vertically into 1 tall image with yellow [1]..[10] badges
      const w = cur[0].img.width;
      const h = cur[0].img.height;
      const gridCanvas = document.createElement("canvas");
      gridCanvas.width = w;
      gridCanvas.height = h * cur.length;
      const gCtx = gridCanvas.getContext("2d");

      cur.forEach((kf, idx) => {
        const y = idx * h;
        gCtx.drawImage(kf.img, 0, y);
        // Red divider line
        gCtx.fillStyle = "#ef4444";
        gCtx.fillRect(0, y, w, 3);
        // Yellow index badge [1]..[10]
        gCtx.fillStyle = "#facc15";
        gCtx.fillRect(4, y + 6, 46, 26);
        gCtx.fillStyle = "#000000";
        gCtx.font = "bold 18px sans-serif";
        gCtx.fillText(`[${idx + 1}]`, 10, y + 25);
      });

      const base64 = gridCanvas.toDataURL("image/jpeg", 0.85).split(",")[1];
      gridCanvas.width = 1; gridCanvas.height = 1; // Free iOS canvas RAM immediately

      try {
        const res = await apiCallWithRetry("/api/ai/chat", {
          accountId: state.user?.accountId || "",
          mode: "vision",
          imageBase64: base64,
          imageMimeType: "image/jpeg",
          message: `This image contains ${cur.length} stacked video subtitle strips labeled [1] to [${cur.length}] on the left.\nRead the EXACT subtitle text in EACH strip. If Khmer, use 100% accurate Khmer Chuon Nath Dictionary spelling, vowels, and subscripts (ជើង), using context across the consecutive strips.\nSTRICT FORMAT (one line per strip, no extra text):\n[1] subtitle text or NONE\n[2] subtitle text or NONE\n...up to [${cur.length}]`
        }, 3);
        if (res.user) { state.user = res.user; updateUserUI(); }

        const replyLines = (res.reply || "").normalize("NFC").split("\n");
        const parsed = new Array(cur.length).fill("");
        for (const line of replyLines) {
          const m = line.match(/^\s*\[?(\d+)\]?[:.\-\s]+(.+)$/);
          if (m) {
            const idx = Number(m[1]) - 1;
            const txt = m[2].replace(/[*#`]/g, "").trim();
            if (idx >= 0 && idx < cur.length && txt && !/^NONE$/i.test(txt) && txt.length >= 2) {
              parsed[idx] = txt;
            }
          }
        }

        cur.forEach((kf, idx) => {
          const txt = parsed[idx];
          if (!txt) return;
          const prev = entries[entries.length - 1];
          if (prev && isSimilarSubtitle(prev.text, txt)) {
            prev.end = kf.end;
            if (txt.length > prev.text.length) prev.text = txt;
          } else {
            if (prev && prev.end > kf.start) prev.end = kf.start;
            entries.push({ start: kf.start, end: kf.end, text: txt });
          }
        });

        if (entries.length) {
          document.getElementById("stSrtEditBox").value = entries.map((e, i) => `${i + 1}\n${fmtSrtTime(e.start)} --> ${fmtSrtTime(e.end)}\n${e.text}`).join("\n\n");
        }
      } catch (err) {
        if (err.data?.needUpgrade) { srtAbortFlag = true; openVipModal(); }
        else status.textContent = `⚠️ Grid #${aiCalls} មានបញ្ហា៖ ${err.message}`;
      }
      if (!srtAbortFlag) await waitMs(1200);
    }

    for (let t = 0.4; t < duration; t += stepSec) {
      if (srtAbortFlag) break;
      video.currentTime = t;
      await new Promise((r) => {
        const done = () => { video.removeEventListener("seeked", done); r(); };
        video.addEventListener("seeked", done);
        setTimeout(done, 1500);
      });

      const cropRatio = cropMode === "full" ? 0 : cropMode === "bottom50" ? 0.5 : 0.72;
      const cropY = Math.floor(video.videoHeight * cropRatio);
      const cropH = video.videoHeight - cropY;
      stripCanvas.width = Math.min(960, video.videoWidth || 640);
      stripCanvas.height = Math.floor((cropH / (video.videoWidth || 640)) * stripCanvas.width) || 160;
      stripCtx.drawImage(video, 0, cropY, video.videoWidth, cropH, 0, 0, stripCanvas.width, stripCanvas.height);

      const fp = getFrameFingerprint(stripCanvas, tinyCanvas, tinyCtx);
      const diff = calcFrameDiff(fp, lastFp);

      if (lastFp && diff < 0.055) {
        skippedFrames++;
        if (batch.length) batch[batch.length - 1].end = Math.min(duration, t + stepSec);
        else if (entries.length) entries[entries.length - 1].end = Math.min(duration, t + stepSec);
        status.textContent = `⚡ ស្កេន ${Math.floor(t)}/${Math.floor(duration)}s (រំលង ${skippedFrames} ឈុតដដែល • ផ្គុំ ${batch.length}/${BATCH_SIZE})...`;
        continue;
      }

      lastFp = fp;
      // Clone strip canvas for the 10-strip grid
      const snap = document.createElement("canvas");
      snap.width = stripCanvas.width; snap.height = stripCanvas.height;
      snap.getContext("2d").drawImage(stripCanvas, 0, 0);
      batch.push({ start: t, end: Math.min(duration, t + stepSec), img: snap });

      status.textContent = `⚡ ស្កេន ${Math.floor(t)}/${Math.floor(duration)}s (ផ្គុំ ${batch.length}/${BATCH_SIZE} ឈុត)...`;
      if (batch.length >= BATCH_SIZE) await flushGridSheet10x();
    }
    if (!srtAbortFlag) await flushGridSheet10x();

    if (!entries.length) {
      status.textContent = "⚠️ រកមិនឃើញអក្សរទេ! សូមប្ដូរទីតាំងអក្សរទៅ «ពាក់កណ្ដាលក្រោម» ឬ «ពេញអេក្រង់»។";
      return;
    }
    status.textContent = `✅ រួចរាល់! អានបាន ${entries.length} ឃ្លា (ផ្ញើ AI តែ ${aiCalls} ដង • រំលង ${skippedFrames} ឈុតដដែល)។`;
  };

  const origOpenStudio = window.openStudioTool;
  window.openStudioTool = function (tool) {
    if (origOpenStudio) origOpenStudio(tool);
    if (tool === "srtMaker") {
      const box = document.getElementById("studioWorkspace"); if (!box) return;
      box.innerHTML = `
        <h3 class="font-bold text-purple-300">💬 បង្កើតអក្សររត់ .SRT (Grid Sheet 10x + វចនានុក្រមខ្មែរ)</h3>
        <div class="p-3 rounded-xl bg-slate-950/70 border border-purple-500/30 space-y-2.5">
          <div class="text-xs font-bold text-cyan-300">🎬 ជំហានទី ១៖ ជ្រើសវីដេអូ (ណែនាំរើសពី Files)</div>
          <div class="relative w-full py-2.5 px-3 rounded-xl bg-purple-600 text-white font-bold text-xs text-center overflow-hidden active:scale-95">
            📁 ចុចជ្រើសវីដេអូពីទូរសព្ទ (MP4 / MOV / MP3)
            <input id="srtVideoFile" type="file" onchange="onSrtVideoSelected(event)" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
          </div>
          <div id="srtPreviewWrap" class="hidden">
            <video id="srtPreviewVideo" controls muted playsinline preload="auto" class="w-full max-h-44 rounded-xl bg-black border border-slate-700"></video>
          </div>
          <div class="grid grid-cols-2 gap-1.5 text-[11px]">
            <select id="srtOcrCrop" class="px-2 py-1.5 rounded-lg input-bg text-white">
              <option value="bottom35" selected>ទីតាំង៖ បាតក្រោម (28% - ច្បាស់)</option>
              <option value="bottom50">ទីតាំង៖ ពាក់កណ្ដាលក្រោម (50%)</option>
              <option value="full">ទីតាំង៖ ពេញអេក្រង់ (100%)</option>
            </select>
            <select id="srtOcrStep" class="px-2 py-1.5 rounded-lg input-bg text-white">
              <option value="1">ស្កេន 1 វិនាទី (ច្បាស់បំផុត)</option>
              <option value="1.5" selected>ស្កេន 1.5 វិនាទី (ណែនាំ)</option>
              <option value="2">ស្កេន 2 វិនាទី (លឿន)</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button onclick="runVideoAudioToSrt()" class="py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs">🎙️ ស្ដាប់សំឡេង → SRT</button>
            <button onclick="runVideoOcrToSrt()" class="py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs">🚀 ស្កេន Grid 10x → SRT</button>
          </div>
          <div class="flex items-center justify-between gap-2">
            <div id="srtVideoStatus" class="text-[11px] text-emerald-300"></div>
            <button onclick="stopSrtJob()" class="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-300 text-[11px] font-bold shrink-0">⏹️ ឈប់</button>
          </div>
        </div>
        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <span class="text-xs font-bold text-amber-300">📝 លទ្ធផល .SRT (លោតផ្ទាល់ពេលស្កេន)</span>
            <div class="flex gap-1.5 text-xs">
              <button onclick="proofreadSrtKhmer()" class="px-2.5 py-1 rounded-lg bg-purple-600 text-white font-bold">✨ កែអក្ខរាវិរុទ្ធខ្មែរ</button>
              <button onclick="copyEditedSrt()" class="px-2.5 py-1 rounded-lg input-bg text-cyan-300 font-bold">📋 Copy</button>
              <button onclick="downloadEditedSrt()" class="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold">📥 .SRT</button>
            </div>
          </div>
          <textarea id="stSrtEditBox" rows="7" placeholder="លទ្ធផល .SRT នឹងលោតនៅទីនេះ..." class="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-xs code-font text-cyan-100 outline-none"></textarea>
        </div>
        <textarea id="stSrtSource" rows="2" placeholder="ឬបិទភ្ជាប់អត្ថបទដើម្បីបំប្លែងជា .SRT..." class="w-full p-3 rounded-xl input-bg text-xs text-white"></textarea>
        <button onclick="runStudioSrt()" class="w-full py-2.5 rounded-xl bg-purple-500 text-white font-bold text-xs">⚡ បង្កើត .SRT ពីអត្ថបទ</button>`;
    }
  };

  // Enhance Mode, Send & Render
  const origSetMode = window.setChatMode;
  window.setChatMode = function (mode) {
    if (origSetMode) origSetMode(mode);
    ["auto", "image", "think", "artifact", "grok", "research"].forEach((m) => {
      const btn = document.getElementById("modeBtn-" + m); if (!btn) return;
      btn.className = m === mode ? "px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500 text-slate-950 shrink-0" : "px-3 py-1.5 rounded-xl text-xs font-semibold input-bg text-slate-200 shrink-0";
    });
    document.getElementById("imgStyleBar")?.classList.toggle("hidden", mode !== "image");
  };

  const origSend = window.sendChatMessage;
  window.sendChatMessage = async function () {
    const input = document.getElementById("chatInput");
    if (attachedFile) {
      input.value = `${input.value.trim() || "សូមអាន សង្ខេប និងវិភាគឯកសារនេះ"}\n\n[ឯកសារ៖ ${attachedFile.name}]\n${attachedFile.content}`;
      clearAttachedFile();
    } else if (activeChatMode === "image" && selectedImgStyle && input.value.trim()) {
      input.value = `${input.value.trim()}, ${selectedImgStyle}`;
    }
    return origSend();
  };

  window.regenerateLastAi = function () {
    const s = getActiveSession(); if (!s.messages.length) return;
    if (s.messages[s.messages.length - 1].role === "ai") s.messages.pop();
    const lastUser = s.messages.pop(); if (!lastUser) return;
    document.getElementById("chatInput").value = lastUser.text || "";
    saveSessions(); renderMessages(); sendChatMessage();
  };

  window.editUserMessage = function (idx) {
    const s = getActiveSession(), msg = s.messages[idx]; if (!msg) return;
    document.getElementById("chatInput").value = msg.text || "";
    s.messages = s.messages.slice(0, idx);
    saveSessions(); renderMessages(); document.getElementById("chatInput").focus();
  };

  const origRender = window.renderMessages;
  window.renderMessages = function () {
    origRender();
    const s = getActiveSession(), container = document.getElementById("chatMessages");
    if (!s.messages.length || !container) return;
    const rows = container.children;
    s.messages.forEach((m, i) => {
      const row = rows[i]; if (!row) return;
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
