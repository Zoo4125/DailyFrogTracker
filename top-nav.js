(function () {
    'use strict';

    const PAGES = [
        { file: 'index.html', short: '🐸 Daily', label: '🐸 Daily' },
        { file: 'habits.html', short: 'Habits', label: '🟩 Habits' },
        { file: 'flashcards.html', short: 'Flashcards', label: '🗂️ Flashcards & Notes' },
        { file: 'workouts.html', short: 'Workouts', label: '🏋️ Workouts & Climb' },
        { file: 'breathing.html', short: 'Breathing', label: '🌬️ Breathing' },
        { file: 'mileage.html', short: 'Mileage', label: '🚗 Mileage' },
        { file: 'data.html', short: 'Data', label: '💾 Data & Backups' }
    ];

    const VALID_FILES = new Set(PAGES.map(p => p.file));
    const LAST_PAGE_KEY = 'frog_last_page';
    const SESSION_KEY = 'frog_nav_session_active';
    const HIDDEN_KEY = 'frog_topnav_hidden';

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
                width: 100%; max-width: 1060px; padding: 8px 16px;
                display: grid; grid-template-columns: 34px minmax(0, 1fr) 34px;
                align-items: center; gap: 10px;
            }
            .fdn-spacer { width: 34px; height: 34px; }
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
            }
            .fdn-link:hover { color: #fff; background: #18181b; border-color: #3f3f46; }
            .fdn-link.active {
                color: #fff; background: rgba(59, 130, 246, 0.18); border-color: #3b82f6;
            }
            .fdn-hide-btn {
                width: 34px; height: 34px; border-radius: 999px; border: 1px solid #27272a;
                background: #18181b; color: #a1a1aa; cursor: pointer; font-size: 0.72rem;
                display: inline-flex; align-items: center; justify-content: center;
                flex-shrink: 0; transition: 0.16s; padding: 0;
            }
            .fdn-hide-btn:hover { color: #fff; border-color: #52525b; background: #27272a; }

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
                background: rgba(24, 24, 27, 0.88); border: 1px solid #3f3f46; color: #e4e4e7;
                font-size: 1.15rem; font-weight: 800; cursor: pointer;
                display: none; align-items: center; justify-content: center;
                backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
                box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45); transition: 0.18s; padding: 0;
            }
            #frogMobileMenuBtn:hover, #frogMobileMenuBtn.open {
                border-color: #3b82f6; color: #fff; background: #18181b;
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
            .fmn-item {
                text-decoration: none; color: #d4d4d8; padding: 11px 12px; min-height: 44px;
                border-radius: 10px; font-size: 0.86rem; font-weight: 700;
                display: flex; align-items: center; gap: 10px; transition: 0.15s;
            }
            .fmn-item:hover { background: #27272a; color: #fff; }
            .fmn-item.active { background: rgba(59, 130, 246, 0.18); color: #60a5fa; }

            @media (max-width: 768px) {
                #frogDesktopBarWrap, #frogDesktopPullTab { display: none !important; }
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
            <div class="fdn-inner">
                <div class="fdn-spacer" aria-hidden="true"></div>
                <div class="fdn-links">
                    ${PAGES.map(p => `<a href="${p.file}" class="fdn-link ${p.file === currentFile ? 'active' : ''}">${p.short}</a>`).join('')}
                </div>
                <button type="button" id="frogDesktopHideBtn" class="fdn-hide-btn" title="Hide Top Bar" aria-label="Hide Top Bar">▲</button>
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
        mobBtn.title = 'Navigation Menu';
        mobBtn.setAttribute('aria-label', 'Open Navigation Menu');
        mobBtn.setAttribute('aria-expanded', 'false');
        mobBtn.textContent = '☰';

        const mobBackdrop = document.createElement('div');
        mobBackdrop.id = 'frogMobileMenuBackdrop';

        const mobPanel = document.createElement('nav');
        mobPanel.id = 'frogMobileMenuPanel';
        mobPanel.setAttribute('aria-label', 'Mobile navigation');
        mobPanel.innerHTML = PAGES.map(p => `<a href="${p.file}" class="fmn-item ${p.file === currentFile ? 'active' : ''}">${p.label}</a>`).join('');

        document.body.prepend(mobPanel);
        document.body.prepend(mobBackdrop);
        document.body.prepend(mobBtn);
        document.body.prepend(pullTab);
        document.body.prepend(barWrap);

        function applyDesktopBarState(isHidden) {
            barWrap.classList.toggle('is-hidden', isHidden);
            pullTab.classList.toggle('show', isHidden);
            document.body.classList.toggle('frog-has-desktop-bar', !isHidden);
            try { localStorage.setItem(HIDDEN_KEY, isHidden ? '1' : '0'); } catch (e) {}
        }

        const initialHidden = (function () {
            try { return localStorage.getItem(HIDDEN_KEY) === '1'; } catch (e) { return false; }
        })();
        applyDesktopBarState(initialHidden);

        document.getElementById('frogDesktopHideBtn').addEventListener('click', () => applyDesktopBarState(true));
        pullTab.addEventListener('click', () => applyDesktopBarState(false));

        function setMobileOpen(open) {
            mobBtn.classList.toggle('open', open);
            mobPanel.classList.toggle('open', open);
            mobBackdrop.classList.toggle('open', open);
            mobBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            mobBtn.textContent = open ? '✕' : '☰';
        }

        mobBtn.addEventListener('click', () => setMobileOpen(!mobPanel.classList.contains('open')));
        mobBackdrop.addEventListener('click', () => setMobileOpen(false));
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && mobPanel.classList.contains('open')) setMobileOpen(false);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectTopNav);
    } else {
        injectTopNav();
    }
})();
