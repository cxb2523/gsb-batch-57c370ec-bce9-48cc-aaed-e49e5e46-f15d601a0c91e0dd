// Compare-view marker memory: the marker library is a recoverable, per-A/B
// shared resource of the comparison session. Covers, against the same vscode
// stub + bundled extension the rest of the unit suite uses:
//   1. the shared URI-keyed marker map (canonical key + pre-web fsPath key);
//   2. restore on first open of a pair, with each pane's markers stamped;
//   3. re-send after a simulated webview reload (the whole bundle: two
//      layouts, shared .lyp, display prefs, both pane markers);
//   4. ✕ unload clearing both the URI and legacy fsPath keys, so reopen
//      does not restore;
//   5. a single-side file change reloads only the stale pane (reload:true,
//      which is the camera/layer-visibility-preserving path), and both stale
//      panes reload together;
//   6. a missing/corrupt/over-cap remembered marker raises a readable error,
//      drops that memory, and the panel still receives its layouts;
//   7. an interactive pick is attributed to the stamped pane and remembered;
//   8. the single-file editor keeps working against the same shared map;
// plus webview-host pane stamping/routing unit checks.
//
// Needs dist/extension.js (`npm run compile`; `npm test` runs it first).
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const {
    REPO, FIXTURES, Uri, fakePanel, memento,
    createVscodeStub, installVscodeStub, loadExtension, extensionContext,
    loadWebviewHost, until,
} = require('./vscode-stub.cjs');

const { vscode, state } = createVscodeStub({
    config: { 'liveServer.enabled': false, autoReload: false }
});
installVscodeStub(vscode);

const shared = require(REPO + '/src/shared.cjs');
const compareSrc = require(REPO + '/src/compare-provider.cjs');
const MARKER_KEY = shared.MARKER_PATHS_KEY;
const LYP_KEY = 'GDS-Lens.lastLypPath';

// ---- scratch files (never touch the committed fixtures) --------------------
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gds-lens-cmp-markers-'));
const tmpPath = (name) => path.join(TMP, name);

const layoutA = tmpPath('left-design.gds');
const layoutB = tmpPath('right-design.oas');
fs.copyFileSync(path.join(FIXTURES, 'sample_layout.gds'), layoutA);
fs.copyFileSync(path.join(FIXTURES, 'sample_layout.oas'), layoutB);

const markerA = tmpPath('A-drc.lyrdb');
fs.writeFileSync(markerA,
    fs.readFileSync(path.join(FIXTURES, 'sample.lyrdb'), 'utf8') + '\n<!-- MARKER-A-CONTENT -->\n');
const markerB = tmpPath('B-results.txt');
fs.writeFileSync(markerB,
    fs.readFileSync(path.join(FIXTURES, 'sample_calibre.txt'), 'utf8') + '\n# MARKER-B-CONTENT\n');
const markerGz = tmpPath('markers.txt.gz');
fs.writeFileSync(markerGz, zlib.gzipSync(fs.readFileSync(markerB)));
const corruptGz = tmpPath('corrupt.gz');
fs.writeFileSync(corruptGz, Buffer.concat([Buffer.from([0x1f, 0x8b, 0x08, 0x00]), Buffer.alloc(64, 0xff)]));
const missingMarker = tmpPath('does-not-exist.lyrdb');
const sharedLyp = tmpPath('shared.lyp');
fs.writeFileSync(sharedLyp, '# shared layer properties\n<!-- LYP-SHARED-CONTENT -->\n');

after(() => { fs.rmSync(TMP, { recursive: true, force: true }); });

// ---- capturing filesystem watchers ----------------------------------------
// The stub's watcher is a no-op; the single-side reload test needs to deliver
// a change event to the exact loader for a pane. Every loader created after
// this factory is installed records its watcher here; handlers are fired by
// the test with a URI the loader compares against its own watched URI.
const watchers = [];
vscode.workspace.createFileSystemWatcher = (pattern) => {
    const watcher = {
        pattern,
        changeHandlers: [],
        createHandlers: [],
        onDidChange(handler) { this.changeHandlers.push(handler); return { dispose() {} }; },
        onDidCreate(handler) { this.createHandlers.push(handler); return { dispose() {} }; },
        dispose() {},
        fireChange(uri) { this.changeHandlers.forEach((handler) => handler(uri)); },
        fireCreate(uri) { this.createHandlers.forEach((handler) => handler(uri)); },
    };
    watchers.push(watcher);
    return watcher;
};

// One extension host + one context for the whole file, mirroring a real
// activation: the workspaceState memento is the persistent marker map the
// panels share.
const ctx = extensionContext();
const ext = loadExtension();
ext.activate(ctx);
after(() => { for (const d of ctx.subscriptions) { try { d.dispose && d.dispose(); } catch { /* already gone */ } } });

// ---- helpers ---------------------------------------------------------------
const countMessages = (panel, type, extra = {}) =>
    panel.posted.filter((m) => m.type === type &&
        Object.entries(extra).every(([k, v]) => m[k] === v)).length;

async function setMarkerMap(map) {
    await ctx.workspaceState.update(MARKER_KEY, map);
}
function markerMap() {
    return ctx.workspaceState.get(MARKER_KEY) || {};
}

// Runs the compare command over the two paths (the command sorts the pair,
// and the names below sort A/left before B/right), answers the first ready,
// and waits for openCompare's sendEverything to finish -- which includes the
// per-pane marker restore.
async function openComparePair(leftPath, rightPath) {
    const before = state.createdPanels.length;
    const opening = state.commands['GDS-Lens.compareLayouts'](
        undefined, [Uri.file(leftPath), Uri.file(rightPath)]);
    await until(
        () => state.createdPanels.length > before && state.createdPanels.at(-1).listenerCount() > 0,
        { what: 'the comparison panel to start listening' });
    const panel = state.createdPanels.at(-1);
    panel.fromWebview({ command: 'ready' });
    await opening;
    return panel;
}

// The watchers rooted at a given directory (each pane's loader watches its
// own file's directory with a non-recursive '*').
function watchersIn(dir) {
    return watchers.filter((w) => w.pattern && w.pattern.base && w.pattern.base.fsPath === dir);
}

test('compare markers: memory helpers, target selection, cap path and webview host', async (t) => {
    await t.test('shared map: canonical URI key, legacy fsPath fallback, replace and clear both keys', async () => {
        const memCtx = { workspaceState: memento() };
        const aUri = Uri.file(layoutA);
        // A pre-web-port entry keyed by the native filesystem path.
        await memCtx.workspaceState.update(MARKER_KEY, { [aUri.fsPath]: markerA });
        const restoredLegacy = shared.rememberedMarkerUri(memCtx, aUri);
        assert.ok(restoredLegacy, 'legacy fsPath entry must be readable');
        assert.strictEqual(restoredLegacy.fsPath, markerA);

        // A canonical URI entry is read with priority.
        await memCtx.workspaceState.update(MARKER_KEY, {
            [aUri.toString()]: Uri.file(markerB).toString(),
            [aUri.fsPath]: markerA,
        });
        assert.strictEqual(shared.rememberedMarkerUri(memCtx, aUri).fsPath, markerB);

        // Remembering replaces both keys with exactly one canonical entry.
        await shared.rememberMarkerUri(memCtx, aUri, Uri.file(markerA));
        let map = memCtx.workspaceState.get(MARKER_KEY);
        assert.strictEqual(map[aUri.toString()], Uri.file(markerA).toString());
        assert.strictEqual(map[aUri.fsPath], undefined);
        assert.strictEqual(shared.rememberedMarkerUri(memCtx, aUri).fsPath, markerA);

        // Unload removes the canonical key and any legacy key together.
        await memCtx.workspaceState.update(MARKER_KEY, {
            [aUri.toString()]: Uri.file(markerA).toString(),
            [aUri.fsPath]: markerA,
        });
        await shared.forgetMarkerUri(memCtx, aUri);
        map = memCtx.workspaceState.get(MARKER_KEY);
        assert.strictEqual(map[aUri.toString()], undefined);
        assert.strictEqual(map[aUri.fsPath], undefined);
        assert.strictEqual(shared.rememberedMarkerUri(memCtx, aUri), null);
    });

    await t.test('chooseReloadPanes targets only stale panes; pane normalisation defaults to left', () => {
        assert.deepStrictEqual(
            compareSrc.chooseReloadPanes([{ pane: 'left', stale: false }, { pane: 'right', stale: true }])
                .map((p) => p.pane), ['right']);
        assert.deepStrictEqual(
            compareSrc.chooseReloadPanes([{ pane: 'left', stale: true }, { pane: 'right', stale: true }])
                .map((p) => p.pane), ['left', 'right']);
        // No stale pane (manual reload) re-reads both.
        assert.strictEqual(compareSrc.chooseReloadPanes([{ stale: false }, { stale: false }]).length, 2);
        assert.strictEqual(compareSrc.normalizePaneName('right'), 'right');
        assert.strictEqual(compareSrc.normalizePaneName('bogus'), 'left');
        assert.strictEqual(compareSrc.normalizePaneName(undefined), 'left');
    });

    await t.test('restorePaneMarker: none posts nothing; success stamps the pane; failure drops memory', async () => {
        const memCtx = { workspaceState: memento() };
        const posted = [];
        const noMemory = { pane: 'left', uri: Uri.file(layoutA) };
        assert.strictEqual(await compareSrc.restorePaneMarker({
            context: memCtx, pane: noMemory, post: (m) => posted.push(m),
        }), 'none');
        assert.strictEqual(posted.length, 0);

        await shared.rememberMarkerUri(memCtx, noMemory.uri, Uri.file(markerA));
        const ok = await compareSrc.restorePaneMarker({
            context: memCtx, pane: noMemory, post: (m) => posted.push(m),
        });
        assert.strictEqual(ok, 'sent');
        const loaded = posted.find((m) => m.type === 'markersLoaded');
        assert.ok(loaded, 'a markersLoaded message was posted');
        assert.strictEqual(loaded.pane, 'left');
        assert.strictEqual(loaded.name, path.basename(markerA));
        assert.ok(loaded.text.includes('MARKER-A-CONTENT'));

        // A remembered location pointing at a deleted file fails, drops the
        // entry and emits markerLoadError for the host.
        const badCtx = { workspaceState: memento() };
        const badPane = { pane: 'right', uri: Uri.file(layoutB) };
        await badCtx.workspaceState.update(MARKER_KEY, { [badPane.uri.toString()]: Uri.file(missingMarker).toString() });
        const errorsBefore = state.errors.length;
        const badPosted = [];
        const result = await compareSrc.restorePaneMarker({
            context: badCtx, pane: badPane, post: (m) => badPosted.push(m),
        });
        assert.strictEqual(result, 'failed');
        assert.strictEqual((badCtx.workspaceState.get(MARKER_KEY) || {})[badPane.uri.toString()], undefined);
        assert.ok(badPosted.some((m) => m.type === 'markerLoadError' && m.pane === 'right'));
        assert.ok(state.errors.length > errorsBefore, 'a readable error was shown');
        assert.match(state.errors.at(-1), /could not read marker database/);
    });

    await t.test('postMarkers still enforces the size cap and the gzip decode path', async () => {
        const posted = [];
        const errorsBefore = state.errors.length;
        // 4 KB of zeros gzipped; a 1 KB cap makes expansion fail too-large.
        const bigGz = tmpPath('over-cap.gz');
        fs.writeFileSync(bigGz, zlib.gzipSync(Buffer.alloc(4096, 0x61)));
        const tooLarge = await shared.postMarkers(
            (m) => posted.push(m), Uri.file(bigGz), undefined, 1024);
        assert.strictEqual(tooLarge, false);
        assert.strictEqual(posted.length, 0);
        assert.ok(state.errors.length > errorsBefore);
        assert.match(state.errors.at(-1), /marker limit/);

        // A real small gzip database decodes and is posted as text.
        const okGz = await shared.postMarkers(
            (m) => posted.push(m), Uri.file(markerGz), undefined, 64 * 1024);
        assert.strictEqual(okGz, true);
        assert.strictEqual(posted[0].type, 'markersLoaded');
        assert.ok(posted[0].text.includes('MARKER-B-CONTENT'));
        assert.strictEqual(posted[0].name, path.basename(markerGz));
    });

    await t.test('webview-host: compare pick/unload carry the blend pane; pushes route without cross-wiring', async () => {
        const compareDoc = { querySelector: (sel) => (sel === '.files' ? {} : null) };
        const w = loadWebviewHost('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', compareDoc);
        const applied = [];
        w.host.connect({ getBlend: () => 0.2, setMarkers: (name, text) => applied.push([name, text]) });

        const pending = w.host.pickMarkers();
        assert.deepStrictEqual(w.out.at(-1), { command: 'loadMarkerFile', pane: 'left' });
        w.send({ type: 'markersLoaded', pane: 'left', name: 'A-drc.lyrdb', text: 'AAA' });
        assert.deepStrictEqual(await pending, { name: 'A-drc.lyrdb', text: 'AAA' });
        // The pending pick is applied by the viewer's own pick callback, not
        // by the host's push branch.
        assert.deepStrictEqual(applied, []);

        // An unsolicited pane-stamped push (restore/reconnect) goes to the
        // single viewer overlay with its name/text intact.
        w.send({ type: 'markersLoaded', pane: 'right', name: 'B-results.txt', text: 'BBB' });
        assert.deepStrictEqual(applied, [['B-results.txt', 'BBB']]);

        // ✕ unload attributes to the marker currently in the overlay (right),
        // not to the blend side, and clears the host's attribution.
        w.host.unloadMarkers();
        assert.deepStrictEqual(w.out.at(-1), { command: 'unloadMarkerFile', pane: 'right' });

        // Blend past the midpoint attributes a fresh pick to B; the midpoint
        // tie defaults to A.
        const wB = loadWebviewHost('', compareDoc);
        wB.host.connect({ getBlend: () => 0.9 });
        wB.host.pickMarkers();
        assert.deepStrictEqual(wB.out.at(-1), { command: 'loadMarkerFile', pane: 'right' });
        const wMid = loadWebviewHost('', compareDoc);
        wMid.host.connect({ getBlend: () => 0.5 });
        wMid.host.pickMarkers();
        assert.deepStrictEqual(wMid.out.at(-1), { command: 'loadMarkerFile', pane: 'left' });

        // The single-editor page has no .files bar: commands stay unstamped,
        // and markerLoadError releases a waiting pick with null.
        const wEditor = loadWebviewHost();
        wEditor.host.connect({});
        wEditor.host.pickMarkers();
        assert.deepStrictEqual(wEditor.out.at(-1), { command: 'loadMarkerFile' });
        const editorPick = wEditor.host.pickMarkers();
        wEditor.send({ type: 'markerLoadError' });
        assert.strictEqual(await editorPick, null);
        wEditor.host.unloadMarkers();
        assert.deepStrictEqual(wEditor.out.at(-1), { command: 'unloadMarkerFile' });
    });
});

test('compare view: per-pane marker memory lifecycle through the bundled extension', async (t) => {
    await t.test('restore: A and B memories (new URI key + legacy fsPath key) arrive pane-correct', async () => {
        await setMarkerMap({
            [Uri.file(layoutA).toString()]: Uri.file(markerA).toString(),
            [Uri.file(layoutB).fsPath]: markerB,
        });
        const panel = await openComparePair(layoutA, layoutB);
        try {
            assert.strictEqual(countMessages(panel, 'markersLoaded', { pane: 'left' }), 1);
            assert.strictEqual(countMessages(panel, 'markersLoaded', { pane: 'right' }), 1);
            const left = panel.posted.find((m) => m.type === 'markersLoaded' && m.pane === 'left');
            const right = panel.posted.find((m) => m.type === 'markersLoaded' && m.pane === 'right');
            assert.strictEqual(left.name, path.basename(markerA));
            assert.ok(left.text.includes('MARKER-A-CONTENT'));
            assert.ok(!left.text.includes('MARKER-B-CONTENT'), 'A marker must not carry B text');
            assert.strictEqual(right.name, path.basename(markerB));
            assert.ok(right.text.includes('MARKER-B-CONTENT'));
            assert.ok(!right.text.includes('MARKER-A-CONTENT'), 'B marker must not carry A text');

            // The rest of the first-open bundle is present too.
            assert.deepStrictEqual(
                panel.posted.filter((m) => m.type === 'init').map((m) => m.pane).sort(),
                ['left', 'right']);
            assert.ok(panel.posted.some((m) => m.type === 'displayPrefs'));
            assert.ok(panel.posted.some((m) => m.type === 'shortcuts' && m.rows.length === 6));
            // Successful restore leaves the memories in place.
            const map = markerMap();
            assert.ok(map[Uri.file(layoutA).toString()]);
            assert.ok(map[Uri.file(layoutB).fsPath]);
        } finally {
            panel.dispose();
        }
    });

    await t.test('restore A1 shape: only A has a memory -> only the left pane gets markers', async () => {
        await setMarkerMap({ [Uri.file(layoutA).toString()]: Uri.file(markerA).toString() });
        const panel = await openComparePair(layoutA, layoutB);
        try {
            assert.strictEqual(countMessages(panel, 'markersLoaded', { pane: 'left' }), 1);
            assert.strictEqual(countMessages(panel, 'markersLoaded', { pane: 'right' }), 0);
            // No marker message without a pane either: compare markers are
            // always attributed, and B simply has no memory to send.
            assert.strictEqual(panel.posted.filter((m) => m.type === 'markersLoaded').length, 1);
            const left = panel.posted.find((m) => m.type === 'markersLoaded');
            assert.strictEqual(left.pane, 'left');
            assert.ok(left.text.includes('MARKER-A-CONTENT'));
        } finally {
            panel.dispose();
        }
    });

    await t.test('webview reload: ready again re-sends layouts, shared lyp, prefs and both pane markers', async () => {
        await setMarkerMap({
            [Uri.file(layoutA).toString()]: Uri.file(markerA).toString(),
            [Uri.file(layoutB).toString()]: Uri.file(markerB).toString(),
        });
        await ctx.globalState.update(LYP_KEY, Uri.file(sharedLyp).toString());
        const panel = await openComparePair(layoutA, layoutB);
        try {
            assert.strictEqual(countMessages(panel, 'markersLoaded', { pane: 'left' }), 1);
            assert.strictEqual(countMessages(panel, 'markersLoaded', { pane: 'right' }), 1);

            // Simulate the webview being recreated and announcing ready again.
            panel.fromWebview({ command: 'ready' });
            await until(() =>
                countMessages(panel, 'markersLoaded', { pane: 'left' }) >= 2 &&
                countMessages(panel, 'markersLoaded', { pane: 'right' }) >= 2,
                { what: 'the reconnect marker re-send' });

            // The whole payload is re-issued for the fresh page.
            assert.ok(countMessages(panel, 'displayPrefs') >= 2);
            assert.ok(countMessages(panel, 'shortcuts') >= 2);
            assert.strictEqual(countMessages(panel, 'init', { pane: 'left' }), 2);
            assert.strictEqual(countMessages(panel, 'init', { pane: 'right' }), 2);
            // A reconnect feeds a fresh page: the re-sent layout loads are not
            // reloads (camera framing is the viewer's own first frame).
            assert.ok(panel.posted.filter((m) => m.type === 'init').every((m) => !m.reload));

            const lyp = panel.posted.filter((m) => m.type === 'lypLoaded').at(-1);
            assert.ok(lyp, 'the shared .lyp is re-sent');
            assert.strictEqual(lyp.name, path.basename(sharedLyp));
            assert.ok(lyp.text.includes('LYP-SHARED-CONTENT'));
            assert.strictEqual(lyp.pane, undefined, 'the shared .lyp stays unstamped');

            // The second round keeps each marker on its own pane.
            const leftAgain = panel.posted.filter((m) => m.type === 'markersLoaded' && m.pane === 'left').at(-1);
            const rightAgain = panel.posted.filter((m) => m.type === 'markersLoaded' && m.pane === 'right').at(-1);
            assert.ok(leftAgain.text.includes('MARKER-A-CONTENT') && !leftAgain.text.includes('MARKER-B-CONTENT'));
            assert.ok(rightAgain.text.includes('MARKER-B-CONTENT') && !rightAgain.text.includes('MARKER-A-CONTENT'));
        } finally {
            panel.dispose();
            await ctx.globalState.update(LYP_KEY, undefined);
        }
    });

    await t.test('✕ unload clears canonical and legacy keys; reopening restores only the surviving side', async () => {
        const aUri = Uri.file(layoutA);
        const bUri = Uri.file(layoutB);
        // A carries both key shapes (canonical from a normal pick plus a
        // legacy fsPath entry): the ✕ must remove both. B is a healthy memory.
        await setMarkerMap({
            [aUri.toString()]: Uri.file(markerA).toString(),
            [aUri.fsPath]: markerA,
            [bUri.toString()]: Uri.file(markerB).toString(),
        });
        const panel = await openComparePair(layoutA, layoutB);
        try {
            assert.strictEqual(countMessages(panel, 'markersLoaded', { pane: 'left' }), 1);
            panel.fromWebview({ command: 'unloadMarkerFile', pane: 'left' });
            await until(() => {
                const map = markerMap();
                return map[aUri.toString()] === undefined && map[aUri.fsPath] === undefined;
            }, { what: 'both A marker keys removed by unload' });
            const map = markerMap();
            assert.strictEqual(map[aUri.toString()], undefined);
            assert.strictEqual(map[aUri.fsPath], undefined);
            assert.ok(map[bUri.toString()], 'B memory is untouched by A unload');
        } finally {
            panel.dispose();
        }

        // Reopen the same pair in a fresh panel: A has no memory now, B does.
        const reopened = await openComparePair(layoutA, layoutB);
        try {
            assert.strictEqual(countMessages(reopened, 'markersLoaded', { pane: 'left' }), 0);
            assert.strictEqual(countMessages(reopened, 'markersLoaded', { pane: 'right' }), 1);
            const right = reopened.posted.find((m) => m.type === 'markersLoaded' && m.pane === 'right');
            assert.ok(right.text.includes('MARKER-B-CONTENT'));
        } finally {
            reopened.dispose();
        }
    });

    await t.test('single-side change reloads only the stale pane with reload:true; both stale reload both', async () => {
        const changeDir = fs.mkdtempSync(path.join(TMP, 'change-'));
        const changeA = path.join(changeDir, 'A-changed.gds');
        const changeB = path.join(changeDir, 'B-unchanged.oas');
        fs.copyFileSync(layoutA, changeA);
        fs.copyFileSync(layoutB, changeB);
        await setMarkerMap({});

        const panel = await openComparePair(changeA, changeB);
        try {
            assert.strictEqual(countMessages(panel, 'init', { reload: true }), 0);
            const dirWatchers = () => watchersIn(changeDir);
            assert.strictEqual(dirWatchers().length, 2, 'one watcher per pane');

            // --- Only A changes: its watcher fires, the banner names A. ----
            const future1 = new Date(Date.now() + 120000);
            fs.utimesSync(changeA, future1, future1);
            for (const w of dirWatchers()) w.fireChange(Uri.file(changeA));
            await until(
                () => panel.posted.some((m) => m.type === 'fileChanged' && m.pane === 'left'),
                { what: 'A fileChanged banner' });
            const banner = panel.posted.find((m) => m.type === 'fileChanged' && m.pane === 'left');
            assert.ok(banner.text.includes('A-changed.gds'));
            assert.ok(!panel.posted.some((m) => m.type === 'fileChanged' && m.pane === 'right'));

            // The banner's reload request targets the stale subset.
            panel.fromWebview({ command: 'reloadFile' });
            await until(
                () => countMessages(panel, 'init', { reload: true, pane: 'left' }) >= 1,
                { what: 'A reload init' });
            await new Promise((resolve) => setTimeout(resolve, 300));
            let reloadInits = panel.posted.filter((m) => m.type === 'init' && m.reload === true);
            assert.deepStrictEqual(reloadInits.map((m) => m.pane), ['left']);

            // --- Both sides change before the next reload: both are stale. --
            const leftChangedCount = countMessages(panel, 'fileChanged', { pane: 'left' });
            const rightChangedCount = countMessages(panel, 'fileChanged', { pane: 'right' });
            const future2 = new Date(Date.now() + 240000);
            fs.utimesSync(changeA, future2, future2);
            fs.utimesSync(changeB, future2, future2);
            for (const w of dirWatchers()) {
                w.fireChange(Uri.file(changeA));
                w.fireChange(Uri.file(changeB));
            }
            await until(() =>
                countMessages(panel, 'fileChanged', { pane: 'left' }) > leftChangedCount &&
                countMessages(panel, 'fileChanged', { pane: 'right' }) > rightChangedCount,
                { what: 'both fileChanged banners' });

            const reloadBefore = countMessages(panel, 'init', { reload: true });
            panel.fromWebview({ command: 'reloadFile' });
            await until(() => countMessages(panel, 'init', { reload: true }) >= reloadBefore + 2,
                { what: 'both panes reloaded' });
            reloadInits = panel.posted.filter((m) => m.type === 'init' && m.reload === true);
            const lastTwo = reloadInits.slice(-2).map((m) => m.pane).sort();
            assert.deepStrictEqual(lastTwo, ['left', 'right']);
            // Every file-change reload asks the viewer to preserve camera and
            // layer visibility (reload:true), unlike the first feed.
            assert.ok(reloadInits.every((m) => m.reload === true));
        } finally {
            panel.dispose();
            fs.rmSync(changeDir, { recursive: true, force: true });
        }
    });

    await t.test('failed/corrupt remembered markers show errors and are discarded; layouts still load', async () => {
        const failDir = fs.mkdtempSync(path.join(TMP, 'fail-'));
        const failA = path.join(failDir, 'fail-A.gds');
        const failB = path.join(failDir, 'fail-B.oas');
        fs.copyFileSync(layoutA, failA);
        fs.copyFileSync(layoutB, failB);
        // A's memory points at a deleted file; B's at a corrupt gzip.
        await setMarkerMap({
            [Uri.file(failA).toString()]: Uri.file(missingMarker).toString(),
            [Uri.file(failB).toString()]: Uri.file(corruptGz).toString(),
        });
        const errorsBefore = state.errors.length;
        const panel = await openComparePair(failA, failB);
        try {
            const newErrors = state.errors.slice(errorsBefore);
            assert.ok(newErrors.some((m) => /could not read marker database/i.test(m) && m.includes(path.basename(missingMarker))),
                'missing marker gives a readable error: ' + newErrors.join(' | '));
            assert.ok(newErrors.some((m) => /gzipped but is corrupt/i.test(m)),
                'corrupt gzip gives a readable error: ' + newErrors.join(' | '));

            // Both stale memories were dropped (canonical keys; these are file:
            // URIs so the legacy keys are absent too).
            const map = markerMap();
            assert.strictEqual(map[Uri.file(failA).toString()], undefined);
            assert.strictEqual(map[Uri.file(failB).toString()], undefined);

            // The panel never sits on its loading state: both layout inits
            // were delivered before the marker restore ran.
            assert.strictEqual(countMessages(panel, 'init'), 2);
            assert.strictEqual(countMessages(panel, 'markersLoaded'), 0);
            assert.strictEqual(countMessages(panel, 'markerLoadError'), 2);
        } finally {
            panel.dispose();
            fs.rmSync(failDir, { recursive: true, force: true });
        }
    });

    await t.test('interactive pick is attributed to the stamped pane, remembered there and posted pane-stamped', async () => {
        await setMarkerMap({});
        const originalOpenDialog = vscode.window.showOpenDialog;
        let dialogOptions = null;
        vscode.window.showOpenDialog = async (options) => {
            dialogOptions = options;
            return [Uri.file(markerA)];
        };
        const panel = await openComparePair(layoutA, layoutB);
        try {
            // The host stamps the pick with the active blend pane; the test
            // delivers that command exactly as the host would.
            panel.fromWebview({ command: 'loadMarkerFile', pane: 'right' });
            await until(
                () => countMessages(panel, 'markersLoaded', { pane: 'right' }) >= 1,
                { what: 'pane-stamped picked markers' });

            // The dialog opened beside the attributed (right/B) layout.
            assert.ok(dialogOptions, 'showOpenDialog was called');
            assert.strictEqual(dialogOptions.defaultUri.fsPath, path.dirname(layoutB));

            // The memory is keyed by the ATTRIBUTED pane's layout URI (B),
            // regardless of which marker file was picked, and A stays empty.
            const map = markerMap();
            assert.strictEqual(map[Uri.file(layoutB).toString()], Uri.file(markerA).toString());
            assert.strictEqual(map[Uri.file(layoutA).toString()], undefined);

            const msg = panel.posted.filter((m) => m.type === 'markersLoaded').at(-1);
            assert.strictEqual(msg.pane, 'right');
            assert.strictEqual(msg.name, path.basename(markerA));
            assert.ok(msg.text.includes('MARKER-A-CONTENT'));

            // A failed pick (corrupt file) reports to the host and writes no
            // memory.
            vscode.window.showOpenDialog = async () => [Uri.file(corruptGz)];
            const errorsBefore = state.errors.length;
            panel.fromWebview({ command: 'loadMarkerFile', pane: 'left' });
            await until(
                () => countMessages(panel, 'markerLoadError', { pane: 'left' }) >= 1,
                { what: 'failed pick error release' });
            assert.ok(state.errors.length > errorsBefore);
            assert.strictEqual(markerMap()[Uri.file(layoutA).toString()], undefined);
        } finally {
            vscode.window.showOpenDialog = originalOpenDialog;
            panel.dispose();
        }
    });

    await t.test('single-file editor still restores and unloads the shared per-URI marker map', async () => {
        await setMarkerMap({ [Uri.file(layoutA).toString()]: Uri.file(markerA).toString() });
        const doc = await state.customEditorProvider.openCustomDocument(Uri.file(layoutA));
        const editor = fakePanel();
        await state.customEditorProvider.resolveCustomEditor(doc, editor);
        editor.fromWebview({ command: 'ready' });
        await until(() => editor.posted.some((m) => m.type === 'namedViews'),
            { what: 'the editor first send to finish' });

        const markers = editor.posted.filter((m) => m.type === 'markersLoaded');
        assert.strictEqual(markers.length, 1);
        // The single editor has no pane concept: its marker message is unstamped.
        assert.strictEqual(markers[0].pane, undefined);
        assert.ok(markers[0].text.includes('MARKER-A-CONTENT'));

        editor.fromWebview({ command: 'unloadMarkerFile' });
        await until(() => markerMap()[Uri.file(layoutA).toString()] === undefined,
            { what: 'editor unload to clear the shared key' });
        assert.strictEqual(markerMap()[Uri.file(layoutA).fsPath], undefined);
    });
});
