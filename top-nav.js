(function () {
    'use strict';

    const PAGES = [
        { file: 'index.html', short: '🐸 Daily', label: '🐸 Daily' },
        { file: 'habits.html', short: 'Habits', label: '🟩 Habits' },
        { file: 'workouts.html', short: 'Workouts', label: '🏋️ Workouts & Climb' },
        { file: 'interval.html', short: 'Timers', label: '⏱️ Interval Timers' },
        { file: 'breathing.html', short: 'Breathing', label: '🌬️ Breathing' },
        { file: 'mileage.html', short: 'Mileage', label: '🚗 Mileage' },
        { file: 'flashcards.html', short: 'Flashcards', label: '🗂️ Flashcards & Notes' },
        { file: 'data.html', short: 'Data', label: '💾 Data & Backups' }
    ];

    const VALID_FILES = new Set(PAGES.map(p => p.file));
    const PAGE_MAP = new Map(PAGES.map(p => [p.file, p]));
    const LAST_PAGE_KEY = 'frog_last_page';
    const SESSION_KEY = 'frog_nav_session_active';
    const HIDDEN_KEY = 'frog_topnav_hidden';
    const ORDER_KEY = 'frog_nav_order';

    function normalizePageOrder(files) {
        const result = [];
        const seen = new Set();
        if (Array.isArray(files)) {
            files.forEach(file => {
                if (typeof file === 'string' && PAGE_MAP.has(file) && !seen.has(file)) {
                    seen.add(file);
                    result.push(file);
                }
            });
        }
        PAGES.forEach(p => {
            if (!seen.has(p.file)) {
                seen.add(p.file);
                result.push(p.file);
            }
        });
        return result;
    }

    function getOrderedPages() {
        try {
            const raw = localStorage.getItem(ORDER_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                return normalizePageOrder(parsed).map(file => PAGE_MAP.get(file));
            }
        } catch (e) {}
        return PAGES.slice();
    }

    function savePageOrder(files) {
        try {
            localStorage.setItem(ORDER_KEY, JSON.stringify(normalizePageOrder(files)));
        } catch (e) {}
    }

    function getCurrentFile() {
        const seg = (window.location.pathname || '').split('/').pop();
        if (!seg || seg === '') return 'index.html';
        return VALID_FILES.has(seg) ? seg : 'index.html';
    }

    const currentFile = getCurrentFile();

    // --- Remember Last Page on Fresh App Launch ---
    (function handleLastPageResume() {
        try {
            const params = new URLSearchParams(window.location.search || '');
            const forceHome = params.get('home') === '1';
            const isSameOriginNav = Boolean(document.referrer && document.referrer.startsWith(window.location.origin));
            const sessionActive = sessionStorage.getItem(SESSION_KEY) === '1';

            if (currentFile === 'index.html' && !sessionActive && !isSameOriginNav && !forceHome) {
                const savedPage = localStorage.getItem(LAST_PAGE_KEY);
                if (savedPage && savedPage !== 'index.html' && VALID_FILES.has(savedPage)) {
                    sessionStorage.setItem(SESSION_KEY, '1');
                    window.location.replace(savedPage);
                    return;
                }
            }

            sessionStorage.setItem(SESSION_KEY, '1');
            localStorage.setItem(LAST_PAGE_KEY, currentFile);
        } catch (e) {}
    })();

    function injectTopNav() {
        if (!document.body || document.getElementById('frogAdaptiveNavStyles')) return;

        const style = document.createElement('style');
        style.id = 'frogAdaptiveNavStyles';
        style.textContent = `
            /* Desktop Option A: Slim Collapsible Top Bar (> 768px) */
            #frogDesktopBarWrap {
                position: fixed; top: 0; left: 0; width: 100%; z-index: 3500;
                background: rgba(14, 14, 17, 0.94); backdrop-filter: blur(10px);
                -webkit-backdrop-filter: blur(10px);
                border-bottom: 1px solid #27272a;
                transition: transform 0.22s ease, opacity 0.2s ease;
                display: flex; justify-content: center;
            }
            #frogDesktopBarWrap.is-hidden {
                display: none;
            }
            .fdn-inner {
                width: 100%; padding: 8px 116px;
                display: flex; align-items: center; justify-content: center;
            }
            .fdn-links {
                display: flex; align-items: center; justify-content: center; gap: 6px;
                flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; width: 100%;
            }
            .fdn-links::-webkit-scrollbar { display: none; }
            .fdn-link {
                text-decoration: none; color: #a1a1aa; font-size: 0.72rem; font-weight: 700;
                text-transform: uppercase; letter-spacing: 0.9px; padding: 7px 12px;
                border-radius: 999px; border: 1px solid transparent; transition: 0.16s;
                white-space: nowrap; display: inline-flex; align-items: center; gap: 5px;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                user-select: none; -webkit-user-select: none;
            }
            .fdn-link:hover { color: #fff; background: #18181b; border-color: #3f3f46; }
            .fdn-link.active {
                color: #fff; background: rgba(59, 130, 246, 0.18); border-color: #3b82f6; opacity: 0.75;
            }
            #frogDesktopBarWrap.is-scrolled .fdn-link.active {
                opacity: 0.35;
            }
            .fdn-link.active:hover,
            #frogDesktopBarWrap.is-scrolled .fdn-link.active:hover {
                color: #fff; background: rgba(59, 130, 246, 0.18); border-color: #3b82f6; opacity: 0.9;
            }
            .fdn-link.is-dragging {
                opacity: 0.2 !important; border: 1px dashed #60a5fa !important; cursor: grabbing;
            }
            .fdn-hide-btn {
                position: absolute; right: 16px; top: 50%; transform: translateY(-50%);
                width: 34px; height: 34px; border: none; background: transparent;
                color: #71717a; cursor: pointer; font-size: 0.8rem;
                display: inline-flex; align-items: center; justify-content: center;
                transition: color 0.16s, transform 0.16s; padding: 0;
            }
            .fdn-hide-btn:hover { color: #fff; transform: translateY(calc(-50% - 1px)); }

            /* Far-Left Desktop Sync Indicator */
            #frogDesktopSyncBtn {
                position: absolute; left: 16px; top: 50%; transform: translateY(-50%);
                background: transparent; border: 1px solid transparent; border-radius: 999px;
                padding: 5px 10px; display: inline-flex; align-items: center; gap: 7px;
                color: #a1a1aa; font-size: 0.7rem; font-weight: 700; letter-spacing: 0.6px;
                text-transform: uppercase; cursor: pointer; transition: 0.16s;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            }
            #frogDesktopSyncBtn:hover, #frogDesktopSyncBtn.open {
                color: #fff; background: #18181b; border-color: #3f3f46;
            }
            .fsync-dot {
                width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0;
                background: #facc15; transition: background 0.2s, box-shadow 0.2s;
            }
            .fsync-dot.state-synced { background: #22c55e; box-shadow: 0 0 8px rgba(34, 197, 94, 0.55); }
            .fsync-dot.state-syncing, .fsync-dot.state-connecting {
                background: #facc15; animation: frogSyncPulse 1.3s ease-in-out infinite;
            }
            .fsync-dot.state-offline, .fsync-dot.state-paused { background: #71717a; }
            .fsync-dot.state-auth_required { background: #f59e0b; box-shadow: 0 0 8px rgba(245, 158, 11, 0.7); }
            .fsync-dot.state-error { background: #ef4444; box-shadow: 0 0 8px rgba(239, 68, 68, 0.55); }
            @keyframes frogSyncPulse {
                0%, 100% { opacity: 1; transform: scale(1); }
                50% { opacity: 0.45; transform: scale(0.85); }
            }

            #frogSyncPopover {
                position: fixed; top: 52px; left: 16px; width: 272px; z-index: 3650;
                background: rgba(24, 24, 27, 0.98); border: 1px solid #3f3f46;
                border-radius: 14px; padding: 14px; display: none; flex-direction: column; gap: 11px;
                box-shadow: 0 18px 44px rgba(0, 0, 0, 0.78); color: #fafafa;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                text-align: left;
            }
            #frogSyncPopover.open { display: flex; }
            .fsp-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
            .fsp-status-wrap { display: flex; align-items: center; gap: 8px; font-size: 0.82rem; font-weight: 800; }
            .fsp-time { font-size: 0.68rem; color: #71717a; font-family: monospace; }
            .fsp-size-box {
                background: #111; border: 1px solid #27272a; border-radius: 10px;
                padding: 9px 10px; display: flex; flex-direction: column; gap: 6px;
            }
            .fsp-size-top { display: flex; justify-content: space-between; align-items: center; font-size: 0.72rem; color: #a1a1aa; }
            .fsp-size-val { color: #fafafa; font-weight: 700; font-family: monospace; }
            .fsp-bar-track { width: 100%; height: 6px; background: #27272a; border-radius: 999px; overflow: hidden; }
            .fsp-bar-fill { height: 100%; width: 0%; background: #22c55e; border-radius: 999px; transition: width 0.25s, background 0.25s; }
            .fsp-toggle-row { display: flex; justify-content: space-between; align-items: center; font-size: 0.78rem; color: #d4d4d8; font-weight: 600; }
            .fsp-switch-btn {
                padding: 4px 11px; border-radius: 999px; font-size: 0.68rem; font-weight: 800;
                text-transform: uppercase; letter-spacing: 0.7px; cursor: pointer;
                border: 1px solid #3f3f46; background: #18181b; color: #a1a1aa; transition: 0.16s;
            }
            .fsp-switch-btn.on { background: rgba(34, 197, 94, 0.16); border-color: #22c55e; color: #22c55e; }
            .fsp-actions { display: flex; gap: 8px; }
            .fsp-btn {
                flex: 1; padding: 7px 10px; border-radius: 8px; font-size: 0.7rem; font-weight: 700;
                text-transform: uppercase; letter-spacing: 0.6px; cursor: pointer; text-align: center;
                text-decoration: none; border: 1px solid #3f3f46; background: #111; color: #e4e4e7;
                transition: 0.16s;
            }
            .fsp-btn:hover { border-color: #3b82f6; color: #fff; background: #18181b; }
            .fsp-btn-primary { border-color: rgba(59, 130, 246, 0.5); color: #60a5fa; }
            .fsp-auth-row {
                display: flex; justify-content: space-between; align-items: center; gap: 8px;
                padding-top: 8px; border-top: 1px solid #27272a; font-size: 0.72rem;
            }
            .fsp-auth-email {
                color: #a1a1aa; font-family: monospace; white-space: nowrap;
                overflow: hidden; text-overflow: ellipsis; max-width: 165px;
            }
            .fsp-auth-email.signed-in { color: #86efac; }
            .fsp-auth-email.locked { color: #fcd34d; }
            .fsp-switch-btn.warn { border-color: rgba(245, 158, 11, 0.65); color: #fcd34d; background: rgba(245, 158, 11, 0.14); }

            #frogDesktopPullTab {
                position: fixed; top: 6px; left: 50%; transform: translateX(-50%);
                z-index: 3500; background: rgba(24, 24, 27, 0.88); border: 1px solid #27272a;
                color: #a1a1aa; padding: 5px 14px; border-radius: 999px; font-size: 0.66rem;
                font-weight: 800; letter-spacing: 1px; text-transform: uppercase;
                cursor: pointer; opacity: 0.42; transition: 0.2s; display: none;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            }
            #frogDesktopPullTab.show { display: inline-flex; align-items: center; gap: 5px; }
            #frogDesktopPullTab:hover { opacity: 1; color: #fff; border-color: #3b82f6; }

            body.frog-has-desktop-bar { padding-top: 66px !important; }
            body.focus-mode #frogDesktopBarWrap,
            body.focus-mode #frogDesktopPullTab,
            body.focus-mode #frogMobileMenuBtn { opacity: 0.15; }

            /* Mobile Option B: Minimal Corner Menu (<= 768px) */
            #frogMobileMenuBtn {
                position: fixed; top: 12px; left: 12px; z-index: 3600;
                width: 44px; height: 44px; border-radius: 12px;
                background: transparent; border: none; color: #e4e4e7;
                font-size: 1.3rem; font-weight: 800; cursor: pointer;
                display: none; align-items: center; justify-content: center;
                box-shadow: none; opacity: 1; transition: color 0.18s, opacity 0.2s ease; padding: 0;
            }
            #frogMobileMenuBtn.is-scrolled {
                opacity: 0.35;
            }
            #frogMobileMenuBtn[data-sync="synced"] {
                color: #e4e4e7;
            }
            #frogMobileMenuBtn[data-sync="syncing"],
            #frogMobileMenuBtn[data-sync="connecting"] {
                color: #22c55e;
            }
            #frogMobileMenuBtn[data-sync="syncing"] #frogMobileMenuIcon,
            #frogMobileMenuBtn[data-sync="connecting"] #frogMobileMenuIcon {
                animation: frogSyncPulse 1.3s ease-in-out infinite;
            }
            #frogMobileMenuBtn[data-sync="offline"],
            #frogMobileMenuBtn[data-sync="error"] {
                color: #ef4444;
            }
            #frogMobileMenuBtn[data-sync="paused"] {
                color: #71717a;
            }
            #frogMobileMenuBtn[data-sync="auth_required"] {
                color: #f59e0b;
            }
            #frogMobileMenuBtn:hover {
                background: transparent; border: none;
            }
            #frogMobileMenuBtn[data-sync="synced"]:hover {
                color: #fff;
            }
            #frogMobileMenuBtn.open {
                background: transparent; border: none; opacity: 1;
            }
            #frogMobileMenuBtn[data-sync="synced"].open {
                color: #fff;
            }
            #frogMobileMenuBackdrop {
                position: fixed; inset: 0; z-index: 3590; background: rgba(0, 0, 0, 0.45);
                display: none;
            }
            #frogMobileMenuBackdrop.open { display: block; }
            #frogMobileMenuPanel {
                position: fixed; top: 64px; left: 12px; z-index: 3600;
                width: 224px; max-width: calc(100vw - 24px);
                background: rgba(24, 24, 27, 0.98); border: 1px solid #3f3f46;
                border-radius: 14px; padding: 8px; display: none; flex-direction: column; gap: 4px;
                box-shadow: 0 18px 46px rgba(0, 0, 0, 0.82);
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            }
            #frogMobileMenuPanel.open { display: flex; }
            #frogMobileLinks {
                display: flex; flex-direction: column; gap: 4px;
            }
            .fmn-item {
                text-decoration: none; color: #d4d4d8; padding: 11px 12px; min-height: 44px;
                border-radius: 10px; font-size: 0.86rem; font-weight: 700;
                display: flex; align-items: center; gap: 10px; transition: 0.15s;
            }
            .fmn-item:hover { background: #27272a; color: #fff; }
            .fmn-item.active { background: rgba(59, 130, 246, 0.18); color: #60a5fa; }
            #frogMobileSyncRow {
                margin-top: 4px; padding: 10px; border-top: 1px solid #27272a;
                display: flex; flex-direction: column; gap: 7px; font-size: 0.72rem; color: #a1a1aa;
            }
            .fmn-sync-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
            .fmn-sync-label { display: flex; align-items: center; gap: 6px; font-weight: 700; color: #e4e4e7; }

            @media (max-width: 768px) {
                #frogDesktopBarWrap, #frogDesktopPullTab, #frogSyncPopover { display: none !important; }
                body, body.frog-has-desktop-bar { padding-top: 66px !important; }
                #frogMobileMenuBtn { display: inline-flex; }
            }
        `;
        document.head.appendChild(style);

        // Desktop Bar (Option A)
        const barWrap = document.createElement('nav');
        barWrap.id = 'frogDesktopBarWrap';
        barWrap.setAttribute('aria-label', 'App navigation');
        barWrap.innerHTML = `
            <button type="button" id="frogDesktopSyncBtn" title="Live Cloud Sync Status" aria-label="Live Cloud Sync Status">
                <span id="frogDesktopSyncDot" class="fsync-dot state-connecting"></span>
                <span id="frogDesktopSyncText">Live</span>
            </button>
            <div class="fdn-inner">
                <div class="fdn-links" id="frogDesktopLinks"></div>
            </div>
            <button type="button" id="frogDesktopHideBtn" class="fdn-hide-btn" title="Hide Top Bar" aria-label="Hide Top Bar">▲</button>
        `;

        const syncPopover = document.createElement('div');
        syncPopover.id = 'frogSyncPopover';
        syncPopover.setAttribute('role', 'dialog');
        syncPopover.setAttribute('aria-label', 'Live Sync Details');
        syncPopover.innerHTML = `
            <div class="fsp-head">
                <div class="fsp-status-wrap">
                    <span id="fspDot" class="fsync-dot state-connecting"></span>
                    <span id="fspLabel">Connecting...</span>
                </div>
                <span class="fsp-time" id="fspTime">--</span>
            </div>
            <div class="fsp-size-box">
                <div class="fsp-size-top">
                    <span>Cloud Size</span>
                    <span class="fsp-size-val" id="fspSizeVal">-- / 1,024 KB</span>
                </div>
                <div class="fsp-bar-track"><div class="fsp-bar-fill" id="fspBarFill"></div></div>
            </div>
            <div class="fsp-toggle-row">
                <span>Live Auto-Sync</span>
                <button type="button" id="fspToggleBtn" class="fsp-switch-btn on">On</button>
            </div>
            <div class="fsp-actions">
                <button type="button" id="fspSyncNowBtn" class="fsp-btn fsp-btn-primary">Sync Now</button>
                <a href="data.html" class="fsp-btn">Cloud Saves →</a>
            </div>
            <div class="fsp-auth-row">
                <span id="fspAuthText" class="fsp-auth-email">Checking account...</span>
                <button type="button" id="fspAuthBtn" class="fsp-switch-btn">Sign In</button>
            </div>
        `;

        const pullTab = document.createElement('button');
        pullTab.type = 'button';
        pullTab.id = 'frogDesktopPullTab';
        pullTab.title = 'Show Top Bar';
        pullTab.innerHTML = '▼ Nav';

        // Mobile Corner Menu (Option B)
        const mobBtn = document.createElement('button');
        mobBtn.type = 'button';
        mobBtn.id = 'frogMobileMenuBtn';
        mobBtn.dataset.sync = 'connecting';
        mobBtn.title = 'Navigation Menu';
        mobBtn.setAttribute('aria-label', 'Open Navigation Menu');
        mobBtn.setAttribute('aria-expanded', 'false');
        mobBtn.innerHTML = `<span id="frogMobileMenuIcon">☰</span>`;

        const mobBackdrop = document.createElement('div');
        mobBackdrop.id = 'frogMobileMenuBackdrop';

        const mobPanel = document.createElement('nav');
        mobPanel.id = 'frogMobileMenuPanel';
        mobPanel.setAttribute('aria-label', 'Mobile navigation');
        mobPanel.innerHTML = `<div id="frogMobileLinks"></div>` + `
            <div id="frogMobileSyncRow">
                <div class="fmn-sync-top">
                    <span class="fmn-sync-label"><span id="fmnSyncDot" class="fsync-dot state-connecting"></span><span id="fmnSyncText">Live Sync</span></span>
                    <button type="button" id="fmnToggleBtn" class="fsp-switch-btn on">Live: On</button>
                </div>
                <div style="display:flex; justify-content:space-between; font-family:monospace; font-size:0.68rem;">
                    <span>Cloud Size</span>
                    <span id="fmnSizeVal">-- / 1 MB</span>
                </div>
                <div class="fsp-auth-row" style="padding-top:6px;">
                    <span id="fmnAuthText" class="fsp-auth-email" style="max-width:120px;">Cloud Account</span>
                    <button type="button" id="fmnAuthBtn" class="fsp-switch-btn">Sign In</button>
                </div>
            </div>
        `;

        document.body.prepend(mobPanel);
        document.body.prepend(mobBackdrop);
        document.body.prepend(mobBtn);
        document.body.prepend(syncPopover);
        document.body.prepend(pullTab);
        document.body.prepend(barWrap);

        const linksWrap = document.getElementById('frogDesktopLinks');
        const mobileLinksWrap = document.getElementById('frogMobileLinks');

        function renderDesktopLinks() {
            if (!linksWrap) return;
            linksWrap.innerHTML = getOrderedPages()
                .map(p => `<a href="${p.file}" class="fdn-link ${p.file === currentFile ? 'active' : ''}" draggable="true" data-file="${p.file}" title="Click to open · Drag to reorder">${p.short}</a>`)
                .join('');
        }

        function renderMobileLinks() {
            if (!mobileLinksWrap) return;
            mobileLinksWrap.innerHTML = getOrderedPages()
                .map(p => `<a href="${p.file}" class="fmn-item ${p.file === currentFile ? 'active' : ''}">${p.label}</a>`)
                .join('');
        }

        renderDesktopLinks();
        renderMobileLinks();

        function getDragAfterElement(container, clientX) {
            const items = Array.from(container.querySelectorAll('.fdn-link:not(.is-dragging)'));
            let closestOffset = Number.NEGATIVE_INFINITY;
            let closestElement = null;
            for (const child of items) {
                const box = child.getBoundingClientRect();
                const offset = clientX - (box.left + box.width / 2);
                if (offset < 0 && offset > closestOffset) {
                    closestOffset = offset;
                    closestElement = child;
                }
            }
            return closestElement;
        }

        if (linksWrap) {
            let draggedEl = null;
            let startOrder = [];
            let suppressClickUntil = 0;

            linksWrap.addEventListener('dragstart', (e) => {
                const link = e.target && e.target.closest ? e.target.closest('.fdn-link') : null;
                if (!link) return;
                draggedEl = link;
                startOrder = Array.from(linksWrap.querySelectorAll('.fdn-link')).map(el => el.dataset.file);
                if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', draggedEl.dataset.file || '');
                }
                requestAnimationFrame(() => {
                    if (draggedEl) draggedEl.classList.add('is-dragging');
                });
            });

            linksWrap.addEventListener('dragover', (e) => {
                if (!draggedEl) return;
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                const afterEl = getDragAfterElement(linksWrap, e.clientX);
                if (afterEl == null) {
                    linksWrap.appendChild(draggedEl);
                } else if (afterEl !== draggedEl && afterEl !== draggedEl.nextSibling) {
                    linksWrap.insertBefore(draggedEl, afterEl);
                }
            });

            linksWrap.addEventListener('drop', (e) => {
                if (draggedEl) e.preventDefault();
            });

            linksWrap.addEventListener('dragend', () => {
                if (!draggedEl) return;
                draggedEl.classList.remove('is-dragging');
                const newOrder = Array.from(linksWrap.querySelectorAll('.fdn-link')).map(el => el.dataset.file);
                if (newOrder.join('|') !== startOrder.join('|')) {
                    savePageOrder(newOrder);
                    renderMobileLinks();
                }
                suppressClickUntil = Date.now() + 120;
                draggedEl = null;
                startOrder = [];
            });

            linksWrap.addEventListener('click', (e) => {
                if (Date.now() < suppressClickUntil) {
                    e.preventDefault();
                }
            });
        }

        window.addEventListener('storage', (e) => {
            if (e.key === ORDER_KEY) {
                renderDesktopLinks();
                renderMobileLinks();
            }
        });

        function applyDesktopBarState(isHidden) {
            barWrap.classList.toggle('is-hidden', isHidden);
            pullTab.classList.toggle('show', isHidden);
            document.body.classList.toggle('frog-has-desktop-bar', !isHidden);
            if (isHidden) syncPopover.classList.remove('open');
            try { localStorage.setItem(HIDDEN_KEY, isHidden ? '1' : '0'); } catch (e) {}
        }

        const initialHidden = (function () {
            try { return localStorage.getItem(HIDDEN_KEY) === '1'; } catch (e) { return false; }
        })();
        applyDesktopBarState(initialHidden);

        document.getElementById('frogDesktopHideBtn').addEventListener('click', () => applyDesktopBarState(true));
        pullTab.addEventListener('click', () => applyDesktopBarState(false));

        const deskSyncBtn = document.getElementById('frogDesktopSyncBtn');
        function setPopoverOpen(open) {
            syncPopover.classList.toggle('open', open);
            deskSyncBtn.classList.toggle('open', open);
        }
        deskSyncBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            setPopoverOpen(!syncPopover.classList.contains('open'));
        });
        document.addEventListener('click', (e) => {
            if (syncPopover.classList.contains('open') && !syncPopover.contains(e.target) && !deskSyncBtn.contains(e.target)) {
                setPopoverOpen(false);
            }
        });

        function formatSyncBytesText(bytes, maxBytes) {
            const b = Number(bytes) || 0;
            const max = Number(maxBytes) || 1048576;
            const kb = (b / 1024).toFixed(1);
            const pct = Math.min(100, (b / max) * 100);
            return {
                kbText: b >= max ? ((b / 1048576).toFixed(2) + ' MB') : (kb + ' KB'),
                pct: pct,
                pctText: pct.toFixed(1) + '%'
            };
        }

        function renderSyncStatusUI(st) {
            if (!st) return;
            const state = st.state || 'connecting';
            const cls = 'fsync-dot state-' + state;
            const labels = {
                synced: ['Live', 'Synced'],
                syncing: ['Syncing', 'Syncing...'],
                connecting: ['Syncing', 'Connecting...'],
                offline: ['Offline', 'Offline (queued)'],
                paused: ['Paused', 'Paused'],
                auth_required: ['Sign In', 'Sign In Required'],
                error: ['Error', 'Sync Error']
            };
            const pair = labels[state] || ['Live', state];

            const dDot = document.getElementById('frogDesktopSyncDot');
            const dTxt = document.getElementById('frogDesktopSyncText');
            const pDot = document.getElementById('fspDot');
            const pLbl = document.getElementById('fspLabel');
            const pTime = document.getElementById('fspTime');
            const pSize = document.getElementById('fspSizeVal');
            const pBar = document.getElementById('fspBarFill');
            const pToggle = document.getElementById('fspToggleBtn');

            const mPanelDot = document.getElementById('fmnSyncDot');
            const mTxt = document.getElementById('fmnSyncText');
            const mSize = document.getElementById('fmnSizeVal');
            const mToggle = document.getElementById('fmnToggleBtn');

            if (dDot) dDot.className = cls;
            if (dTxt) dTxt.textContent = pair[0];
            if (pDot) pDot.className = cls;
            if (pLbl) pLbl.textContent = pair[1];
            mobBtn.dataset.sync = state;
            if (mPanelDot) mPanelDot.className = cls;
            if (mTxt) mTxt.textContent = pair[1];

            if (pTime) {
                const ts = st.lastSyncedAt || st.cloudUpdatedAt;
                pTime.textContent = ts ? new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '--';
            }

            const sz = formatSyncBytesText(st.cloudBytes, st.maxBytes);
            if (pSize) pSize.textContent = st.cloudBytes > 0 ? `${sz.kbText} / 1,024 KB (${sz.pctText})` : '-- / 1,024 KB';
            if (pBar) {
                pBar.style.width = (st.cloudBytes > 0 ? Math.max(2, sz.pct) : 0) + '%';
                pBar.style.background = sz.pct > 85 ? '#ef4444' : (sz.pct > 70 ? '#f59e0b' : '#22c55e');
            }
            if (mSize) mSize.textContent = st.cloudBytes > 0 ? `${sz.kbText} (${sz.pctText})` : '-- / 1 MB';

            const enabled = st.enabled !== false;
            if (pToggle) {
                pToggle.textContent = enabled ? 'On' : 'Off';
                pToggle.classList.toggle('on', enabled);
            }
            if (mToggle) {
                mToggle.textContent = enabled ? 'Live: On' : 'Live: Off';
                mToggle.classList.toggle('on', enabled);
            }

            const user = st.authUser || null;
            const authTxt = document.getElementById('fspAuthText');
            const authBtn = document.getElementById('fspAuthBtn');
            const mAuthTxt = document.getElementById('fmnAuthText');
            const mAuthBtn = document.getElementById('fmnAuthBtn');
            if (user) {
                const label = `🔐 ${user.email || user.displayName || 'Signed In'}`;
                if (authTxt) { authTxt.textContent = label; authTxt.className = 'fsp-auth-email signed-in'; }
                if (mAuthTxt) { mAuthTxt.textContent = label; mAuthTxt.className = 'fsp-auth-email signed-in'; }
                if (authBtn) { authBtn.textContent = 'Account'; authBtn.className = 'fsp-switch-btn on'; }
                if (mAuthBtn) { mAuthBtn.textContent = 'Account'; mAuthBtn.className = 'fsp-switch-btn on'; }
            } else {
                const locked = state === 'auth_required';
                const label = locked ? '🔒 Sign in required' : 'Not signed in';
                if (authTxt) { authTxt.textContent = label; authTxt.className = locked ? 'fsp-auth-email locked' : 'fsp-auth-email'; }
                if (mAuthTxt) { mAuthTxt.textContent = label; mAuthTxt.className = locked ? 'fsp-auth-email locked' : 'fsp-auth-email'; }
                if (authBtn) { authBtn.textContent = '🔐 Sign In'; authBtn.className = locked ? 'fsp-switch-btn warn' : 'fsp-switch-btn'; }
                if (mAuthBtn) { mAuthBtn.textContent = 'Sign In'; mAuthBtn.className = locked ? 'fsp-switch-btn warn' : 'fsp-switch-btn'; }
            }
        }

        function handleQuickAuthClick() {
            const st = window.FrogLiveSync ? window.FrogLiveSync.getStatus() : null;
            if (st && st.authUser) {
                window.location.href = 'data.html#cloudAuthBox';
                return;
            }
            if (window.FrogLiveSync && typeof window.FrogLiveSync.signInWithGoogle === 'function') {
                window.FrogLiveSync.signInWithGoogle().catch(() => {
                    window.location.href = 'data.html#cloudAuthBox';
                });
            } else {
                window.location.href = 'data.html#cloudAuthBox';
            }
        }

        function handleToggleLiveSync() {
            if (!window.FrogLiveSync) return;
            window.FrogLiveSync.setEnabled(!window.FrogLiveSync.isEnabled());
        }

        const pToggleEl = document.getElementById('fspToggleBtn');
        const mToggleEl = document.getElementById('fmnToggleBtn');
        const pSyncNowEl = document.getElementById('fspSyncNowBtn');
        if (pToggleEl) pToggleEl.addEventListener('click', handleToggleLiveSync);
        if (mToggleEl) mToggleEl.addEventListener('click', handleToggleLiveSync);
        if (pSyncNowEl) pSyncNowEl.addEventListener('click', () => {
            if (window.FrogLiveSync) window.FrogLiveSync.syncNow();
        });
        const pAuthBtnEl = document.getElementById('fspAuthBtn');
        const mAuthBtnEl = document.getElementById('fmnAuthBtn');
        if (pAuthBtnEl) pAuthBtnEl.addEventListener('click', handleQuickAuthClick);
        if (mAuthBtnEl) mAuthBtnEl.addEventListener('click', handleQuickAuthClick);

        window.addEventListener('frog-live-sync-status', (e) => renderSyncStatusUI(e.detail));
        if (window.FrogLiveSync) renderSyncStatusUI(window.FrogLiveSync.getStatus());

        function setMobileOpen(open) {
            mobBtn.classList.toggle('open', open);
            mobPanel.classList.toggle('open', open);
            mobBackdrop.classList.toggle('open', open);
            mobBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            const mobIcon = document.getElementById('frogMobileMenuIcon');
            if (mobIcon) mobIcon.textContent = open ? '✕' : '☰';
        }

        function updateScrollOpacity() {
            const y = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
            const scrolled = y > 0;
            mobBtn.classList.toggle('is-scrolled', scrolled);
            barWrap.classList.toggle('is-scrolled', scrolled);
        }
        window.addEventListener('scroll', updateScrollOpacity, { passive: true });
        updateScrollOpacity();

        mobBtn.addEventListener('click', () => setMobileOpen(!mobPanel.classList.contains('open')));
        mobBackdrop.addEventListener('click', () => setMobileOpen(false));
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (mobPanel.classList.contains('open')) setMobileOpen(false);
                if (syncPopover.classList.contains('open')) setPopoverOpen(false);
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectTopNav);
    } else {
        injectTopNav();
    }
})();
