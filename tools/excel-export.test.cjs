const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../src/common.js'), 'utf8');

function fixture() {
    const calls = { reads: 0, downloads: [], errors: 0, revoked: 0, stopped: 0, timers: new Set() };
    const api = vm.createContext({
        Blob,
        GM_getResourceText(name) {
            assert.equal(name, 'douyuExXlsx');
            calls.reads++;
            return '/* mock SheetJS */';
        },
        URL: {
            createObjectURL(blob) { calls.blob = blob; return 'blob:worker'; },
            revokeObjectURL(url) { assert.equal(url, 'blob:worker'); calls.revoked++; },
        },
        Worker: class {
            constructor(url) { assert.equal(url, 'blob:worker'); calls.worker = this; }
            terminate() { calls.stopped++; }
            postMessage(rows) { calls.rows = rows; }
        },
        setTimeout(fn) { calls.timers.add(fn); return fn; },
        clearTimeout(fn) { calls.timers.delete(fn); },
        showMessage() { calls.errors++; },
        openDownloadDialog(blob, name) { calls.downloads.push({blob, name}); },
    });
    vm.runInContext(source.slice(source.indexOf('async function exportJsonToExcel'), source.indexOf('function openDownloadDialog')), api);
    calls.export = () => api.exportJsonToExcel(['昵称', '时间'], [['测试', 42]], '测试.xlsx');
    return calls;
}

test('Excel 库在导出时才读取；表头、行数据和文件名保持不变，结束即清理', async () => {
    const f = fixture();
    assert.equal(f.reads, 0);
    const done = f.export();
    assert.equal(f.reads, 1);
    const bytes = new Uint8Array([80, 75]).buffer;
    const self = { postMessage(data, transfer) {
        assert.equal(transfer[0], bytes);
        f.worker.onmessage({data});
    } };
    vm.runInNewContext(await f.blob.text(), {self, XLSX: {
        utils: {aoa_to_sheet: rows => rows},
        write(book, opts) {
            assert.deepEqual(Array.from(book.Sheets.sheet1), [['昵称', '时间'], ['测试', 42]]);
            assert.equal(opts.type, 'array');
            return bytes;
        },
    }});
    self.onmessage({data: f.rows});
    await done;
    assert.equal(f.downloads[0].name, '测试.xlsx');
    assert.equal(f.downloads[0].blob.size, 2);
    assert.equal(f.stopped, 1);
    assert.equal(f.revoked, 1);
    assert.equal(f.timers.size, 0);
});

test('Excel 导出异常和超时均释放 Worker，允许随后重试', async () => {
    const f = fixture();
    for (const fail of [() => f.worker.onerror(), () => [...f.timers][0]()]) {
        const done = f.export();
        fail();
        await done;
        assert.equal(f.timers.size, 0);
    }
    assert.deepEqual([f.stopped, f.revoked, f.errors, f.downloads.length], [2, 2, 2, 0]);
});
