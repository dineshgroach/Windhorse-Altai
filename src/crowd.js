// Keep locally selected audio on this browser. Private and file origins
// can deny persistent storage, in which case the decoded clip still works.
function recording(value) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("windhorse-crowd", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("clips");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(
        "clips",
        value === undefined ? "readonly" : "readwrite",
      );
      const clips = tx.objectStore("clips");
      const result =
        value === undefined
          ? clips.get("crowd")
          : value
            ? clips.put(value, "crowd")
            : clips.delete("crowd");
      tx.oncomplete = () => resolve(result.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}
export function crowdSelection(snd) {
  let file = null,
    stored = true;
  const loaded = recording()
    .then((data) => (file = data ?? null))
    .catch(() => {
      stored = false;
    });
  let applied = false;
  let waiting = null;
  async function prepare() {
    await loaded;
    if (waiting) await waiting;
    if (file && !applied) {
      try {
        await snd.crowdFile(file);
        applied = true;
      } catch {
        file = null;
        await recording(null).catch(() => {});
      }
    }
  }
  async function bind(container) {
    await loaded;
    const pick = container.querySelector("input");
    const status = container.querySelector("small");
    const remove = container.querySelector(".restore");
    function show() {
      remove.hidden = !file;
      status.textContent = file
        ? file.name + (stored ? "" : " · This session")
        : "Chinggis khaanii Magtaal";
      status.title = status.textContent;
    }
    async function change(next) {
      pick.disabled = remove.disabled = true;
      status.textContent = "Loading…";
      try {
        await snd.crowdFile(next);
        applied = true;
        file = next;
        stored = await recording(next).then(
          () => true,
          () => false,
        );
        show();
      } catch {
        status.textContent = "Choose a playable audio file";
      } finally {
        pick.value = "";
        pick.disabled = remove.disabled = false;
      }
    }
    pick.onchange = () => {
      if (pick.files[0]) waiting = change(pick.files[0]);
    };
    remove.onclick = () => {
      waiting = change(null);
    };
    show();
  }
  return { bind, prepare };
}
