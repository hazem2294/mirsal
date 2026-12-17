// مِرسال: بيحفظ الملف في مكان ثابت (Downloads/fb-saved/fb-saved.csv) ويكتب فوق القديم.
// بيرد «اتحفظ» بس لما التحميل يخلص فعلًا (complete)، مش أول ما يبدأ.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg || msg.type !== "save-csv") return;
  let done = false;
  const finish = (r) => { if (!done) { done = true; reply(r); } };
  try {
    const bytes = new TextEncoder().encode(msg.csv);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    chrome.downloads.download(
      {
        url: "data:text/csv;base64," + btoa(bin),
        filename: "fb-saved/fb-saved.csv",
        conflictAction: "overwrite",
        saveAs: false,
      },
      (id) => {
        if (chrome.runtime.lastError || !id) {
          finish({ ok: false, error: chrome.runtime.lastError?.message || "download failed" });
          return;
        }
        const timer = setTimeout(() => {
          chrome.downloads.onChanged.removeListener(watch);
          finish({ ok: false, error: "timeout" });
        }, 20000);
        const watch = (d) => {
          if (d.id !== id || !d.state) return;
          if (d.state.current === "complete" || d.state.current === "interrupted") {
            clearTimeout(timer);
            chrome.downloads.onChanged.removeListener(watch);
            finish(d.state.current === "complete" ? { ok: true } : { ok: false, error: d.error?.current || "interrupted" });
          }
        };
        chrome.downloads.onChanged.addListener(watch);
        // لو خلص قبل ما نسمع (ملف صغير)
        chrome.downloads.search({ id }, (r) => {
          const s = r && r[0] && r[0].state;
          if (s === "complete" || s === "interrupted") watch({ id, state: { current: s }, error: { current: r[0].error } });
        });
      }
    );
  } catch (e) {
    finish({ ok: false, error: String(e && e.message || e) });
  }
  return true; // الرد هيوصل بعدين
});
