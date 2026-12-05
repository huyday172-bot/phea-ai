// PHEA AI - CLEAN KHMER OCR + SMART SPELLFIX + RELIABLE AUTO-DUB
(function () {
  let dubFile = null, dubStop = false, tessWorker = null;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const toSec = (s) => { const m = s.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? +m[1]*3600 + +m[2]*60 + +m[3] + +m[4]/1000 : 0; };
  const fmtT = (t) => { const s = Math.max(0, Math.floor(t)), ms = Math.floor((t - s) * 1000); return `${String(Math.floor(s/3600)).padStart(2,"0")}:${String(Math.floor((s%3600)/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")},${String(ms).padStart(3,"0")}`; };

  const PRO_VOICES = [
    ["Leda", "👩 Leda (ស្រី — និទានរឿងទន់ភ្លន់)"],
    ["Aoede", "👩 Aoede (ស្រី — កក់ក្ដៅ ធម្មជាតិ)"],
    ["Kore", "👩 Kore (ស្រី — ច្បាស់លាស់ ម៉ឺងម៉ាត់)"],
    ["Orus", "👨 Orus (ប្រុស — និទានរឿងជ្រៅ ច្បាស់)"],
    ["Puck", "👨 Puck (ប្រុស — វ័យក្មេង រស់រវើក)"],
    ["Charon", "👨 Charon (ប្រុស — សំឡេងធំ ចាស់ទុំ)"]
  ];

  // Clean common Khmer OCR garbage & typos instantly on-device
  function cleanKhmerOcrText(raw) {
    let t = String(raw || "").normalize("NFC")
      .replace(/[^\u1780-\u17FF\s។!?]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    // Remove leading short garbage tokens (1-2 chars repeated like "កក ន ទំ")
    t = t.replace(/^(?:[\u1780-\u17FF]{1,2}\s+){2,}/g, "");
    // Fix very common Khmer OCR misreads
    const fixes = [
      [/រលស់/g, "របស់"], [/រស់/g, "របស់"], [/ចាប់រដើម/g, "ចាប់ផ្ដើម"],
      [/លែខ/g, "លេង"], [/លែ\s/g, "លេង "], [/កំរង់ចាំ/g, "កុំរង់ចាំ"],
      [/ភូមិតច/g, "ភូមិតូច"], [/ភមិតច/g, "ភូមិតូច"], [/កុងភូមិ/g, "ក្នុងភូមិ"],
      [/ទូរស័ព្ទរលស់/g, "ទូរស័ព្ទរបស់"]
    ];
    fixes.forEach(([re, rep]) => { t = t.replace(re, rep); });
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

      const cy = Math.floor(vid.videoHeight * 0.78), ch = vid.videoHeight - cy;
      c.width = Math.min(1400, (vid.videoWidth || 640) * 2);
      c.height = Math.floor((ch / (vid.videoWidth || 640)) * c.width) || 180;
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
    st.textContent = entries.length ? `✅ អានបាន ${entries.length} ឃ្លា! ចុច «✨ ២. កែអក្ខរាវិរុទ្ធ» ឬ «📋 Copy កែក្នុង Gemini»។` : "⚠️ រកមិនឃើញអក្សរទេ!";
  };

  window.copySrtForExternalAi = function () {
    const raw = document.getElementById("dubSrtBox")?.value?.trim();
    if (!raw) return showToast("មិនមានអក្សរ .SRT ទេ!");
    const prompt = `សូមជួយលុបអក្សររញ៉េរញ៉ៃ និងកែអក្ខរាវិរុទ្ធខ្មែរក្នុងឯកសារ .SRT នេះឱ្យត្រូវ ១០០% តាមវចនានុក្រមខ្មែរ (រក្សាលេខរៀង និងម៉ោងទុកដដែលទាំងអស់ ហើយផ្ញើមកវិញតែកូដ .SRT សុទ្ធ)៖\n\n${raw}`;
    navigator.clipboard.writeText(prompt);
    showToast("📋 បាន Copy! យកទៅ Paste ក្នុង Gemini រួច Paste លទ្ធផលចូលប្រអប់នេះវិញ។");
  };

  window.dubFixKhmerSrt = async function () {
    const area = document.getElementById("dubSrtBox"), st = document.getElementById("dubStatus");
    const raw = area?.value?.trim();
    if (!raw) return showToast("មិនមានអក្សរ .SRT សម្រាប់កែទេ!");
    dubStop = false;
    const blocks = raw.replace(/\r\n/g, "\n").split(/\n\n+/).map((b) => b.trim()).filter(Boolean);
    const size = 8, total = Math.ceil(blocks.length / size), out = [...blocks];
    let okCount = 0;

    for (let c = 0; c < total; c++) {
      if (dubStop) break;
      const start = c * size, slice = blocks.slice(start, start + size);
      st.textContent = `✨ កំពុងកែអក្ខរាវិរុទ្ធ ផ្នែក ${c+1}/${total}...`;
      try {
        const res = await apiCall("/api/ai/chat", {
          accountId: state.user?.accountId || "", mode: "studio",
          message: `You are a master Khmer linguist (Chuon Nath Dictionary). Remove all OCR garbage text and fix EVERY Khmer spelling error in this .SRT chunk. Keep EVERY index and timestamp 100% UNCHANGED. Output ONLY raw .SRT:\n\n${slice.join("\n\n")}`
        });
        if (res.user) { state.user = res.user; updateUserUI(); }
        const fixed = (res.reply || "").normalize("NFC").replace(/```[a-z]*\n?/gi, "").replace(/```/g, "").trim();
        if (fixed && fixed.includes("-->")) {
          const parts = fixed.split(/\n\n+/).map((x) => x.trim()).filter(Boolean);
          if (parts.length === slice.length) parts.forEach((p, k) => { out[start + k] = p; });
          else out.splice(start, slice.length, fixed);
          area.value = out.join("\n\n");
          okCount++;
        }
      } catch (err) {
        st.textContent = `⚠️ Server ជាប់ណែននៅផ្នែក ${c+1}/${total}! សូមចុច «📋 Copy កែក្នុង Gemini» ជំនួសវិញ (លឿន និងត្រូវ ១០០%)។`;
        return;
      }
      if (c < total - 1 && !dubStop) await wait(2000);
    }
    st.textContent = okCount === total
      ? "✅ កែអក្ខរាវិរុទ្ធរួចរាល់ ១០០%! ឥឡូវចុច «🎙️ ៣. សំឡេងពេញ»។"
      : `⚠️ កែបានតែ ${okCount}/${total} ផ្នែក។ សូមចុច «📋 Copy កែក្នុង Gemini» ដើម្បីកែឱ្យស្អាត ១០០%។`;
  };

  window.runAutoDubSync = async function () {
    const raw = document.getElementById("dubSrtBox")?.value?.trim();
    const voice = document.getElementById("stVoiceName")?.value || "Leda";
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

    for (let i = 0; i < blocks.length; i++) {
      if (dubStop) break;
      let ok = false;
      for (let attempt = 0; attempt < 2 && !dubStop; attempt++) {
        st.textContent = `🎙️ ${voice} កំពុងនិយាយឃ្លា ${i+1}/${blocks.length} (បាន ${clips.length} ឃ្លា)...`;
        try {
          const res = await apiCall("/api/ai/tts", { accountId: state.user?.accountId || "", text: blocks[i].text, voiceName: voice });
          if (res.user) { state.user = res.user; updateUserUI(); }
          if (res.audioBase64) {
            const bin = atob(res.audioBase64), arr = new Uint8Array(bin.length);
            for (let j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
            const dec = await ctx.decodeAudioData(arr.buffer);
            const ch0 = dec.getChannelData(0), ratio = dec.sampleRate / SR, len = Math.floor(ch0.length / ratio);
            const pcm = new Float32Array(len);
            for (let j = 0; j < len; j++) pcm[j] = ch0[Math.floor(j * ratio)];
            clips.push({ start: blocks[i].start, pcm });
            maxEnd = Math.max(maxEnd, blocks[i].start + len / SR + 0.5);
            ok = true; break;
          }
        } catch (err) {
          if (err.data?.needUpgrade) { dubStop = true; openVipModal(); break; }
          if (attempt === 0) { st.textContent = `⏳ ឃ្លា ${i+1} ជាប់ណែន រង់ចាំ ៤ វិនាទី...`; await wait(4000); }
        }
      }
      if (!ok) {
        st.textContent = `⚠️ កូតា Gemini TTS លើ Server ពេញហើយ (ជាប់នៅឃ្លា ${i+1})! ត្រូវបើក Pay-as-you-go លើ Google AI Studio ដើម្បីលែងជាប់ណែន។`;
        break;
      }
      if (!dubStop && i < blocks.length - 1) await wait(2000);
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
    out.innerHTML = `<audio controls src="${url}" class="w-full"></audio><a href="${url}" download="phea-dub-${voice}.wav" class="block text-center py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs mt-2">📥 ទាញយកសំឡេង Sync វីដេអូ (.WAV)</a>`;
    if (clips.length === blocks.length) st.textContent = `✅ រួចរាល់ ១០០%! ${voice} បានបញ្ចូលសំឡេងគ្រប់ ${clips.length} ឃ្លា!`;
  };

  window.stopDubJob = () => { dubStop = true; showToast("⏹️ កំពុងឈប់..."); };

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
          <h4 class="font-bold text-xs text-cyan-300">🎬 Clean OCR + Auto-Dub (Leda / Orus)</h4>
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
          <button onclick="copySrtForExternalAi()" class="w-full py-1.5 rounded-xl input-bg text-cyan-300 font-bold text-[11px]">📋 Copy ទៅកែអក្ខរាវិរុទ្ធ ១០០% ក្នុង Gemini (បើ Server ណែន)</button>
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
