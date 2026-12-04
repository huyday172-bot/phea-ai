// PHEA AI - PRO AUTO DUBBING V3 (LIVE PREVIEW + NO-DROP PARSER + ANTI-BUSY)
(function () {
  let dubFile = null, dubStop = false;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const toSec = (s) => { const m = s.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? +m[1]*3600 + +m[2]*60 + +m[3] + +m[4]/1000 : 0; };
  const fmtT = (t) => { const s = Math.max(0, Math.floor(t)), ms = Math.floor((t - s) * 1000); return `${String(Math.floor(s/3600)).padStart(2,"0")}:${String(Math.floor((s%3600)/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")},${String(ms).padStart(3,"0")}`; };

  async function safeApi(ep, body, st) {
    for (let i = 0; i < 4; i++) {
      try { return await apiCall(ep, body); }
      catch (e) {
        if (e.data?.needUpgrade || i === 3) throw e;
        if (st) st.textContent = `⏳ AI ណែន រង់ចាំ ${4*(i+1)} វិនាទី រួចសាកម្ដងទៀត...`;
        await wait(4000 * (i + 1));
      }
    }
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
      st.textContent = `✅ បានជ្រើស៖ ${f.name} — ចុច «១. ស្កេនអក្សរវីដេអូ»!`;
    }
  };

  window.dubScanVideoSrt = async function () {
    const vid = document.getElementById("dubVid"), st = document.getElementById("dubStatus"), prevImg = document.getElementById("dubSnapImg");
    if (!dubFile || !vid.src) return showToast("សូមជ្រើសវីដេអូពី Files ជាមុនសិន!");
    dubStop = false;
    st.textContent = "⚡ កំពុងដោះសោវីដេអូលើ iPhone...";
    try { vid.muted = true; await vid.play(); await wait(150); vid.pause(); } catch (_) {}
    if (vid.readyState < 2) await new Promise((r) => { vid.onloadeddata = r; setTimeout(r, 4000); });
    const dur = vid.duration || 0;
    if (!dur) return (st.textContent = "⚠️ សូមចុច Play វីដេអូ ១ វិនាទី រួចចុចស្កេនម្ដងទៀត!");

    const c = document.createElement("canvas"), ctx = c.getContext("2d");
    const entries = [];
    const step = 3; // 3 seconds per scan (fast & safe from rate limit)

    for (let t = 0.5; t < dur; t += step) {
      if (dubStop) break;
      vid.currentTime = t;
      await new Promise((r) => { const d = () => { vid.removeEventListener("seeked", d); r(); }; vid.addEventListener("seeked", d); setTimeout(d, 1500); });
      await wait(80);

      const cy = Math.floor(vid.videoHeight * 0.65), ch = vid.videoHeight - cy;
      c.width = Math.min(960, vid.videoWidth || 640);
      c.height = Math.floor((ch / (vid.videoWidth || 640)) * c.width) || 180;
      ctx.drawImage(vid, 0, cy, vid.videoWidth, ch, 0, 0, c.width, c.height);

      const dataUrl = c.toDataURL("image/jpeg", 0.88);
      if (prevImg) { prevImg.src = dataUrl; prevImg.classList.remove("hidden"); }
      st.textContent = `👁️ កំពុងអានវិនាទី ${Math.floor(t)}/${Math.floor(dur)}s (បាន ${entries.length} ឃ្លា)...`;

      try {
        const res = await safeApi("/api/ai/chat", {
          accountId: state.user?.accountId || "", mode: "vision",
          imageBase64: dataUrl.split(",")[1], imageMimeType: "image/jpeg",
          message: "Read ONLY the Khmer subtitle text visible in this image using accurate Chuon Nath Khmer dictionary spelling. Output ONLY the subtitle text, nothing else. If there is no subtitle, reply NONE."
        }, st);
        if (res.user) { state.user = res.user; updateUserUI(); }
        const txt = (res.reply || "").normalize("NFC").replace(/[*#`]/g, "").replace(/\n+/g, " ").trim();
        if (txt && !/^NONE$/i.test(txt) && txt.length >= 2) {
          const p = entries[entries.length - 1];
          const clean = (x) => x.replace(/[\s។.,!?]+/g, "");
          if (p && (clean(p.text) === clean(txt) || clean(p.text).slice(0, 10) === clean(txt).slice(0, 10))) {
            p.end = Math.min(dur, t + step);
            if (txt.length > p.text.length) p.text = txt;
          } else {
            entries.push({ start: t, end: Math.min(dur, t + step), text: txt });
          }
          document.getElementById("dubSrtBox").value = entries.map((e, i) => `${i+1}\n${fmtT(e.start)} --> ${fmtT(e.end)}\n${e.text}`).join("\n\n");
        }
      } catch (err) {
        st.textContent = "⚠️ " + err.message;
        if (err.data?.needUpgrade) { openVipModal(); break; }
      }
      if (!dubStop) await wait(4200); // Anti-429 safe pace
    }
    st.textContent = entries.length ? `✅ អានបាន ${entries.length} ឃ្លា! ឥឡូវចុច «២. បញ្ចូលសំឡេង Sync»។` : "⚠️ រកមិនឃើញអក្សរទេ! សូមមើលរូបខាងលើតើមានអក្សរច្បាស់ឬអត់។";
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
      st.textContent = `🎙️ ${voice} កំពុងនិយាយឃ្លាទី ${i+1}/${blocks.length}...`;
      try {
        const res = await safeApi("/api/ai/tts", { accountId: state.user?.accountId || "", text: blocks[i].text, voiceName: voice }, st);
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
        }
      } catch (err) {
        if (err.data?.needUpgrade) { openVipModal(); break; }
      }
      await wait(1200);
    }
    try { await ctx.close(); } catch (_) {}

    if (!clips.length) return (st.textContent = "⚠️ មិនអាចបង្កើតសំឡេង AI បានទេ!");
    const timeline = new Float32Array(Math.ceil(maxEnd * SR));
    clips.forEach((c) => {
      const off = Math.floor(c.start * SR);
      for (let i = 0; i < c.pcm.length && off + i < timeline.length; i++) {
        timeline[off + i] = Math.max(-1, Math.min(1, timeline[off + i] + c.pcm[i]));
      }
    });
    const url = URL.createObjectURL(encodeWavBlob(timeline, SR));
    out.innerHTML = `<audio controls src="${url}" class="w-full"></audio><a href="${url}" download="phea-dub-${voice}.wav" class="block text-center py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs mt-2">📥 ទាញយកសំឡេង Sync វីដេអូ (.WAV)</a>`;
    st.textContent = `✅ រួចរាល់! ${voice} បានបញ្ចូលសំឡេង ${clips.length} ឃ្លា ស៊ីម៉ោងវីដេអូ ១០០%!`;
  };

  window.stopDubJob = () => { dubStop = true; showToast("⏹️ កំពុងឈប់..."); };

  const origOpen = window.openStudioTool;
  window.openStudioTool = function (tool) {
    if (origOpen) origOpen(tool);
    if (tool === "khmerVoice") {
      const box = document.getElementById("studioWorkspace");
      if (!box || document.getElementById("dubSection")) return;
      box.insertAdjacentHTML("beforeend", `
        <div id="dubSection" class="mt-4 pt-4 border-t border-slate-700 space-y-2.5">
          <h4 class="font-bold text-xs text-cyan-300">🎬 បញ្ចូលសំឡេងវីដេអូអូតូ V3 (Auto-Dub Leda / Orus)</h4>
          <div class="relative w-full py-2.5 px-3 rounded-xl bg-purple-600 text-white font-bold text-xs text-center overflow-hidden">
            📁 ជ្រើសវីដេអូ (MP4) ឬ ឯកសារ .SRT ពី Files
            <input type="file" onchange="onDubFilePick(event)" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
          </div>
          <video id="dubVid" controls muted playsinline class="hidden w-full max-h-40 rounded-xl bg-black border border-slate-700"></video>
          <img id="dubSnapImg" class="hidden w-full rounded-lg border border-amber-400/50" />
          <div class="grid grid-cols-2 gap-2">
            <button onclick="dubScanVideoSrt()" class="py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs">👁️ ១. ស្កេនអក្សរវីដេអូ</button>
            <button onclick="runAutoDubSync()" class="py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs">🎙️ ២. បញ្ចូលសំឡេង Sync</button>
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
