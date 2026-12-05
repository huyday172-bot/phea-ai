// PHEA AI - 0.5s SYNC OCR + FAST 3X UNLIMITED TTS (EDGE/GOOGLE FALLBACK)
(function () {
  const EDGE_TTS_URL = "https://phea-edge-tts.huyday172.workers.dev";
  let dubFile = null, dubStop = false, tessWorker = null;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const toSec = (s) => { const m = s.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? +m[1]*3600 + +m[2]*60 + +m[3] + +m[4]/1000 : 0; };
  const fmtT = (t) => { const s = Math.max(0, Math.floor(t)), ms = Math.floor((Math.max(0, t) - s) * 1000); return `${String(Math.floor(s/3600)).padStart(2,"0")}:${String(Math.floor((s%3600)/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")},${String(ms).padStart(3,"0")}`; };

  const PRO_VOICES = [
    ["km-KH-SreymomNeural", "♾️ ស្រីមុំ (Sreymom — Unlimited x3)"],
    ["km-KH-PisethNeural", "♾️ ពិសិដ្ឋ (Piseth — Unlimited x3)"],
    ["Leda", "👩 Leda (Gemini — និទានរឿងទន់ភ្លន់)"],
    ["Orus", "👨 Orus (Gemini — និទានរឿងជ្រៅ ច្បាស់)"]
  ];

  function cleanKhmerOcrText(raw) {
    let t = String(raw || "").normalize("NFC").replace(/[^\u1780-\u17FF\s។!?]/g, " ").replace(/\s+/g, " ").trim();
    t = t.replace(/^(?:[\u1780-\u17FF]{1,2}\s+){2,}/g, "");
    [[/រលស់/g, "របស់"], [/ចាប់រដើម/g, "ចាប់ផ្ដើម"], [/លែខ/g, "លេង"], [/កំរង់ចាំ/g, "កុំរង់ចាំ"], [/ភូមិតច/g, "ភូមិតូច"], [/កុងភូមិ/g, "ក្នុងភូមិ"]].forEach(([re, rep]) => { t = t.replace(re, rep); });
    return t.trim();
  }

  function loadTess() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      s.onload = res; s.onerror = () => rej(new Error("មិនអាចទាញម៉ាស៊ីន OCR បានទេ"));
      document.head.appendChild(s);
    });
  }

  function isSameSub(a, b) {
    const cl = (s) => String(s || "").normalize("NFC").replace(/[^\u1780-\u17FF]+/g, "");
    const s1 = cl(a), s2 = cl(b);
    if (!s1 || !s2) return false;
    if (s1 === s2 || s1.includes(s2) || s2.includes(s1)) return true;
    const bg = (s) => { const m = new Set(); for (let i = 0; i < s.length - 1; i++) m.add(s.slice(i, i + 2)); return m; };
    const b1 = bg(s1), b2 = bg(s2);
    if (!b1.size || !b2.size) return false;
    let same = 0; b1.forEach((x) => { if (b2.has(x)) same++; });
    return (2 * same) / (b1.size + b2.size) >= 0.45;
  }

  function encodeWavBlob(samples, sr = 24000) {
    const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); ws(8, "WAVE"); ws(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    ws(36, "data"); v.setUint32(40, samples.length * 2, true);
    for (let i = 0, off = 44; i < samples.length; i++, off += 2) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buf], { type: "audio/wav" });
  }

  function getTextMaskFp(src, tc, tctx) {
    tctx.drawImage(src, 0, 0, tc.width, tc.height);
    const d = tctx.getImageData(0, 0, tc.width, tc.height).data, g = new Uint8Array(tc.width * tc.height);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = ((d[i]*77 + d[i+1]*150 + d[i+2]*29) >> 8) > 180 ? 1 : 0;
    return g;
  }
  function diffMask(a, b) {
    if (!a || !b) return 1;
    let c = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) c++;
    return c / a.length;
  }
  function boostContrast(canvas, ctx) {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = ((d[i]*77 + d[i+1]*150 + d[i+2]*29) >> 8) > 175 ? 0 : 255;
      d[i] = d[i+1] = d[i+2] = v;
    }
    ctx.putImageData(img, 0, 0);
  }

  async function fetchVoiceBuffer(text, voice) {
    if (voice.startsWith("km-KH-")) {
      const r = await fetch(EDGE_TTS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice })
      });
      if (!r.ok) {
        const errTxt = await r.text().catch(() => "");
        throw new Error(`HTTP ${r.status} ${errTxt.slice(0, 60)}`);
      }
      return await r.arrayBuffer();
    } else {
      const res = await apiCall("/api/ai/tts", { accountId: state.user?.accountId || "", text, voiceName: voice });
      if (res.user) { state.user = res.user; updateUserUI(); }
      if (!res.audioBase64) throw new Error("Gemini Quota Full");
      const bin = atob(res.audioBase64), arr = new Uint8Array(bin.length);
      for (let j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
      return arr.buffer;
    }
  }

  window.shiftDubSrtTime = function (deltaSec) {
    const area = document.getElementById("dubSrtBox"), raw = area?.value?.trim();
    if (!raw) return showToast("មិនមានអក្សរ .SRT ទេ!");
    area.value = raw.replace(/(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/g, (_, a, b) =>
      `${fmtT(Math.max(0, toSec(a) + deltaSec))} --> ${fmtT(Math.max(0.2, toSec(b) + deltaSec))}`
    );
    showToast(`⏱️ រំកិលម៉ោង ${deltaSec > 0 ? "+" : ""}${deltaSec}s!`);
  };

  window.onDubFilePick = function (e) {
    const f = e.target.files?.[0]; if (!f) return;
    dubFile = f;
    const st = document.getElementById("dubStatus");
    if (/\.srt$/i.test(f.name)) {
      const r = new FileReader();
      r.onload = (ev) => { document.getElementById("dubSrtBox").value = ev.target.result; st.textContent = `✅ បញ្ចូល .SRT (${f.name}) រួចរាល់!`; };
      r.readAsText(f);
    } else {
      const vid = document.getElementById("dubVid");
      if (vid.src && vid.src.startsWith("blob:")) URL.revokeObjectURL(vid.src);
      vid.src = URL.createObjectURL(f); vid.load(); vid.classList.remove("hidden");
      st.textContent = `✅ បានជ្រើស៖ ${f.name} — ចុច «១. ស្កេន OCR»!`;
    }
  };

  window.dubScanVideoSrt = async function () {
    const vid = document.getElementById("dubVid"), st = document.getElementById("dubStatus"), prevImg = document.getElementById("dubSnapImg");
    if (!dubFile || !vid.src) return showToast("សូមជ្រើសវីដេអូពី Files ជាមុនសិន!");
    dubStop = false;
    try {
      st.textContent = "⏳ កំពុងបើកម៉ាស៊ីន Khmer OCR 4.0.0_best...";
      await loadTess();
      if (!tessWorker) tessWorker = await window.Tesseract.createWorker("khm", 1, { langPath: "https://tessdata.projectnaptha.com/4.0.0_best" });
    } catch (err) { return (st.textContent = "⚠️ " + err.message); }

    try { vid.muted = true; await vid.play(); await wait(120); vid.pause(); } catch (_) {}
    if (vid.readyState < 2) await new Promise((r) => { vid.onloadeddata = r; setTimeout(r, 4000); });
    const dur = vid.duration || 0;
    if (!dur) return (st.textContent = "⚠️ សូមចុច Play វីដេអូ ១ វិនាទី រួចសាកម្ដងទៀត!");

    const c = document.createElement("canvas"), ctx = c.getContext("2d", { willReadFrequently: true });
    const tc = document.createElement("canvas"); tc.width = 80; tc.height = 24;
    const tctx = tc.getContext("2d", { willReadFrequently: true });
    const entries = [], step = 0.5;
    let lastMask = null, skipped = 0;

    for (let t = 0.2; t < dur; t += step) {
      if (dubStop) break;
      vid.currentTime = t;
      await new Promise((r) => { const d = () => { vid.removeEventListener("seeked", d); r(); }; vid.addEventListener("seeked", d); setTimeout(d, 1200); });
      await wait(35);

      const cy = Math.floor(vid.videoHeight * 0.78), ch = vid.videoHeight - cy;
      c.width = Math.min(1280, (vid.videoWidth || 640) * 2);
      c.height = Math.floor((ch / (vid.videoWidth || 640)) * c.width) || 180;
      ctx.drawImage(vid, 0, cy, vid.videoWidth, ch, 0, 0, c.width, c.height);

      const mask = getTextMaskFp(c, tc, tctx);
      if (lastMask && diffMask(mask, lastMask) < 0.025) {
        skipped++;
        if (entries.length) entries[entries.length - 1].end = Math.min(dur, t + step);
        if (skipped % 4 === 0) st.textContent = `⚡ តាមដានម៉ោង ${fmtT(t).slice(3, 8)} / ${fmtT(dur).slice(3, 8)} (បាន ${entries.length} ឃ្លា)...`;
        continue;
      }
      lastMask = mask;

      boostContrast(c, ctx);
      const dataUrl = c.toDataURL("image/png");
      if (prevImg) { prevImg.src = dataUrl; prevImg.classList.remove("hidden"); }
      st.textContent = `👁️ អានអក្សរនៅ ${fmtT(t).slice(3, 8)} (បាន ${entries.length} ឃ្លា)...`;

      try {
        const { data } = await tessWorker.recognize(dataUrl);
        const txt = cleanKhmerOcrText(data.text);
        if (txt.length >= 4) {
          const p = entries[entries.length - 1];
          if (p && isSameSub(p.text, txt)) {
            p.end = Math.min(dur, t + step);
            if (txt.length > p.text.length) p.text = txt;
          } else {
            if (p && p.end > t) p.end = t;
            entries.push({ start: t, end: Math.min(dur, t + step), text: txt });
          }
          document.getElementById("dubSrtBox").value = entries.map((e, i) => `${i+1}\n${fmtT(e.start)} --> ${fmtT(e.end)}\n${e.text}`).join("\n\n");
        }
      } catch (_) {}
    }
    st.textContent = entries.length ? `✅ អានបាន ${entries.length} ឃ្លា! ចុច «🎙️ ៣. សំឡេងពេញ»។` : "⚠️ រកមិនឃើញអក្សរទេ!";
  };

  window.copySrtForExternalAi = function () {
    const raw = document.getElementById("dubSrtBox")?.value?.trim();
    if (!raw) return showToast("មិនមានអក្សរ .SRT ទេ!");
    navigator.clipboard.writeText(`សូមជួយលុបអក្សររញ៉េរញ៉ៃ និងកែអក្ខរាវិរុទ្ធខ្មែរក្នុងឯកសារ .SRT នេះឱ្យត្រូវ ១០០% តាមវចនានុក្រមខ្មែរ (រក្សាលេខរៀង និងម៉ោងទុកដដែលទាំងអស់ ហើយផ្ញើមកវិញតែកូដ .SRT សុទ្ធ)៖\n\n${raw}`);
    showToast("📋 បាន Copy! យកទៅ Paste ក្នុង Gemini ដើម្បីកែ ១០០%។");
  };

  window.dubFixKhmerSrt = async function () {
    const area = document.getElementById("dubSrtBox"), st = document.getElementById("dubStatus");
    const raw = area?.value?.trim();
    if (!raw) return showToast("មិនមានអក្សរ .SRT សម្រាប់កែទេ!");
    dubStop = false;
    const blocks = raw.replace(/\r\n/g, "\n").split(/\n\n+/).map((b) => b.trim()).filter(Boolean);
    const size = 8, total = Math.ceil(blocks.length / size), out = [...blocks];
    for (let c = 0; c < total; c++) {
      if (dubStop) break;
      const start = c * size, slice = blocks.slice(start, start + size);
      st.textContent = `✨ កំពុងកែអក្ខរាវិរុទ្ធ ផ្នែក ${c+1}/${total}...`;
      try {
        const res = await apiCall("/api/ai/chat", {
          accountId: state.user?.accountId || "", mode: "studio",
          message: `Remove OCR garbage and fix Khmer spelling (Chuon Nath Dictionary). Keep EVERY index and timestamp 100% UNCHANGED. Output ONLY raw .SRT:\n\n${slice.join("\n\n")}`
        });
        if (res.user) { state.user = res.user; updateUserUI(); }
        const fixed = (res.reply || "").normalize("NFC").replace(/```[a-z]*\n?/gi, "").replace(/```/g, "").trim();
        if (fixed.includes("-->")) {
          const parts = fixed.split(/\n\n+/).map((x) => x.trim()).filter(Boolean);
          if (parts.length === slice.length) parts.forEach((p, k) => { out[start + k] = p; });
          else out.splice(start, slice.length, fixed);
          area.value = out.join("\n\n");
        }
      } catch (_) {
        st.textContent = `⚠️ Server ណែន! សូមចុច «📋 Copy កែ» យកទៅកែក្នុង Gemini ជំនួស។`;
        return;
      }
      if (c < total - 1 && !dubStop) await wait(1800);
    }
    st.textContent = "✅ កែអក្ខរាវិរុទ្ធរួចរាល់!";
  };

  // FAST 3X PARALLEL FOR UNLIMITED TTS + INSTANT ERROR REPORTING
  window.runAutoDubSync = async function () {
    const raw = document.getElementById("dubSrtBox")?.value?.trim();
    const voice = document.getElementById("stVoiceName")?.value || "km-KH-SreymomNeural";
    const st = document.getElementById("dubStatus"), out = document.getElementById("dubAudioOut");
    if (!raw) return showToast("សូមស្កេនវីដេអូ ឬបញ្ចូល .SRT ជាមុនសិន!");
    const blocks = raw.replace(/\r\n/g, "\n").split(/\n\n+/).map((b) => {
      const l = b.split("\n").map((x) => x.trim()).filter(Boolean);
      const ti = l.findIndex((x) => x.includes("-->"));
      if (ti < 0) return null;
      const [a, z] = l[ti].split("-->").map((x) => toSec(x));
      return { start: a, end: z, text: l.slice(ti + 1).join(" ") };
    }).filter((x) => x && x.text);
    if (!blocks.length) return showToast("ទម្រង់ .SRT មិនត្រឹមត្រូវ!");

    dubStop = false;
    const SR = 24000, AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const clips = []; let maxEnd = blocks[blocks.length - 1].end + 2;
    const isEdge = voice.startsWith("km-KH-");
    const vLabel = voice.includes("Sreymom") ? "ស្រីមុំ" : voice.includes("Piseth") ? "ពិសិដ្ឋ" : voice;
    const step = isEdge ? 3 : 1;
    let lastErr = "", failStreak = 0;

    for (let i = 0; i < blocks.length; i += step) {
      if (dubStop) break;
      const batch = blocks.slice(i, i + step);
      st.textContent = `🚀 ${vLabel} កំពុងបង្កើតឃ្លា ${Math.min(i + step, blocks.length)}/${blocks.length} (បាន ${clips.length} ឃ្លា)...`;
      let batchOk = 0;
      await Promise.all(batch.map(async (blk) => {
        try {
          const buf = await fetchVoiceBuffer(blk.text, voice);
          const dec = await ctx.decodeAudioData(buf);
          const ch0 = dec.getChannelData(0), ratio = dec.sampleRate / SR, len = Math.floor(ch0.length / ratio);
          const pcm = new Float32Array(len);
          for (let j = 0; j < len; j++) pcm[j] = ch0[Math.floor(j * ratio)];
          clips.push({ start: blk.start, pcm });
          maxEnd = Math.max(maxEnd, blk.start + len / SR + 0.5);
          batchOk++;
        } catch (err) {
          lastErr = err.message;
          if (err.data?.needUpgrade) { dubStop = true; openVipModal(); }
        }
      }));
      if (batchOk === 0) {
        failStreak++;
        if (failStreak >= 2) {
          st.textContent = `⚠️ បរាជ័យ៖ ${lastErr || "Server មិនឆ្លើយតប"} (សូមពិនិត្យថាបាន Deploy phea-edge-tts ថ្មីរួចឬនៅ)`;
          break;
        }
      } else failStreak = 0;
      if (!dubStop && i + step < blocks.length) await wait(isEdge ? 150 : 1800);
    }
    try { await ctx.close(); } catch (_) {}

    if (!clips.length) return;
    const timeline = new Float32Array(Math.ceil(maxEnd * SR));
    clips.forEach((c) => {
      const off = Math.floor(c.start * SR);
      for (let i = 0; i < c.pcm.length && off + i < timeline.length; i++) {
        timeline[off + i] = Math.max(-1, Math.min(1, timeline[off + i] + c.pcm[i]));
      }
    });
    const url = URL.createObjectURL(encodeWavBlob(timeline, SR));
    out.innerHTML = `<audio controls src="${url}" class="w-full"></audio><a href="${url}" download="phea-dub-${vLabel}.wav" class="block text-center py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs mt-2">📥 ទាញយកសំឡេង Sync វីដេអូ (.WAV)</a>`;
    st.textContent = `✅ រួចរាល់! ${vLabel} បានបង្កើតសំឡេង ${clips.length}/${blocks.length} ឃ្លា!`;
  };

  window.stopDubJob = () => { dubStop = true; showToast("⏹️ កំពុងឈប់..."); };

  const origTts = window.runStudioTts;
  window.runStudioTts = async function () {
    const voice = document.getElementById("stVoiceName")?.value || "";
    if (!voice.startsWith("km-KH-")) return origTts ? origTts() : null;
    const text = document.getElementById("stTtsText")?.value?.trim();
    if (!text) return showToast("សូមបញ្ចូលអត្ថបទ!");
    const out = document.getElementById("stTtsResult");
    out.innerHTML = `<div class="text-xs text-amber-300 animate-pulse">🎙️ កំពុងបង្កើតសំឡេង Unlimited...</div>`;
    try {
      const buf = await fetchVoiceBuffer(text, voice);
      const url = URL.createObjectURL(new Blob([buf], { type: "audio/mpeg" }));
      out.innerHTML = `<audio controls src="${url}" class="w-full"></audio><a href="${url}" download="phea-voice.mp3" class="inline-block px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs mt-1">📥 ទាញយកសំឡេង (.MP3)</a>`;
    } catch (err) { out.innerHTML = `<div class="text-xs text-red-400">⚠️ ${err.message}</div>`; }
  };

  const origOpen = window.openStudioTool;
  window.openStudioTool = function (tool) {
    if (origOpen) origOpen(tool);
    if (tool === "khmerVoice") {
      const sel = document.getElementById("stVoiceName");
      if (sel) sel.innerHTML = PRO_VOICES.map(([v, label]) => `<option value="${v}">${label}</option>`).join("");

      const box = document.getElementById("studioWorkspace");
      if (!box || document.getElementById("dubSection")) return;
      box.insertAdjacentHTML("beforeend", `
        <div id="dubSection" class="mt-4 pt-4 border-t border-slate-700 space-y-2.5">
          <h4 class="font-bold text-xs text-cyan-300">🎬 0.5s Sync OCR + សំឡេង Unlimited x3</h4>
          <div class="relative w-full py-2.5 px-3 rounded-xl bg-purple-600 text-white font-bold text-xs text-center overflow-hidden">
            📁 ជ្រើសវីដេអូ (MP4) ឬ ឯកសារ .SRT ពី Files
            <input type="file" onchange="onDubFilePick(event)" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
          </div>
          <video id="dubVid" controls muted playsinline class="hidden w-full max-h-40 rounded-xl bg-black border border-slate-700"></video>
          <img id="dubSnapImg" class="hidden w-full rounded-lg border border-amber-400/50 bg-white" />
          <div class="grid grid-cols-3 gap-1.5">
            <button onclick="dubScanVideoSrt()" class="py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-[11px]">👁️ ១. ស្កេន OCR</button>
            <button onclick="dubFixKhmerSrt()" class="py-2 rounded-xl bg-purple-500 text-white font-bold text-[11px]">✨ ២. កែអក្ខរាវិរុទ្ធ</button>
            <button onclick="runAutoDubSync()" class="py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-[11px]">🎙️ ៣. សំឡេង x3</button>
          </div>
          <div class="grid grid-cols-3 gap-1.5 text-[11px]">
            <button onclick="shiftDubSrtTime(-0.5)" class="py-1.5 rounded-xl input-bg text-amber-300 font-bold">⏪ -0.5s</button>
            <button onclick="shiftDubSrtTime(0.5)" class="py-1.5 rounded-xl input-bg text-amber-300 font-bold">⏩ +0.5s</button>
            <button onclick="copySrtForExternalAi()" class="py-1.5 rounded-xl input-bg text-cyan-300 font-bold">📋 Copy កែ</button>
          </div>
          <div class="flex items-center justify-between gap-2">
            <div id="dubStatus" class="text-[11px] text-emerald-300"></div>
            <button onclick="stopDubJob()" class="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-300 text-[11px] font-bold">⏹️ ឈប់</button>
          </div>
          <textarea id="dubSrtBox" rows="5" placeholder="អក្សរ .SRT នឹងលោតនៅទីនេះ..." class="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs code-font text-cyan-100"></textarea>
          <div id="dubAudioOut"></div>
        </div>`);
    }
  };
})();
