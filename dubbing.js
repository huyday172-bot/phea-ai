// PHEA AI - KHMER 4.0.0_BEST OCR + GPT-4o SPELLFIX + UNLIMITED GPT-4o AUDIO DUB
(function () {
  let dubFile = null, dubStop = false, tessWorker = null;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const toSec = (s) => { const m = s.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? +m[1]*3600 + +m[2]*60 + +m[3] + +m[4]/1000 : 0; };
  const fmtT = (t) => { const s = Math.max(0, Math.floor(t)), ms = Math.floor((t - s) * 1000); return `${String(Math.floor(s/3600)).padStart(2,"0")}:${String(Math.floor((s%3600)/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")},${String(ms).padStart(3,"0")}`; };

  const PRO_VOICES = [
    ["gpt:nova", "♾️ Nova (ស្រី — GPT-4o Unlimited)"],
    ["gpt:shimmer", "♾️ Shimmer (ស្រី ទន់ភ្លន់ — Unlimited)"],
    ["gpt:alloy", "♾️ Alloy (ស្រី ធម្មជាតិ — Unlimited)"],
    ["gpt:onyx", "♾️ Onyx (ប្រុស ធំជ្រៅ — Unlimited)"],
    ["gpt:echo", "♾️ Echo (ប្រុស ច្បាស់ — Unlimited)"],
    ["gpt:fable", "♾️ Fable (និទានរឿង — Unlimited)"],
    ["Leda", "👩 Leda (Gemini — មានកូតាប្រចាំថ្ងៃ)"],
    ["Orus", "👨 Orus (Gemini — មានកូតាប្រចាំថ្ងៃ)"]
  ];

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
    const cl = (s) => String(s || "").normalize("NFC").replace(/[^\u1780-\u17FFa-zA-Z]+/g, "").toLowerCase();
    const s1 = cl(a), s2 = cl(b);
    if (!s1 || !s2) return false;
    if (s1 === s2 || s1.includes(s2) || s2.includes(s1)) return true;
    const bg = (s) => { const m = new Set(); for (let i = 0; i < s.length - 1; i++) m.add(s.slice(i, i + 2)); return m; };
    const b1 = bg(s1), b2 = bg(s2);
    if (!b1.size || !b2.size) return false;
    let same = 0; b1.forEach((x) => { if (b2.has(x)) same++; });
    return (2 * same) / (b1.size + b2.size) >= 0.48;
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

  function getFp(src, tc, tctx) {
    tctx.drawImage(src, 0, 0, tc.width, tc.height);
    const d = tctx.getImageData(0, 0, tc.width, tc.height).data, g = new Uint8Array(tc.width * tc.height);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = (d[i]*77 + d[i+1]*150 + d[i+2]*29) >> 8;
    return g;
  }
  function diffFp(a, b) {
    if (!a || !b) return 1;
    let c = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 22) c++;
    return c / a.length;
  }
  function boostContrast(canvas, ctx) {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i]*77 + d[i+1]*150 + d[i+2]*29) >> 8;
      const v = lum > 175 ? 0 : 255;
      d[i] = d[i+1] = d[i+2] = v;
    }
    ctx.putImageData(img, 0, 0);
  }

  async function fixChunkWithSuperAi(chunkText) {
    const prompt = `You are a master Khmer linguist (Chuon Nath Khmer Dictionary). Fix EVERY Khmer OCR spelling error, missing vowels, and subscripts (ជើង) in this .SRT chunk so it is 100% grammatically accurate Khmer. Keep EVERY index and timestamp 100% UNCHANGED. Output ONLY raw .SRT:\n\n${chunkText}`;
    try {
      const r = await fetch("https://text.pollinations.ai/openai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "openai", messages: [{ role: "user", content: prompt }], temperature: 0.1 })
      });
      if (r.ok) {
        const j = await r.json();
        const txt = (j.choices?.[0]?.message?.content || "").normalize("NFC").replace(/```[a-z]*\n?/gi, "").replace(/```/g, "").trim();
        if (txt && txt.includes("-->")) return txt;
      }
    } catch (_) {}
    const res = await apiCall("/api/ai/chat", { accountId: state.user?.accountId || "", mode: "studio", message: prompt });
    if (res.user) { state.user = res.user; updateUserUI(); }
    return (res.reply || "").normalize("NFC").replace(/```[a-z]*\n?/gi, "").replace(/```/g, "").trim();
  }

  // Fetch audio ArrayBuffer from GPT-4o Audio (Unlimited) or Gemini TTS
  async function fetchTtsBuffer(text, voice) {
    if (voice.startsWith("gpt:")) {
      const vName = voice.split(":")[1] || "nova";
      const prompt = `Read this Khmer text aloud naturally and clearly, word for word, without adding any extra words: ${text}`;
      const url = `https://text.pollinations.ai/${encodeURIComponent(prompt)}?model=openai-audio&voice=${vName}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error("GPT-4o Audio Busy");
      const buf = await r.arrayBuffer();
      if (buf.byteLength < 500) throw new Error("Empty Audio");
      return buf;
    } else {
      const res = await apiCall("/api/ai/tts", { accountId: state.user?.accountId || "", text, voiceName: voice });
      if (res.user) { state.user = res.user; updateUserUI(); }
      if (!res.audioBase64) throw new Error("No Gemini Audio");
      const bin = atob(res.audioBase64), arr = new Uint8Array(bin.length);
      for (let j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
      return arr.buffer;
    }
  }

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
      vid.src = URL.createObjectURL(f); vid.load();
      vid.classList.remove("hidden");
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
      if (!tessWorker) {
        tessWorker = await window.Tesseract.createWorker("khm", 1, { langPath: "https://tessdata.projectnaptha.com/4.0.0_best" });
      }
    } catch (err) { return (st.textContent = "⚠️ " + err.message); }

    try { vid.muted = true; await vid.play(); await wait(120); vid.pause(); } catch (_) {}
    if (vid.readyState < 2) await new Promise((r) => { vid.onloadeddata = r; setTimeout(r, 4000); });
    const dur = vid.duration || 0;
    if (!dur) return (st.textContent = "⚠️ សូមចុច Play វីដេអូ ១ វិនាទី រួចសាកម្ដងទៀត!");

    const c = document.createElement("canvas"), ctx = c.getContext("2d", { willReadFrequently: true });
    const tc = document.createElement("canvas"); tc.width = 64; tc.height = 20;
    const tctx = tc.getContext("2d", { willReadFrequently: true });
    const entries = [], step = 2.5;
    let lastFp = null, skipped = 0;

    for (let t = 0.5; t < dur; t += step) {
      if (dubStop) break;
      vid.currentTime = t;
      await new Promise((r) => { const d = () => { vid.removeEventListener("seeked", d); r(); }; vid.addEventListener("seeked", d); setTimeout(d, 1500); });
      await wait(50);

      const cy = Math.floor(vid.videoHeight * 0.77), ch = vid.videoHeight - cy;
      c.width = Math.min(1400, (vid.videoWidth || 640) * 2);
      c.height = Math.floor((ch / (vid.videoWidth || 640)) * c.width) || 200;
      ctx.drawImage(vid, 0, cy, vid.videoWidth, ch, 0, 0, c.width, c.height);

      const fp = getFp(c, tc, tctx);
      if (lastFp && diffFp(fp, lastFp) < 0.045) {
        skipped++;
        if (entries.length) entries[entries.length - 1].end = Math.min(dur, t + step);
        st.textContent = `⚡ រំលងឈុតដដែល ${Math.floor(t)}/${Math.floor(dur)}s (បាន ${entries.length} ឃ្លា)...`;
        continue;
      }
      lastFp = fp;

      boostContrast(c, ctx);
      const dataUrl = c.toDataURL("image/png");
      if (prevImg) { prevImg.src = dataUrl; prevImg.classList.remove("hidden"); }
      st.textContent = `👁️ OCR Best ${Math.floor(t)}/${Math.floor(dur)}s (បាន ${entries.length} ឃ្លា)...`;

      try {
        const { data } = await tessWorker.recognize(dataUrl);
        const txt = (data.text || "").normalize("NFC").replace(/[^\u1780-\u17FF\s។!?]/g, " ").replace(/\s+/g, " ").trim();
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
    st.textContent = entries.length ? `✅ អានបាន ${entries.length} ឃ្លា (រំលង ${skipped} ឈុតដដែល)! ចុច «✨ ២. កែអក្ខរាវិរុទ្ធ»។` : "⚠️ រកមិនឃើញអក្សរទេ!";
  };

  window.dubFixKhmerSrt = async function () {
    const area = document.getElementById("dubSrtBox"), st = document.getElementById("dubStatus");
    const raw = area?.value?.trim();
    if (!raw) return showToast("មិនមានអក្សរ .SRT សម្រាប់កែទេ!");
    dubStop = false;
    const blocks = raw.replace(/\r\n/g, "\n").split(/\n\n+/).map((b) => b.trim()).filter(Boolean);
    const size = 10, total = Math.ceil(blocks.length / size), out = [...blocks];

    for (let c = 0; c < total; c++) {
      if (dubStop) break;
      const start = c * size, slice = blocks.slice(start, start + size);
      st.textContent = `🚀 GPT-4o កំពុងកែអក្ខរាវិរុទ្ធ ផ្នែក ${c+1}/${total}...`;
      for (let retry = 0; retry < 2; retry++) {
        try {
          const fixed = await fixChunkWithSuperAi(slice.join("\n\n"));
          if (fixed && fixed.includes("-->")) {
            const parts = fixed.split(/\n\n+/).map((x) => x.trim()).filter(Boolean);
            if (parts.length === slice.length) parts.forEach((p, k) => { out[start + k] = p; });
            else out.splice(start, slice.length, fixed);
            area.value = out.join("\n\n");
          }
          break;
        } catch (_) { if (retry === 0) await wait(2000); }
      }
      if (c < total - 1 && !dubStop) await wait(600);
    }
    st.textContent = "✅ កែអក្ខរាវិរុទ្ធរួចរាល់! ឥឡូវចុច «🎙️ ៣. សំឡេងពេញ»។";
  };

  window.runAutoDubSync = async function () {
    const raw = document.getElementById("dubSrtBox")?.value?.trim();
    const voice = document.getElementById("stVoiceName")?.value || "gpt:nova";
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
    const label = voice.replace("gpt:", "");

    for (let i = 0; i < blocks.length; i++) {
      if (dubStop) break;
      for (let attempt = 0; attempt < 3 && !dubStop; attempt++) {
        st.textContent = attempt === 0
          ? `🎙️ ${label} កំពុងនិយាយឃ្លា ${i+1}/${blocks.length} (បាន ${clips.length} ឃ្លា)...`
          : `⏳ ឃ្លា ${i+1} កំពុងសាកម្ដងទៀត (${attempt}/2)...`;
        try {
          const buf = await fetchTtsBuffer(blocks[i].text, voice);
          const dec = await ctx.decodeAudioData(buf);
          const ch0 = dec.getChannelData(0), ratio = dec.sampleRate / SR, len = Math.floor(ch0.length / ratio);
          const pcm = new Float32Array(len);
          for (let j = 0; j < len; j++) pcm[j] = ch0[Math.floor(j * ratio)];
          clips.push({ start: blocks[i].start, pcm });
          maxEnd = Math.max(maxEnd, blocks[i].start + len / SR + 0.5);
          break;
        } catch (err) {
          if (err.data?.needUpgrade) { dubStop = true; openVipModal(); break; }
          await wait(2500 * (attempt + 1));
        }
      }
      if (!dubStop && i < blocks.length - 1) await wait(1500);
    }
    try { await ctx.close(); } catch (_) {}

    if (!clips.length) return (st.textContent = "⚠️ មិនអាចបង្កើតសំឡេងបានទេ សូមសាកប្ដូរតួអង្គផ្សេង!");
    const timeline = new Float32Array(Math.ceil(maxEnd * SR));
    clips.forEach((c) => {
      const off = Math.floor(c.start * SR);
      for (let i = 0; i < c.pcm.length && off + i < timeline.length; i++) {
        timeline[off + i] = Math.max(-1, Math.min(1, timeline[off + i] + c.pcm[i]));
      }
    });
    const url = URL.createObjectURL(encodeWavBlob(timeline, SR));
    out.innerHTML = `<audio controls src="${url}" class="w-full"></audio><a href="${url}" download="phea-dub-${label}.wav" class="block text-center py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs mt-2">📥 ទាញយកសំឡេង Sync វីដេអូ (.WAV)</a>`;
    st.textContent = `✅ រួចរាល់! ${label} បានបញ្ចូលសំឡេង ${clips.length}/${blocks.length} ឃ្លា!`;
  };

  window.stopDubJob = () => { dubStop = true; showToast("⏹️ កំពុងឈប់..."); };

  // Also upgrade single TTS button to support GPT-4o Unlimited voices
  const origTts = window.runStudioTts;
  window.runStudioTts = async function () {
    const voice = document.getElementById("stVoiceName")?.value || "";
    if (!voice.startsWith("gpt:")) return origTts ? origTts() : null;
    const text = document.getElementById("stTtsText")?.value?.trim();
    if (!text) return showToast("សូមបញ្ចូលអត្ថបទ!");
    const out = document.getElementById("stTtsResult");
    out.innerHTML = `<div class="text-xs text-amber-300 animate-pulse">🎙️ GPT-4o (${voice.split(":")[1]}) កំពុងបង្កើតសំឡេង Unlimited...</div>`;
    try {
      const buf = await fetchTtsBuffer(text, voice);
      const url = URL.createObjectURL(new Blob([buf], { type: "audio/mpeg" }));
      out.innerHTML = `<audio controls src="${url}" class="w-full"></audio><a href="${url}" download="phea-${voice.split(":")[1]}.mp3" class="inline-block px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs mt-1">📥 ទាញយកសំឡេង (.MP3)</a>`;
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
          <h4 class="font-bold text-xs text-cyan-300">🎬 OCR Best + GPT-4o Audio Unlimited</h4>
          <div class="relative w-full py-2.5 px-3 rounded-xl bg-purple-600 text-white font-bold text-xs text-center overflow-hidden">
            📁 ជ្រើសវីដេអូ (MP4) ឬ ឯកសារ .SRT ពី Files
            <input type="file" onchange="onDubFilePick(event)" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
          </div>
          <video id="dubVid" controls muted playsinline class="hidden w-full max-h-40 rounded-xl bg-black border border-slate-700"></video>
          <img id="dubSnapImg" class="hidden w-full rounded-lg border border-amber-400/50 bg-white" />
          <div class="grid grid-cols-3 gap-1.5">
            <button onclick="dubScanVideoSrt()" class="py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-[11px]">👁️ ១. ស្កេន OCR</button>
            <button onclick="dubFixKhmerSrt()" class="py-2 rounded-xl bg-purple-500 text-white font-bold text-[11px]">✨ ២. កែអក្ខរាវិរុទ្ធ</button>
            <button onclick="runAutoDubSync()" class="py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-[11px]">🎙️ ៣. សំឡេងពេញ</button>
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
