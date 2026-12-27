// 只解读 FLV 的 onMetaData（AMF0），不把流交给播放器，也不构造任意键名的对象。
const MetaData_fields = new Map([
  ["dy_cpu_model", "🤖CPU"],
  ["dy_gpu_model", "🎮显卡"],
  ["dy_device_model", "📱设备"],
  ["dy_os_version", "🖥️系统"],
  ["z_canvas_code", "🎥场景"]
]);

function MetaData_parseScript(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const decoder = new TextDecoder();
  const fields = new Map();
  let pos = 0;
  function take(size) {
    const start = pos;
    pos += size;
    if (pos > bytes.length) throw Error("Truncated AMF0");
    return start;
  }
  function text(size = view.getUint16(take(2))) {
    const start = take(size);
    return decoder.decode(bytes.subarray(start, pos));
  }
  function value(depth) {
    if (depth > 12) throw Error("Nested AMF0");
    const type = view.getUint8(take(1));
    switch (type) {
      case 0: return view.getFloat64(take(8));
      case 1: take(1); return; // Boolean
      case 2: return text();
      case 3: // Object
      case 8: // ECMA Array 的长度仅作提示，以 ObjectEnd 为准
        if (type === 8) take(4);
        while (pos < bytes.length) {
          const key = text();
          if (!key && view.getUint8(pos) === 9) { pos++; return; }
          const item = value(depth + 1);
          if (depth || !MetaData_fields.has(key)) continue;
          const label = typeof item === "string" ? item.trim() : Number.isFinite(item) ? String(item) : "";
          if (label) fields.set(key, label.slice(0, 256));
        }
        return;
      case 5: case 6: return; // Null / Undefined
      case 7: take(2); return; // Reference
      case 10: // Strict Array
        for (let n = view.getUint32(take(4)); n > 0; n--) value(depth + 1);
        return;
      case 11: take(10); return; // Date
      case 12: return text(view.getUint32(take(4)));
      default: throw Error("Unsupported AMF0");
    }
  }
  let event = value(0);
  if (event === "@setDataFrame") event = value(0);
  if (event !== "onMetaData") return null;
  if (bytes[pos] !== 3 && bytes[pos] !== 8) throw Error("Invalid onMetaData");
  value(0);
  return fields;
}

async function MetaData_readFlv(reader) {
  // 直播流没有固定结束位置。仅缓存前 256 KiB，跨分块读取，找到脚本标签即停。
  const bytes = new Uint8Array(256 * 1024);
  const view = new DataView(bytes.buffer);
  let used = 0;
  async function need(end) {
    if (end > bytes.length) throw Error("FLV probe limit");
    while (used < end) {
      const { done, value } = await reader.read();
      if (done || !value.length) throw Error("Incomplete FLV");
      const part = value.subarray(0, bytes.length - used);
      bytes.set(part, used);
      used += part.length;
    }
  }
  await need(9);
  if (view.getUint32(0) !== 0x464c5601 || view.getUint32(5) < 9) throw Error("Invalid FLV");
  // DataOffset 后和每个 tag 后都有 4 字节的 PreviousTagSize。
  let offset = view.getUint32(5) + 4;
  while (offset + 11 <= bytes.length) {
    const start = offset + 11;
    await need(start);
    const end = start + (view.getUint32(offset) & 0xffffff);
    if (bytes[offset] === 18) {
      await need(end);
      const fields = MetaData_parseScript(bytes.subarray(start, end));
      if (fields) return fields;
    }
    offset = end + 4;
  }
  return null;
}

let MetaData_mount;
function initPkg_VideoTools_MetaData() {
  if (MetaData_mount) return MetaData_mount();

  let room = rid;
  let pending = null;
  let cached = null;
  let failed = false;
  const entry = document.createElement("li");
  entry.id = "ex-metadata";
  entry.tabIndex = 0;
  entry.setAttribute("role", "menuitem");

  function render() {
    const status = pending ? "（查询中…）" : failed ? "（点击重试）" : "（点击查询）";
    entry.textContent = cached?.size === 0 ? "当前直播流未提供配置" : "主播配置信息" + (cached ? " ▸" : status);
    entry.setAttribute("aria-busy", String(!!pending));
    if (!cached?.size) return;
    const list = document.createElement("ul");
    list.className = "metadata__wrap";
    for (const [key, label] of MetaData_fields) {
      if (!cached.has(key)) continue;
      const row = document.createElement("li");
      row.title = cached.get(key);
      row.append(label, document.createElement("br"), row.title);
      list.appendChild(row);
    }
    entry.appendChild(list);
  }

  function stop() {
    if (!pending) return;
    const { timer, controller, reader } = pending;
    pending = null;
    clearTimeout(timer);
    if (reader) {
      reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    controller.abort();
  }

  async function query(event) {
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat || event.isTrusted === false) return;
    mount();
    if (pending || cached || !entry.isConnected) return;
    const request = { controller: new AbortController() };
    function finish(fields) {
      if (pending !== request) return;
      stop();
      // 有些直播流的 onMetaData 只有音视频参数。空 Map 也是有效结果，不重复取流。
      cached = fields ?? null;
      failed = !cached;
      mount();
      render();
    }
    pending = request;
    request.timer = setTimeout(finish, 10000);
    render();
    try {
      // 取址接口没有取消句柄，可能同步、重复或超时后才回调；只认本次的第一个结果。
      if (!room) return finish();
      const { signal } = request.controller;
      const address = await new Promise(resolve => {
        signal.addEventListener("abort", () => resolve(null), { once: true });
        getRealLive_Douyu(room, true, true, "1", resolve);
      });
      if (pending !== request || rid !== room || typeof address !== "string") return finish();
      const url = new URL(address);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) return finish();
      // 现有取址函数直接拼接 rtmp_url，不保证按 is_https 返回 HTTPS。
      url.protocol = "https:";
      const response = await fetch(url.href, { signal, credentials: "omit", cache: "no-store" });
      if (pending !== request || rid !== room || !response.ok) {
        response.body?.cancel().catch(() => {});
        return finish();
      }
      request.reader = response.body.getReader();
      finish(await MetaData_readFlv(request.reader));
    } catch {
      finish();
    }
  }

  function mount() {
    if (room !== rid) {
      stop();
      room = rid;
      cached = null;
      failed = false;
      render();
    }
    const menu = document.querySelector(".menu-da2a9e");
    if (!menu) { entry.remove(); return; }
    if (entry.parentNode === menu) return;
    observer.disconnect();
    menu.querySelector("#ex-metadata")?.remove(); // 菜单可能由旧节点克隆而来
    menu.insertBefore(entry, menu.childNodes[1] || null);
    observer.observe(menu, { childList: true });
    observer.observe(menu.parentNode, { childList: true });
  }

  entry.addEventListener("click", query);
  entry.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") query(event);
  });
  // 只监听菜单及其直接父节点；整棵播放器重建时，在右键事件处理后重新定位。
  const observer = new MutationObserver(() => {
    if (!entry.isConnected || room !== rid) mount();
  });
  document.addEventListener("contextmenu", () => requestAnimationFrame(mount), true);
  window.addEventListener("pagehide", () => { stop(); render(); });
  MetaData_mount = mount;
  render();
  mount();
}
