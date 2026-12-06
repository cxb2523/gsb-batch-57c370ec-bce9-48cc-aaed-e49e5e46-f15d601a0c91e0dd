// "GDS Lens: Compare Layouts" -- two layouts in one webview panel, overlaid
// through one camera with one control panel over both.
//
// There is no sync controller here, and no second viewer for one to sync to.
// The page holds a single <gds-lens> holding two layouts (the library's two
// "slots"), so the camera, the panel, the rulers and the marker overlay are
// single-valued by construction: the two layouts cannot disagree about where
// the view is, because there is only one view. All this file does is open the
// panel and feed its two slots, which is why it is mostly the single editor's
// own loader machinery run twice.
//
// Deliberately not a CustomEditorProvider: there is no single resource this
// is "the" editor for, and VS Code has no notion of a custom editor over two
// files at once. A plain WebviewPanel plus a command is the right shape.
const vscode = require('vscode');
const {
    logger,
    baseName,
    uriFromStored,
    setAutoReload,
    postDisplayPrefs,
    saveDisplayPrefs,
    postLyp,
    postMarkers,
    buildWebviewHtml,
    createLayoutLoader,
    createReadyGate,
    postShortcuts,
    rememberedMarkerUri,
    rememberMarkerUri,
    forgetMarkerUri
} = require('./shared.cjs');

// Reused from the single editor's remembered-.lyp key: a .lyp is a styling
// choice independent of any one layout, so "the last one loaded, anywhere"
// is exactly as meaningful here as it is for a single GDS viewer, and reusing
// the key means a .lyp picked in one kind of view is remembered for the
// other too.
const LAST_LYP_PATH_KEY = 'GDS-Lens.lastLypPath';

const LAYOUT_EXTENSION_RE = /\.(gds|oas|oasis)(\.gz)?$/i;

// The two pane names the protocol uses. 'left' is slot A in the viewer and
// 'right' is slot B (see slotOf in webview-host.js); everything inbound is
// normalised through this so a missing/unknown stamp lands on A, the
// primary slot -- the same default the host applies to unstamped messages.
function normalizePaneName(pane) {
    return pane === 'right' ? 'right' : 'left';
}

// Which panes a reloadFile request should re-read. The banner is one banner
// over two files, but each loader records whether its own file reported a
// change (`pane.stale`, set by the post wrapper below), so the answer is the
// stale subset. With nothing marked stale -- a manual reload request with no
// pending change banner -- both panes are re-read, preserving the old
// "reload the comparison" behaviour. Pulled out of the message handler so
// the single-side rule is unit-testable without a filesystem watcher.
function chooseReloadPanes(panes) {
    const stale = panes.filter((pane) => pane.stale);
    return stale.length ? stale : panes;
}

// Restore one pane's remembered marker library into the shared overlay. The
// memory lives in the same per-layout URI map the single-file editor uses
// (with the legacy fsPath-key fallback). Returns:
//   'sent'   a remembered file was read and its markers posted (pane-stamped);
//   'none'   this layout has no remembered marker, so nothing is posted --
//            there is deliberately no empty markers message, and A's memory
//            can never be posted under B's pane;
//   'failed' a remembered file could not be read/decoded or was over the cap:
//            postMarkers has already shown the readable error, and the stale
//            memory is dropped here so it is not retried on every reopen.
// `post` is the panel's disposed-guarded postMessage wrapper.
async function restorePaneMarker({ context, pane, post }) {
    const savedUri = rememberedMarkerUri(context, pane.uri);
    if (!savedUri) return 'none';
    const panePost = (message) => post({ ...message, pane: pane.pane });
    const ok = await postMarkers(panePost, savedUri);
    if (ok) return 'sent';
    await forgetMarkerUri(context, pane.uri);
    // Release any marker-pick promise the webview host may be holding (the
    // restore burst has none, but the message is harmless there) and let the
    // host clear its pane attribution instead of waiting forever.
    post({ type: 'markerLoadError', pane: pane.pane });
    return 'failed';
}

class CompareViewProvider {
    constructor(context, viewerKeys) {
        this.context = context;
        // The window-wide keyboard routing (see createViewerKeys in
        // shared.cjs), which each comparison panel reports its focus to.
        this.viewerKeys = viewerKeys;
        // Open comparison panels, so the viewer-action commands and Go to
        // Coordinate can reach the active one. "Toggle Debug Tools" is not
        // wired to them; it stays scoped to single editors.
        this.panels = new Set();
    }

    // The comparison panel that is the active editor, if one is. Unlike the
    // single editor's activePanel there is no "the only one open" fallback:
    // a command run with focus elsewhere goes to a layout editor first.
    activePanel() {
        return [...this.panels].find((panel) => panel.active) || null;
    }

    // `uri`/`uris` are exactly what VS Code hands a command bound to an
    // Explorer context-menu entry invoked over a multi-selection: the
    // resource that was actually clicked, and the full current selection.
    // Both are undefined when the command runs from the palette.
    async compareLayouts(uri, uris) {
        const selected = Array.isArray(uris) && uris.length ? uris : (uri ? [uri] : []);

        if (selected.length === 0) {
            const left = await this.pickOne('Select the first layout to compare');
            if (!left) return;
            // Beside the first: two layouts being compared are usually two
            // revisions in one place, and on a remote or web host it also
            // keeps the second dialog on the filesystem the first came from.
            const right = await this.pickOne('Select the second layout to compare',
                                             vscode.Uri.joinPath(left, '..'));
            if (!right) return;
            return this.openCompare(left, right);
        }

        // The Explorer `when` clause can only gate on the clicked resource
        // looking right and *some* multi-selection being active -- there is
        // no context key for "every selected item matches" or "exactly two
        // are selected" -- so this is where a selection of the wrong shape
        // actually gets caught, rather than silently doing something odd.
        const valid = selected.filter((candidate) => LAYOUT_EXTENSION_RE.test(baseName(candidate)));
        if (valid.length !== 2 || valid.length !== selected.length) {
            vscode.window.showErrorMessage(
                'GDS Lens: select exactly two layout files (.gds/.oas/.oasis, optionally .gz) to compare.');
            return;
        }
        // Selection order isn't a contract VS Code documents, so "left" and
        // "right" are sorted for a reproducible result across repeat
        // invocations rather than left to whatever order the picker handed
        // back.
        const [left, right] = [...valid].sort((a, b) => a.toString().localeCompare(b.toString()));
        return this.openCompare(left, right);
    }

    // "GDS Lens: Compare Current Layout With..." -- the other way in, from a
    // layout you already have open rather than from a selection in the
    // Explorer. `currentUri` is the open layout: the resource VS Code hands a
    // command invoked from the editor's title menu, or (from the command
    // palette, which hands nothing) whichever viewer is focused -- see
    // GdsEditorProvider.activeLayoutUri.
    async compareWithCurrent(currentUri) {
        if (!currentUri) {
            vscode.window.showInformationMessage(
                'GDS Lens: open a layout first, or click the one you want to compare and run this again.');
            return;
        }

        const other = await this.pickOne(
            `Compare ${baseName(currentUri)} with`,
            // Beside the open file, which is also what keeps the dialog on the
            // machine that file lives on: over SSH, in a container, in a
            // Codespace or on vscode.dev, the dialog runs wherever the
            // extension host runs and browses that filesystem, so starting it
            // in the current layout's own folder is both the useful default
            // and the one that cannot silently offer a local file the
            // extension host would then fail to read.
            vscode.Uri.joinPath(currentUri, '..'));
        if (!other) return;

        if (!LAYOUT_EXTENSION_RE.test(baseName(other))) {
            vscode.window.showErrorMessage(
                'GDS Lens: pick a layout file (.gds/.oas/.oasis, optionally .gz) to compare against.');
            return;
        }

        // Order is meaningful here, unlike compareLayouts' sorted pair: the
        // layout already open is the one being compared *from*, so it is A.
        return this.openCompare(currentUri, other);
    }

    async pickOne(title, defaultUri) {
        const picked = await vscode.window.showOpenDialog({
            canSelectMany: false,
            openLabel: 'Select',
            title,
            defaultUri,
            filters: { 'GDSII / OASIS layouts': ['gds', 'oas', 'oasis', 'gz'] }
        });
        return picked && picked[0];
    }

    async openCompare(uriLeft, uriRight) {
        const panel = vscode.window.createWebviewPanel(
            'GDS-Lens.compare',
            `Compare: ${baseName(uriLeft)} ↔ ${baseName(uriRight)}`,
            vscode.ViewColumn.Active,
            {
                enableScripts: true,
                // One wasm heap holding both layouts, and one WebGL2 context,
                // are worth keeping resident across a tab hide rather than
                // reparsing both layouts on return -- same reasoning as the
                // single editor.
                retainContextWhenHidden: true,
                localResourceRoots: [this.context.extensionUri]
            }
        );

        this.panels.add(panel);
        let disposed = false;
        const disposables = [];
        panel.onDidDispose(() => {
            disposed = true;
            this.panels.delete(panel);
            for (const d of disposables) d.dispose();
        });
        disposables.push(this.viewerKeys.track(panel));

        // The shared .lyp is genuinely global to the one viewer and is sent
        // unstamped. Layout messages and marker messages carry a pane: a
        // layout has to land in the right slot, and each pane's marker
        // library is remembered under that pane's own layout URI, so a
        // marker push has to say which side it belongs to -- the webview
        // host uses it for attribution and the A/B label alignment.
        const post = (message) => {
            if (disposed) return;
            panel.webview.postMessage(message);
        };

        logger.appendLine('\n>>> Opening comparison: ' + uriLeft.toString() + ' <-> ' + uriRight.toString());

        const panes = {
            left: { pane: 'left', uri: uriLeft, name: baseName(uriLeft) },
            right: { pane: 'right', uri: uriRight, name: baseName(uriRight) }
        };
        for (const paneName of Object.keys(panes)) {
            const info = panes[paneName];
            info.loader = createLayoutLoader({
                uri: info.uri,
                // Every layout message (init/loadError/fileChanged) carries
                // which pane it's about, so webview-host.js can route it to
                // the right slot of the one viewer -- 'left' is slot A and
                // 'right' is slot B.
                //
                // 'fileChanged' is also noted here, because the viewer's
                // reload banner is one banner over two files and says nothing
                // about which of them changed when it asks to be reloaded.
                // Remembering it on this side is what lets the answer be "the
                // ones that actually changed" rather than "both, to be safe".
                post: (message) => {
                    if (message.type === 'fileChanged') {
                        info.stale = true;
                        message = {
                            ...message,
                            text: `A newer version of ${info.name} is on disk.`
                        };
                    }
                    if (message.type === 'init') info.stale = false;
                    post({ ...message, name: info.name, pane: paneName });
                },
                logPrefix: `[${paneName}] `
            });
            disposables.push({ dispose: () => info.loader.dispose() });
        }

        // Everything the panel holds, in one function because a webview that
        // reloaded comes back holding none of it and asks for the lot again
        // (see createReadyGate): display preferences and shortcuts first,
        // then both layouts, the shared remembered .lyp, and finally each
        // pane's own remembered marker library. The same function serves
        // the first open and every reconnect, so the recovery story cannot
        // drift between them.
        const sendEverything = async () => {
            postDisplayPrefs(this.context, post);
            postShortcuts(this.context, post, { compare: true });
            const [okLeft, okRight] = await Promise.all([
                panes.left.loader.sendLayout(false),
                panes.right.loader.sendLayout(false)
            ]);
            if (!okLeft && !okRight) return;  // both failed; errors already shown

            // Re-apply the globally remembered .lyp, exactly as the single editor
            // does: one viewer, one .lyp, and it styles both layouts because it is
            // about how layers are drawn rather than about which layout they are
            // in.
            const savedLypUri = uriFromStored(this.context.globalState.get(LAST_LYP_PATH_KEY));
            if (savedLypUri && !(await postLyp(post, savedLypUri))) {
                await this.context.globalState.update(LAST_LYP_PATH_KEY, undefined);
            }

            // Re-apply each layout's own remembered marker database, keyed by
            // that pane's layout URI in the shared marker map. Only a pane
            // with a readable memory is sent; a missing entry posts nothing,
            // and every marker message is stamped with its own pane, so A's
            // database can never be applied to B. A read/decode failure drops
            // that pane's memory (inside restorePaneMarker) after the readable
            // error from postMarkers. Sequential rather than parallel so the
            // left-then-right order is deterministic on the single overlay.
            for (const pane of [panes.left, panes.right]) {
                await restorePaneMarker({ context: this.context, pane, post });
            }
        };

        // Listening before the HTML is assigned, which is what starts the page
        // loading: the 'ready' it posts back is dropped if nothing is listening
        // yet, and the layouts are not sent until it arrives. See
        // createReadyGate -- the reason this view needs it even more than the
        // single editor does is that it has two layouts to lose, not one.
        const ready = createReadyGate({ webview: panel.webview, onReconnect: sendEverything });
        disposables.push(ready);

        panel.webview.onDidReceiveMessage(async (message) => {
            if (message.command === 'reloadFile') {
                // One viewer, one reload banner, two files behind it. Reload
                // whichever of them reported a change -- which this side
                // already knows (see the post wrapper above) and
                // chooseReloadPanes turns into the target list. A reload uses
                // sendLayout(true), so the viewer keeps the shared camera and
                // layer visibility; only the bytes of the stale side(s) are
                // re-read.
                const targets = chooseReloadPanes(Object.values(panes));
                await Promise.all(targets.map((pane) => pane.loader.sendLayout(true)));
                return;
            }
            if (message.command === 'saveDisplay') {
                await saveDisplayPrefs(this.context, message.prefs);
                return;
            }
            if (message.command === 'gotoResult') {
                // Go to Coordinate's answer, as in the single editor.
                if (!message.ok) {
                    vscode.window.setStatusBarMessage(
                        `GDS Lens: (${message.x}, ${message.y}) µm is outside the layouts`, 5000);
                }
                return;
            }
            if (message.command === 'setAutoReload') {
                await setAutoReload(!!message.value);
                return;
            }
            if (message.command === 'loadLypFile') {
                const fileUri = await vscode.window.showOpenDialog({
                    canSelectMany: false,
                    openLabel: 'Load Layer Properties',
                    defaultUri: vscode.Uri.joinPath(uriLeft, '..'),
                    filters: { 'Layer Properties': ['lyp'] }
                });
                if (fileUri && fileUri[0]) {
                    await this.context.globalState.update(LAST_LYP_PATH_KEY, fileUri[0].toString());
                    await postLyp(post, fileUri[0]);
                }
            } else if (message.command === 'unloadLypFile') {
                await this.context.globalState.update(LAST_LYP_PATH_KEY, undefined);
            } else if (message.command === 'loadMarkerFile') {
                // The viewer has one Markers row and one shared overlay, so the
                // webview host stamps the pick with the pane the user is
                // currently on (the blend side; see webview-host.js). Default
                // to A/left for an unstamped message. The picked database is
                // remembered under THAT pane's layout URI in the same map the
                // single editor uses, so the next time this pair opens each
                // side restores its own marker library. The dialog opens next
                // to the attributed pane's layout rather than always A's.
                const pane = panes[normalizePaneName(message.pane)];
                const fileUri = await vscode.window.showOpenDialog({
                    canSelectMany: false,
                    openLabel: 'Load Marker Database',
                    defaultUri: vscode.Uri.joinPath(pane.uri, '..'),
                    filters: {
                        'Marker databases': ['lyrdb', 'rdb', 'rve', 'results', 'db', 'ascii', 'txt', 'gz'],
                        'All files': ['*']
                    }
                });
                if (fileUri && fileUri[0]) {
                    const panePost = (markerMessage) => post({ ...markerMessage, pane: pane.pane });
                    // Read/decode through the shared size-cap + gzip path
                    // first: only a database that actually loads is worth
                    // remembering, and the markersLoaded answer also resolves
                    // the host's outstanding pick promise.
                    const ok = await postMarkers(panePost, fileUri[0]);
                    if (ok) {
                        await rememberMarkerUri(this.context, pane.uri, fileUri[0]);
                    } else {
                        // postMarkers already showed the readable error; tell
                        // the host the pick failed so its promise settles with
                        // null instead of leaving the marker action pending.
                        post({ type: 'markerLoadError', pane: pane.pane });
                    }
                }
            } else if (message.command === 'unloadMarkerFile') {
                // The marker chip's ✕ clears the overlay inside the viewer
                // itself and asks the host to forget. Forget the attributed
                // pane's memory, deleting both the canonical URI key and the
                // legacy fsPath key so an old entry cannot come back on the
                // next open.
                const pane = panes[normalizePaneName(message.pane)];
                await forgetMarkerUri(this.context, pane.uri);
            }
        });

        try {
            panel.webview.html = await buildWebviewHtml({
                webview: panel.webview,
                extensionUri: this.context.extensionUri,
                htmlName: 'compare.html'
            });
        } catch (err) {
            logger.appendLine('[FATAL CRASH ERROR] compare panel HTML: ' + err.stack);
            vscode.window.showErrorMessage('GDS Lens: could not open comparison view: ' + err.message);
            panel.dispose();
            return;
        }

        // Nothing is sent until the page says it can hear it. Safe to await
        // here, unlike in the single editor: this panel is created by
        // createWebviewPanel and mounted on VS Code's own account, so nothing
        // about the page loading is waiting on this command's promise. The
        // panel is free to be closed while we wait.
        await ready.wait();
        if (disposed) return;
        await sendEverything();
    }
}

module.exports = { CompareViewProvider, normalizePaneName, chooseReloadPanes, restorePaneMarker };
