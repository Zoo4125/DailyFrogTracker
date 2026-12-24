(function () {
    'use strict';

    const PAGES = [
        { file: 'index.html', short: '🐸 Daily', label: '🐸 Daily' },
        { file: 'habits.html', short: 'Habits', label: '🟩 Habits' },
        { file: 'workouts.html', short: 'Workouts', label: '🏋️ Workouts & Climb' },
        { file: 'interval.html', short: 'Timers', label: '⏱️ Interval Timers' },
        { file: 'breathing.html', short: 'Breathing', label: '🌬️ Breathing' },
        { file: 'mileage.html', short: 'Mileage', label: '🚗 Mileage' },
        { file: 'flashcards.html', short: 'Flashcards', label: '🗂️ Flashcards' },
        { file: 'notes.html', short: 'Notes', label: '📝 Notes' },
        { file: 'cookbook.html', short: 'Cookbook', label: '🍳 Cookbook' },
        { file: 'data.html', short: 'Data', label: '💾 Data & Backups' }
    ];

    const VALID_FILES = new Set(PAGES.map(p => p.file));
    const PAGE_MAP = new Map(PAGES.map(p => [p.file, p]));
    const LAST_PAGE_KEY = 'frog_last_page';
    const SESSION_KEY = 'frog_nav_session_active';
    const HIDDEN_KEY = 'frog_topnav_hidden';
    const ORDER_KEY = 'frog_nav_order';
    const HIDDEN_TABS_KEY = 'frog_nav_hidden_tabs';
    const REQUIRED_TABS = new Set(['index.html', 'data.html']);
    const DEFAULT_HIDDEN_TABS = ['mileage.html'];
    const CHILL_PREFS_KEY = 'frog_chill_prefs';
    const CHILL_META_CACHE_KEY = 'frog_chill_track_meta';
    const CHILL_LIST_CACHE_KEY = 'frog_chill_playlist_ids';
    const PLAYER_LIST_CACHE_MAP_KEY = 'frog_chill_playlist_ids_by_list_v2';
    const PLAYER_PLAYLISTS_KEY = 'frog_player_playlists';
    const PLAYER_PLAYLISTS_TS_KEY = 'frog_player_playlists_ts';
    const PLAYER_LABELS_KEY = 'frog_player_labels';
    const PLAYER_TITLE_POS_KEY = 'frog_player_title_pos';
    const PLAYER_MUSIC_BTN_CH_KEY = 'frog_player_music_btn_channel';
    const PLAYER_START_SHUFFLED_KEY = 'frog_player_start_shuffled';
    const PLAYER_CHANNELS = ['stretch', 'meditate', 'chill'];
    const DEFAULT_MUSIC_BTN_CHANNEL = 'chill';
    const DEFAULT_PLAYER_LABELS = { stretch: 'Stretch', meditate: 'Meditate', chill: 'Chill' };
    const DEFAULT_PLAYER_PLAYLISTS = {
        stretch: '',
        meditate: '',
        chill: 'https://www.youtube.com/watch?v=mw4k1tCnAuE&list=PLWGC5pHwnCsrfo7aIeWRw-taMn79IBfdl'
    };
    const VALID_TITLE_POS = new Set(['above', 'below', 'hidden']);

    const isEmbeddedInShell = (function () {
        try {
            return window.self !== window.top && new URLSearchParams(window.location.search || '').get('frog_shell') === '1';
        } catch (e) {
            return false;
        }
    })();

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

    function normalizeHiddenTabs(files) {
        const result = [];
        const seen = new Set();
        if (Array.isArray(files)) {
            files.forEach(file => {
                if (typeof file === 'string' && VALID_FILES.has(file) && !REQUIRED_TABS.has(file) && !seen.has(file)) {
                    seen.add(file);
                    result.push(file);
                }
            });
        }
        return result;
    }

    function getHiddenTabsSet() {
        try {
            const raw = localStorage.getItem(HIDDEN_TABS_KEY);
            if (raw !== null) {
                return new Set(normalizeHiddenTabs(JSON.parse(raw)));
            }
            const stateRaw = JSON.parse(localStorage.getItem('discipline_v12') || '{}');
            if (stateRaw && stateRaw.ui && Array.isArray(stateRaw.ui.hiddenNavTabs)) {
                return new Set(normalizeHiddenTabs(stateRaw.ui.hiddenNavTabs));
            }
            // Existing users who already have logged mileage trips keep Mileage visible by default
            if (stateRaw && Array.isArray(stateRaw.mileage) && stateRaw.mileage.length > 0) {
                return new Set();
            }
        } catch (e) {}
        return new Set(DEFAULT_HIDDEN_TABS);
    }

    function syncHiddenTabsFromMaster() {
        try {
            const stateRaw = JSON.parse(localStorage.getItem('discipline_v12') || '{}');
            if (stateRaw && stateRaw.ui && Array.isArray(stateRaw.ui.hiddenNavTabs)) {
                localStorage.setItem(HIDDEN_TABS_KEY, JSON.stringify(normalizeHiddenTabs(stateRaw.ui.hiddenNavTabs)));
            }
        } catch (e) {}
    }

    function saveHiddenTabs(filesArr) {
        const normalized = normalizeHiddenTabs(filesArr);
        try {
            localStorage.setItem(HIDDEN_TABS_KEY, JSON.stringify(normalized));
        } catch (e) {}
        try {
            const stateRaw = JSON.parse(localStorage.getItem('discipline_v12') || '{}');
            if (!stateRaw.ui || typeof stateRaw.ui !== 'object') stateRaw.ui = { goals: true, calendar: true };
            stateRaw.ui.hiddenNavTabs = normalized;
            stateRaw.lastUpdated = Date.now();
            localStorage.setItem('discipline_v12', JSON.stringify(stateRaw));
        } catch (e) {}
        try {
            window.dispatchEvent(new CustomEvent('frog-nav-visibility-changed', { detail: { hidden: normalized } }));
        } catch (e) {}
        if (isEmbeddedInShell) {
            try { window.parent.postMessage({ type: 'frog-nav-visibility', hidden: normalized }, window.location.origin); } catch (e) {}
        }
        return normalized;
    }

    function getVisibleOrderedPages() {
        const hiddenSet = getHiddenTabsSet();
        return getOrderedPages().filter(p => !hiddenSet.has(p.file));
    }

    function isValidChannel(ch) {
        return PLAYER_CHANNELS.includes(ch);
    }

    function normalizeTitlePos(pos) {
        const clean = String(pos || '').trim().toLowerCase();
        return VALID_TITLE_POS.has(clean) ? clean : 'below';
    }

    function parseYouTubeSource(raw) {
        const trimmed = String(raw || '').trim();
        if (!trimmed) {
            return { empty: true, listId: '', videoId: '', url: '' };
        }
        if (/^(PL|UU|LL|FL|RD|OLAK5uy_)[A-Za-z0-9_-]{8,}$/.test(trimmed)) {
            return {
                empty: false,
                listId: trimmed,
                videoId: '',
                url: 'https://www.youtube.com/playlist?list=' + trimmed
            };
        }
        if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
            return {
                empty: false,
                listId: '',
                videoId: trimmed,
                url: 'https://www.youtube.com/watch?v=' + trimmed
            };
        }
        let urlStr = trimmed;
        if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(urlStr)) {
            if (/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)(?:\/|\?|$)/i.test(urlStr)) {
                urlStr = 'https://' + urlStr;
            } else {
                return null;
            }
        }
        let parsed;
        try {
            parsed = new URL(urlStr);
        } catch (e) {
            return null;
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
        const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
        const isYtHost = host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com');
        if (!isYtHost) return null;

        const listParam = String(parsed.searchParams.get('list') || '').trim();
        const listId = /^[A-Za-z0-9_-]{10,}$/.test(listParam) ? listParam : '';

        let videoId = '';
        if (host === 'youtu.be') {
            const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
            if (/^[A-Za-z0-9_-]{11}$/.test(seg)) videoId = seg;
        } else {
            const vParam = String(parsed.searchParams.get('v') || '').trim();
            if (/^[A-Za-z0-9_-]{11}$/.test(vParam)) {
                videoId = vParam;
            } else {
                const pathMatch = parsed.pathname.match(/\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/);
                if (pathMatch) videoId = pathMatch[1];
            }
        }

        if (!listId && !videoId) return null;
        const savedUrl = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
            ? ('https://' + trimmed.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, ''))
            : urlStr;
        return {
            empty: false,
            listId: listId,
            videoId: videoId,
            url: savedUrl
        };
    }

    function normalizePlayerLabels(obj) {
        const out = { ...DEFAULT_PLAYER_LABELS };
        if (obj && typeof obj === 'object') {
            PLAYER_CHANNELS.forEach(ch => {
                if (typeof obj[ch] === 'string') {
                    const clean = obj[ch].trim().slice(0, 24);
                    if (clean) out[ch] = clean;
                }
            });
        }
        return out;
    }

    function normalizePlayerPlaylists(obj) {
        const out = { ...DEFAULT_PLAYER_PLAYLISTS };
        if (obj && typeof obj === 'object') {
            PLAYER_CHANNELS.forEach(ch => {
                if (typeof obj[ch] === 'string') {
                    out[ch] = obj[ch].trim();
                }
            });
        }
        return out;
    }

    function normalizePlayerPlaylistsTs(obj) {
        const out = { stretch: 0, meditate: 0, chill: 0 };
        if (obj && typeof obj === 'object') {
            PLAYER_CHANNELS.forEach(ch => {
                const n = Number(obj[ch]);
                if (Number.isFinite(n) && n > 0) out[ch] = n;
            });
        }
        return out;
    }

    function normalizeMusicBtnChannel(ch) {
        const clean = String(ch || '').trim().toLowerCase();
        return isValidChannel(clean) ? clean : DEFAULT_MUSIC_BTN_CHANNEL;
    }

    function readMasterUi() {
        try {
            const stateRaw = JSON.parse(localStorage.getItem('discipline_v12') || '{}');
            return (stateRaw && stateRaw.ui && typeof stateRaw.ui === 'object') ? stateRaw.ui : null;
        } catch (e) {
            return null;
        }
    }

    function getPlayerLabels() {
        try {
            const ui = readMasterUi();
            if (ui && ui.playerLabels && typeof ui.playerLabels === 'object') {
                return normalizePlayerLabels(ui.playerLabels);
            }
            const raw = localStorage.getItem(PLAYER_LABELS_KEY);
            if (raw) return normalizePlayerLabels(JSON.parse(raw));
        } catch (e) {}
        return { ...DEFAULT_PLAYER_LABELS };
    }

    function getPlayerPlaylists() {
        try {
            const ui = readMasterUi();
            if (ui && ui.playerPlaylists && typeof ui.playerPlaylists === 'object') {
                return normalizePlayerPlaylists(ui.playerPlaylists);
            }
            const raw = localStorage.getItem(PLAYER_PLAYLISTS_KEY);
            if (raw) return normalizePlayerPlaylists(JSON.parse(raw));
        } catch (e) {}
        return { ...DEFAULT_PLAYER_PLAYLISTS };
    }

    function getPlayerPlaylistsTs() {
        try {
            const ui = readMasterUi();
            if (ui && ui.playerPlaylistsTs && typeof ui.playerPlaylistsTs === 'object') {
                return normalizePlayerPlaylistsTs(ui.playerPlaylistsTs);
            }
            const raw = localStorage.getItem(PLAYER_PLAYLISTS_TS_KEY);
            if (raw) return normalizePlayerPlaylistsTs(JSON.parse(raw));
        } catch (e) {}
        return { stretch: 0, meditate: 0, chill: 0 };
    }

    function getMusicBtnChannel() {
        try {
            const ui = readMasterUi();
            if (ui && typeof ui.playerMusicBtnChannel === 'string') {
                return normalizeMusicBtnChannel(ui.playerMusicBtnChannel);
            }
            const raw = localStorage.getItem(PLAYER_MUSIC_BTN_CH_KEY);
            if (raw) return normalizeMusicBtnChannel(raw);
        } catch (e) {}
        return DEFAULT_MUSIC_BTN_CHANNEL;
    }

    function getPlayerTitlePos() {
        try {
            const ui = readMasterUi();
            if (ui && typeof ui.playerTitlePos === 'string') {
                return normalizeTitlePos(ui.playerTitlePos);
            }
            const raw = localStorage.getItem(PLAYER_TITLE_POS_KEY);
            if (raw) return normalizeTitlePos(raw);
        } catch (e) {}
        return 'below';
    }

    function getPlayerStartShuffled() {
        try {
            const ui = readMasterUi();
            if (ui && typeof ui.playerStartShuffled === 'boolean') {
                return ui.playerStartShuffled;
            }
            const raw = localStorage.getItem(PLAYER_START_SHUFFLED_KEY);
            if (raw !== null) return raw === 'true';
        } catch (e) {}
        return false;
    }

    function syncPlayerConfigFromMaster() {
        try {
            const ui = readMasterUi();
            if (!ui) return;
            if (ui.playerLabels && typeof ui.playerLabels === 'object') {
                localStorage.setItem(PLAYER_LABELS_KEY, JSON.stringify(normalizePlayerLabels(ui.playerLabels)));
            }
            if (ui.playerPlaylists && typeof ui.playerPlaylists === 'object') {
                localStorage.setItem(PLAYER_PLAYLISTS_KEY, JSON.stringify(normalizePlayerPlaylists(ui.playerPlaylists)));
            }
            if (ui.playerPlaylistsTs && typeof ui.playerPlaylistsTs === 'object') {
                localStorage.setItem(PLAYER_PLAYLISTS_TS_KEY, JSON.stringify(normalizePlayerPlaylistsTs(ui.playerPlaylistsTs)));
            }
            if (typeof ui.playerTitlePos === 'string') {
                localStorage.setItem(PLAYER_TITLE_POS_KEY, normalizeTitlePos(ui.playerTitlePos));
            }
            if (typeof ui.playerMusicBtnChannel === 'string') {
                localStorage.setItem(PLAYER_MUSIC_BTN_CH_KEY, normalizeMusicBtnChannel(ui.playerMusicBtnChannel));
            }
            if (typeof ui.playerStartShuffled === 'boolean') {
                localStorage.setItem(PLAYER_START_SHUFFLED_KEY, ui.playerStartShuffled ? 'true' : 'false');
            }
        } catch (e) {}
    }

    function notifyPlayerConfigChanged(detail) {
        try {
            window.dispatchEvent(new CustomEvent('frog-player-config-changed', { detail: detail || {} }));
        } catch (e) {}
        if (isEmbeddedInShell) {
            try {
                window.parent.postMessage({ type: 'frog-player-config-changed', detail: detail || {} }, window.location.origin);
            } catch (e) {}
        }
    }

    function savePlayerConfigPatch(patch) {
        const p = patch && typeof patch === 'object' ? patch : {};
        let nextLabels = getPlayerLabels();
        let nextPlaylists = getPlayerPlaylists();
        let nextPlaylistsTs = getPlayerPlaylistsTs();
        let nextTitlePos = getPlayerTitlePos();
        let nextMusicBtnCh = getMusicBtnChannel();
        let nextStartShuffled = getPlayerStartShuffled();

        if (p.labels) {
            nextLabels = normalizePlayerLabels(p.labels);
            try { localStorage.setItem(PLAYER_LABELS_KEY, JSON.stringify(nextLabels)); } catch (e) {}
        }
        if (p.playlists) {
            nextPlaylists = normalizePlayerPlaylists(p.playlists);
            try { localStorage.setItem(PLAYER_PLAYLISTS_KEY, JSON.stringify(nextPlaylists)); } catch (e) {}
        }
        if (p.playlistsTs) {
            nextPlaylistsTs = normalizePlayerPlaylistsTs(p.playlistsTs);
            try { localStorage.setItem(PLAYER_PLAYLISTS_TS_KEY, JSON.stringify(nextPlaylistsTs)); } catch (e) {}
        }
        if (p.titlePos !== undefined) {
            nextTitlePos = normalizeTitlePos(p.titlePos);
            try { localStorage.setItem(PLAYER_TITLE_POS_KEY, nextTitlePos); } catch (e) {}
        }
        if (p.musicBtnChannel !== undefined) {
            nextMusicBtnCh = normalizeMusicBtnChannel(p.musicBtnChannel);
            try { localStorage.setItem(PLAYER_MUSIC_BTN_CH_KEY, nextMusicBtnCh); } catch (e) {}
        }
        if (p.startShuffled !== undefined) {
            nextStartShuffled = Boolean(p.startShuffled);
            try { localStorage.setItem(PLAYER_START_SHUFFLED_KEY, nextStartShuffled ? 'true' : 'false'); } catch (e) {}
        }

        try {
            const stateRaw = JSON.parse(localStorage.getItem('discipline_v12') || '{}');
            if (!stateRaw.ui || typeof stateRaw.ui !== 'object') stateRaw.ui = { goals: true, calendar: true };
            if (p.labels) stateRaw.ui.playerLabels = nextLabels;
            if (p.playlists) stateRaw.ui.playerPlaylists = nextPlaylists;
            if (p.playlistsTs) stateRaw.ui.playerPlaylistsTs = nextPlaylistsTs;
            if (p.titlePos !== undefined) stateRaw.ui.playerTitlePos = nextTitlePos;
            if (p.musicBtnChannel !== undefined) stateRaw.ui.playerMusicBtnChannel = nextMusicBtnCh;
            if (p.startShuffled !== undefined) stateRaw.ui.playerStartShuffled = nextStartShuffled;
            stateRaw.lastUpdated = Date.now();
            localStorage.setItem('discipline_v12', JSON.stringify(stateRaw));
        } catch (e) {}

        if ((p.playlists || p.labels || p.musicBtnChannel !== undefined || p.startShuffled !== undefined) && window.FrogLiveSync && typeof window.FrogLiveSync.syncNow === 'function') {
            try { window.FrogLiveSync.syncNow(); } catch (e) {}
        }

        notifyPlayerConfigChanged({
            labels: nextLabels,
            playlists: nextPlaylists,
            playlistsTs: nextPlaylistsTs,
            titlePos: nextTitlePos,
            musicBtnChannel: nextMusicBtnCh,
            startShuffled: nextStartShuffled
        });
    }

    const FrogPlayerConfigApi = {
        CHANNELS: PLAYER_CHANNELS.slice(),
        DEFAULT_LABELS: { ...DEFAULT_PLAYER_LABELS },
        DEFAULT_PLAYLISTS: { ...DEFAULT_PLAYER_PLAYLISTS },
        DEFAULT_MUSIC_BTN_CHANNEL,
        getLabels: getPlayerLabels,
        getLabel: (ch) => {
            const key = isValidChannel(ch) ? ch : 'chill';
            return getPlayerLabels()[key] || DEFAULT_PLAYER_LABELS[key];
        },
        setLabels: (partial) => {
            const merged = { ...getPlayerLabels() };
            PLAYER_CHANNELS.forEach(ch => {
                if (partial && Object.prototype.hasOwnProperty.call(partial, ch)) {
                    const clean = String(partial[ch] || '').trim().slice(0, 24);
                    merged[ch] = clean || DEFAULT_PLAYER_LABELS[ch];
                }
            });
            savePlayerConfigPatch({ labels: merged });
            return getPlayerLabels();
        },
        resetLabels: () => {
            savePlayerConfigPatch({ labels: { ...DEFAULT_PLAYER_LABELS } });
            return getPlayerLabels();
        },
        getPlaylists: getPlayerPlaylists,
        getPlaylist: (ch) => {
            const key = isValidChannel(ch) ? ch : 'chill';
            return getPlayerPlaylists()[key] || '';
        },
        setPlaylist: (ch, rawUrl) => {
            const key = isValidChannel(ch) ? ch : 'chill';
            const parsed = parseYouTubeSource(rawUrl);
            if (!parsed) return null;
            const playlists = getPlayerPlaylists();
            const playlistsTs = getPlayerPlaylistsTs();
            playlists[key] = parsed.url;
            playlistsTs[key] = Date.now();
            savePlayerConfigPatch({ playlists, playlistsTs });
            return parsed;
        },
        resetPlaylist: (ch) => {
            const key = isValidChannel(ch) ? ch : 'chill';
            const playlists = getPlayerPlaylists();
            const playlistsTs = getPlayerPlaylistsTs();
            playlists[key] = DEFAULT_PLAYER_PLAYLISTS[key];
            playlistsTs[key] = Date.now();
            savePlayerConfigPatch({ playlists, playlistsTs });
            return playlists[key];
        },
        getTitlePos: getPlayerTitlePos,
        setTitlePos: (pos) => {
            const norm = normalizeTitlePos(pos);
            savePlayerConfigPatch({ titlePos: norm });
            return norm;
        },
        getMusicBtnChannel,
        setMusicBtnChannel: (ch) => {
            const norm = normalizeMusicBtnChannel(ch);
            savePlayerConfigPatch({ musicBtnChannel: norm });
            return norm;
        },
        getStartShuffled: getPlayerStartShuffled,
        setStartShuffled: (enabled) => {
            const norm = Boolean(enabled);
            savePlayerConfigPatch({ startShuffled: norm });
            return norm;
        },
        parseYouTubeSource
    };
    window.FrogPlayerConfig = FrogPlayerConfigApi;

    const FrogTopNavApi = {
        getPages: () => getOrderedPages(),
        getHiddenTabs: () => Array.from(getHiddenTabsSet()),
        isRequired: (file) => REQUIRED_TABS.has(file),
        isTabVisible: (file) => REQUIRED_TABS.has(file) || !getHiddenTabsSet().has(file),
        setTabVisible: (file, visible) => {
            if (!VALID_FILES.has(file) || REQUIRED_TABS.has(file)) return Array.from(getHiddenTabsSet());
            const set = getHiddenTabsSet();
            if (visible) set.delete(file);
            else set.add(file);
            return saveHiddenTabs(Array.from(set));
        },
        showAllTabs: () => saveHiddenTabs([])
    };
    window.FrogTopNav = FrogTopNavApi;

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

            if (!isEmbeddedInShell && currentFile === 'index.html' && !sessionActive && !isSameOriginNav && !forceHome) {
                const savedPage = localStorage.getItem(LAST_PAGE_KEY);
                if (savedPage && savedPage !== 'index.html' && VALID_FILES.has(savedPage) && !getHiddenTabsSet().has(savedPage)) {
                    sessionStorage.setItem(SESSION_KEY, '1');
                    window.location.replace(savedPage);
                    return;
                }
            }

            sessionStorage.setItem(SESSION_KEY, '1');
            localStorage.setItem(LAST_PAGE_KEY, currentFile);
        } catch (e) {}
    })();

    function parseInternalLink(anchor) {
        if (!anchor || typeof anchor.getAttribute !== 'function') return null;
        const href = anchor.getAttribute('href');
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return null;
        const targetAttr = (anchor.getAttribute('target') || '').toLowerCase();
        if (targetAttr && targetAttr !== '_self') return null;
        try {
            const url = new URL(href, window.location.href);
            if (url.origin !== window.location.origin) return null;
            const seg = (url.pathname || '').split('/').pop() || 'index.html';
            if (!VALID_FILES.has(seg)) return null;
            return { file: seg, hash: url.hash || '' };
        } catch (e) {
            return null;
        }
    }

    function injectTopNav() {
        if (!document.body || document.getElementById('frogAdaptiveNavStyles')) return;

        if (isEmbeddedInShell) {
            const shellChildStyle = document.createElement('style');
            shellChildStyle.id = 'frogAdaptiveNavStyles';
            shellChildStyle.textContent = `
                body.frog-has-desktop-bar { padding-top: 66px !important; }
                @media (max-width: 768px) {
                    body, body.frog-has-desktop-bar { padding-top: 66px !important; }
                }
            `;
            document.head.appendChild(shellChildStyle);

            const applyChildTopPad = (hidden) => {
                document.body.classList.toggle('frog-has-desktop-bar', !hidden);
            };
            try { applyChildTopPad(localStorage.getItem(HIDDEN_KEY) === '1'); } catch (e) { applyChildTopPad(false); }

            const postScroll = () => {
                const y = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
                try { window.parent.postMessage({ type: 'frog-scroll', scrolled: y > 0 }, window.location.origin); } catch (e) {}
            };
            window.addEventListener('scroll', postScroll, { passive: true });
            postScroll();

            try { window.parent.postMessage({ type: 'frog-title', title: document.title }, window.location.origin); } catch (e) {}

            window.addEventListener('message', (e) => {
                if (e.origin !== window.location.origin || !e.data || typeof e.data !== 'object') return;
                if (e.data.type === 'frog-bar-state') {
                    applyChildTopPad(Boolean(e.data.hidden));
                }
            });

            document.addEventListener('click', (e) => {
                if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
                const parsed = parseInternalLink(a);
                if (!parsed) return;
                e.preventDefault();
                try { window.parent.postMessage({ type: 'frog-nav', file: parsed.file, hash: parsed.hash }, window.location.origin); } catch (err) {}
            });

            window.FrogChillPlayer = {
                open: (channel) => { try { window.parent.postMessage({ type: 'frog-chill-cmd', cmd: 'open', channel: channel || '' }, window.location.origin); } catch (e) {} },
                openChannel: (channel) => { try { window.parent.postMessage({ type: 'frog-chill-cmd', cmd: 'channel', channel: channel || '' }, window.location.origin); } catch (e) {} },
                toggle: (channel) => { try { window.parent.postMessage({ type: 'frog-chill-cmd', cmd: 'toggle', channel: channel || '' }, window.location.origin); } catch (e) {} },
                close: () => { try { window.parent.postMessage({ type: 'frog-chill-cmd', cmd: 'close' }, window.location.origin); } catch (e) {} }
            };

            // Cross-page Pomodoro API (delegates pill & alarm rendering to parent shell)
            const POMO_KEY = 'frog_pomo_state_v1';
            const readChildPomo = () => {
                let raw = null;
                try { raw = JSON.parse(localStorage.getItem(POMO_KEY)); } catch (e) { raw = null; }
                if (!raw || typeof raw !== 'object' || !raw.status || raw.status === 'idle') {
                    return { id: null, label: '', durationSec: 0, status: 'idle', endAt: 0, remainingSec: 0, updatedAt: 0 };
                }
                let rem = Number(raw.remainingSec) || 0;
                if (raw.status === 'running') {
                    rem = Math.max(0, Math.ceil(((Number(raw.endAt) || 0) - Date.now()) / 1000));
                }
                return {
                    id: raw.id || null,
                    label: String(raw.label || ''),
                    durationSec: Number(raw.durationSec) || 0,
                    status: raw.status,
                    endAt: Number(raw.endAt) || 0,
                    remainingSec: rem,
                    updatedAt: Number(raw.updatedAt) || 0
                };
            };
            const writeChildPomo = (next, playStart) => {
                try { localStorage.setItem(POMO_KEY, JSON.stringify(next)); } catch (e) {}
                try { window.dispatchEvent(new CustomEvent('frog-pomo-changed', { detail: next })); } catch (e) {}
                try { window.parent.postMessage({ type: 'frog-pomo-changed', playStart: Boolean(playStart) }, window.location.origin); } catch (e) {}
            };
            window.FrogPomodoro = {
                getState: readChildPomo,
                start: (minutes, id, label) => {
                    const sec = Math.max(1, Math.round((Number(minutes) || 25) * 60));
                    writeChildPomo({ id: id || 'timer25', label: label || `${minutes}:00`, durationSec: sec, status: 'running', endAt: Date.now() + sec * 1000, remainingSec: sec, updatedAt: Date.now() }, true);
                },
                togglePause: () => {
                    const cur = readChildPomo();
                    if (cur.status === 'running') {
                        writeChildPomo({ ...cur, status: 'paused', endAt: 0, remainingSec: cur.remainingSec, updatedAt: Date.now() }, false);
                    } else if (cur.status === 'paused') {
                        const rem = Math.max(1, cur.remainingSec);
                        writeChildPomo({ ...cur, status: 'running', endAt: Date.now() + rem * 1000, remainingSec: rem, updatedAt: Date.now() }, false);
                    }
                },
                reset: () => {
                    writeChildPomo({ id: null, label: '', durationSec: 0, status: 'idle', endAt: 0, remainingSec: 0, updatedAt: Date.now() }, false);
                },
                dismissAlarm: () => {
                    writeChildPomo({ id: null, label: '', durationSec: 0, status: 'idle', endAt: 0, remainingSec: 0, updatedAt: Date.now() }, false);
                }
            };
            window.addEventListener('message', (e) => {
                if (e.origin !== window.location.origin || !e.data || typeof e.data !== 'object') return;
                if (e.data.type === 'frog-player-config-changed') {
                    syncPlayerConfigFromMaster();
                    try { window.dispatchEvent(new CustomEvent('frog-player-config-changed', { detail: e.data.detail || {} })); } catch (err) {}
                } else if (e.data.type === 'frog-pomo-changed') {
                    try { window.dispatchEvent(new CustomEvent('frog-pomo-changed')); } catch (err) {}
                }
            });
            return;
        }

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
                display: flex; align-items: center; justify-content: center; gap: 4px;
                flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; width: 100%;
            }
            .fdn-links::-webkit-scrollbar { display: none; }
            .fdn-link {
                text-decoration: none; color: #a1a1aa; font-size: 0.71rem; font-weight: 700;
                text-transform: uppercase; letter-spacing: 0.7px; padding: 7px 10px;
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

            #frogDesktopMusicBtn {
                position: absolute; right: 54px; top: 50%; transform: translateY(-50%);
                width: 34px; height: 34px; border-radius: 999px; border: 1px solid transparent;
                background: transparent; color: #a1a1aa; cursor: pointer; font-size: 0.92rem; line-height: 1;
                display: inline-flex; align-items: center; justify-content: center;
                transition: 0.16s; padding: 0; box-sizing: border-box;
            }
            .fdn-music-icon {
                display: inline-flex; align-items: center; justify-content: center;
                line-height: 1; transform: translate(-0.5px, -0.5px);
            }
            #frogDesktopMusicBtn:hover { color: #fff; background: #18181b; border-color: #3f3f46; }
            #frogDesktopMusicBtn.is-open { color: #fff; background: rgba(56, 189, 248, 0.14); border-color: rgba(56, 189, 248, 0.55); }
            #frogDesktopMusicBtn.is-playing { color: #38bdf8; border-color: rgba(56, 189, 248, 0.8); box-shadow: 0 0 12px rgba(56, 189, 248, 0.35); }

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

            /* Persistent Audio Shell + Floating Chill Mini-Player */
            #frogShellFrame {
                position: fixed; inset: 0; width: 100%; height: 100%; border: none;
                background: #09090b; z-index: 1;
            }
            .fmn-chill-btn {
                width: 100%; text-align: left; background: rgba(56, 189, 248, 0.1);
                border: 1px solid rgba(56, 189, 248, 0.35); color: #7dd3fc;
                padding: 10px 12px; min-height: 42px; border-radius: 10px;
                font-size: 0.84rem; font-weight: 700; display: flex; align-items: center;
                justify-content: space-between; cursor: pointer; margin-top: 4px; transition: 0.15s;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            }
            .fmn-chill-btn:hover { background: rgba(56, 189, 248, 0.18); color: #fff; }
            .fmn-chill-btn.is-playing { border-color: #38bdf8; box-shadow: 0 0 12px rgba(56, 189, 248, 0.28); color: #fff; }

            #frogChillPlayer {
                position: fixed; bottom: 16px; right: 16px; z-index: 3700;
                width: 336px; max-width: calc(100vw - 24px); max-height: calc(100vh - 80px);
                background: rgba(20, 20, 24, 0.97); backdrop-filter: blur(12px);
                -webkit-backdrop-filter: blur(12px);
                border: 1px solid #3f3f46; border-radius: 16px; padding: 12px;
                box-shadow: 0 18px 48px rgba(0, 0, 0, 0.86); color: #fafafa;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                display: none; flex-direction: column; gap: 10px; box-sizing: border-box;
            }
            #frogChillPlayer.open { display: flex; }
            #frogChillPlayer.is-mini {
                width: auto; min-width: 228px; max-width: calc(100vw - 24px);
                padding: 8px 12px; border-radius: 999px; gap: 8px;
            }
            #frogChillPlayer.is-mini .fcp-full { display: none; }
            #frogChillPlayer:not(.is-mini) .fcp-mini { display: none; }
            .fcp-full { display: flex; flex-direction: column; gap: 10px; }
            .fcp-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
            .fcp-head-left { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
            .fcp-head-left .fcp-dot { margin-right: 2px; }
            .fcp-dot { width: 8px; height: 8px; border-radius: 50%; background: #71717a; flex-shrink: 0; }
            .fcp-dot.playing { background: #38bdf8; box-shadow: 0 0 8px rgba(56, 189, 248, 0.8); animation: frogSyncPulse 1.5s ease-in-out infinite; }
            .fcp-title {
                font-size: 0.78rem; font-weight: 700; color: #f4f4f5; white-space: nowrap;
                overflow: hidden; text-overflow: ellipsis;
            }
            .fcp-top-section { order: 1; }
            #frogChillVideoWrap {
                order: 3;
                position: absolute; left: -9999px; top: 0; width: 200px; height: 112px;
                opacity: 0.01; pointer-events: none; overflow: hidden;
            }
            #frogChillPlayer.show-video:not(.is-mini) #frogChillVideoWrap {
                position: relative; left: auto; width: 100%; height: auto; aspect-ratio: 16 / 9;
                opacity: 1; pointer-events: auto; border-radius: 10px;
                background: #000; border: 1px solid #27272a;
            }
            #frogChillTitleWrap { order: 4; }
            #frogChillPlayer.title-above #frogChillTitleWrap { order: 2; }
            #frogChillPlayer.title-hidden #frogChillTitleWrap { display: none !important; }
            .fcp-bottom-section { order: 5; }
            .fcp-mini { order: 6; display: flex; align-items: center; gap: 6px; min-width: 0; }
            .fcp-title-centered {
                width: 100%; text-align: center; padding: 0 4px; box-sizing: border-box;
                cursor: pointer; user-select: none; -webkit-user-select: none; transition: color 0.15s;
            }
            .fcp-title-centered:hover { color: #fff; }
            .fcp-title-centered.is-expanded {
                width: fit-content; max-width: 86%; margin: 0 auto;
                white-space: normal; overflow: visible; text-overflow: clip;
                font-size: 0.74rem; line-height: 1.32; padding: 3px 10px;
                text-align: center; text-wrap: balance; overflow-wrap: break-word;
            }
            .fcp-head-btns { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
            .fcp-icon-btn {
                min-width: 28px; height: 28px; padding: 0 6px; border-radius: 8px;
                border: 1px solid #27272a; background: #111; color: #a1a1aa;
                cursor: pointer; font-size: 0.76rem; font-weight: 700;
                display: inline-flex; align-items: center; justify-content: center; transition: 0.15s;
            }
            .fcp-icon-btn:hover { color: #fff; border-color: #52525b; background: #18181b; }
            .fcp-icon-btn.active { color: #38bdf8; border-color: rgba(56, 189, 248, 0.65); background: rgba(56, 189, 248, 0.14); }
            #frogChillSettingsWrap {
                display: none; flex-direction: column; gap: 9px;
                background: #141418; border: 1px solid #27272a; border-radius: 10px;
                padding: 10px;
            }
            #frogChillPlayer.show-settings:not(.is-mini) #frogChillSettingsWrap { display: flex; }
            .fcp-set-label {
                font-size: 0.64rem; font-weight: 800; letter-spacing: 0.7px;
                text-transform: uppercase; color: #71717a;
            }
            .fcp-seg-row {
                display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px;
            }
            .fcp-seg-row.two-col {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }
            .fcp-seg-btn {
                padding: 5px 6px; border-radius: 7px; border: 1px solid #27272a;
                background: #0d0d10; color: #a1a1aa; font-size: 0.69rem; font-weight: 700;
                cursor: pointer; text-align: center; transition: 0.14s; font-family: inherit;
                white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            }
            .fcp-seg-btn:hover { color: #fff; border-color: #52525b; }
            .fcp-seg-btn.active {
                color: #38bdf8; border-color: rgba(56, 189, 248, 0.65);
                background: rgba(56, 189, 248, 0.14);
            }
            .fcp-url-row { display: flex; gap: 5px; align-items: center; }
            #frogChillPlayer input.fcp-url-input {
                flex: 1; min-width: 0; width: 100%; box-sizing: border-box;
                background: #09090b; border: 1px solid #3f3f46; border-radius: 8px;
                color: #f4f4f5; padding: 6px 8px; font-size: 0.72rem; margin: 0;
                font-family: inherit; outline: none;
            }
            #frogChillPlayer input.fcp-url-input:focus { border-color: #38bdf8; }
            .fcp-mini-action-btn {
                height: 28px; padding: 0 9px; border-radius: 8px;
                border: 1px solid rgba(56, 189, 248, 0.5); background: rgba(56, 189, 248, 0.15);
                color: #e0f2fe; font-size: 0.69rem; font-weight: 700; cursor: pointer;
                flex-shrink: 0; transition: 0.14s; font-family: inherit;
            }
            .fcp-mini-action-btn:hover { background: rgba(56, 189, 248, 0.28); color: #fff; }
            .fcp-mini-action-btn.ghost {
                border-color: #27272a; background: #111; color: #a1a1aa;
            }
            .fcp-mini-action-btn.ghost:hover { color: #fff; border-color: #52525b; }
            .fcp-url-msg {
                font-size: 0.68rem; color: #a1a1aa; min-height: 14px; line-height: 1.3;
            }
            .fcp-url-msg.ok { color: #4ade80; }
            .fcp-url-msg.err { color: #f87171; }
            .fcp-url-msg.info { color: #7dd3fc; }
            #frogChillYtMount, #frogChillVideoWrap iframe {
                position: relative; z-index: 1;
                width: 100%; height: 100%; border: 0; display: block;
            }
            #frogChillPlayer.show-video.is-playing #frogChillVideoWrap { cursor: pointer; }
            #frogChillPlayer.is-playing #frogChillVideoWrap iframe { pointer-events: none; }
            #frogChillVideoCornerFsBtn {
                position: absolute; right: 8px; bottom: 8px; z-index: 10;
                width: 28px; height: 28px;
                border: none;
                background: transparent; color: #f4f4f5;
                font-size: 0.92rem; font-weight: 700; cursor: pointer;
                display: none; align-items: center; justify-content: center;
                opacity: 0; pointer-events: none;
                text-shadow: 0 1px 6px rgba(0, 0, 0, 0.9);
                transition: opacity 0.16s, transform 0.16s, color 0.16s, filter 0.16s;
                padding: 0;
            }
            #frogChillPlayer.show-video:not(.is-mini) #frogChillVideoCornerFsBtn { display: inline-flex; }
            #frogChillVideoWrap:hover #frogChillVideoCornerFsBtn,
            #frogChillVideoWrap:focus-within #frogChillVideoCornerFsBtn,
            #frogChillVideoCornerFsBtn:hover,
            #frogChillVideoCornerFsBtn:focus-visible {
                opacity: 1; pointer-events: auto; color: #fff; background: transparent;
            }
            #frogChillVideoCornerFsBtn:hover {
                transform: scale(1.14);
                filter: drop-shadow(0 0 8px rgba(56, 189, 248, 0.8));
            }
            #frogChillFsOverlay {
                position: absolute; left: 50%; bottom: 20px; transform: translateX(-50%);
                z-index: 2147483647 !important; pointer-events: auto !important;
                display: none; align-items: center; gap: 6px;
                background: rgba(18, 18, 22, 0.88); backdrop-filter: blur(8px);
                -webkit-backdrop-filter: blur(8px);
                border: 1px solid rgba(255, 255, 255, 0.22); border-radius: 999px;
                padding: 6px 10px; box-shadow: 0 10px 28px rgba(0, 0, 0, 0.72);
            }
            #frogChillFsTopExitBtn {
                position: absolute; top: 14px; right: 16px;
                z-index: 2147483647 !important; pointer-events: auto !important;
                display: none; align-items: center; gap: 5px;
                height: 34px; padding: 0 13px; border-radius: 999px;
                background: rgba(18, 18, 22, 0.88); color: #f4f4f5;
                border: 1px solid rgba(255, 255, 255, 0.24);
                font-size: 0.78rem; font-weight: 700; cursor: pointer;
                box-shadow: 0 6px 20px rgba(0, 0, 0, 0.65);
                font-family: inherit; transition: 0.15s;
            }
            #frogChillFsTopExitBtn:hover {
                background: rgba(239, 68, 68, 0.85); border-color: #fca5a5; color: #fff;
            }
            #frogChillVideoWrap:fullscreen,
            #frogChillVideoWrap:-webkit-full-screen {
                position: fixed !important; inset: 0 !important;
                width: 100% !important; height: 100% !important;
                max-width: none !important; max-height: none !important;
                aspect-ratio: auto !important;
                opacity: 1 !important; pointer-events: auto !important;
                border: 0 !important; border-radius: 0 !important; background: #000 !important;
            }
            #frogChillVideoWrap:fullscreen #frogChillVideoCornerFsBtn,
            #frogChillVideoWrap:-webkit-full-screen #frogChillVideoCornerFsBtn,
            #frogChillPlayer.is-fs-fallback #frogChillVideoCornerFsBtn {
                display: none !important;
            }
            #frogChillVideoWrap:fullscreen #frogChillFsNativeBtn,
            #frogChillVideoWrap:-webkit-full-screen #frogChillFsNativeBtn {
                display: none !important;
            }
            #frogChillVideoWrap:fullscreen #frogChillFsOverlay,
            #frogChillVideoWrap:-webkit-full-screen #frogChillFsOverlay,
            #frogChillPlayer.is-fs-fallback #frogChillFsOverlay,
            #frogChillVideoWrap:fullscreen #frogChillFsTopExitBtn,
            #frogChillVideoWrap:-webkit-full-screen #frogChillFsTopExitBtn,
            #frogChillPlayer.is-fs-fallback #frogChillFsTopExitBtn {
                display: inline-flex;
            }
            #frogChillPlayer.is-fs-fallback {
                inset: 0 !important; width: 100vw !important; height: 100vh !important;
                max-width: none !important; max-height: none !important;
                padding: 0 !important; border: 0 !important; border-radius: 0 !important;
                background: #000 !important; backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important; transform: none !important;
                z-index: 9999 !important; gap: 0 !important;
            }
            #frogChillPlayer.is-fs-fallback .fcp-full,
            #frogChillPlayer.is-fs-fallback .fcp-mini {
                display: none !important;
            }
            #frogChillPlayer.is-fs-fallback #frogChillVideoWrap {
                position: relative !important; left: auto !important; top: auto !important;
                width: 100% !important; height: 100% !important; aspect-ratio: auto !important;
                opacity: 1 !important; pointer-events: auto !important;
                border: 0 !important; border-radius: 0 !important; background: #000 !important;
            }
            .fcp-controls { display: flex; align-items: center; gap: 6px; }
            .fcp-play-btn {
                min-width: 36px; height: 34px; border-radius: 10px;
                border: 1px solid rgba(56, 189, 248, 0.6); background: rgba(56, 189, 248, 0.16);
                color: #fff; cursor: pointer; font-size: 0.9rem; font-weight: 800;
                display: inline-flex; align-items: center; justify-content: center; transition: 0.15s;
            }
            .fcp-play-btn:hover { background: rgba(56, 189, 248, 0.3); }
            .fcp-seek-row { display: flex; align-items: center; gap: 8px; }
            .fcp-time {
                font-size: 0.66rem; color: #a1a1aa; font-family: monospace;
                min-width: 34px; font-variant-numeric: tabular-nums; flex-shrink: 0;
            }
            .fcp-time.end { text-align: right; }
            #frogChillPlayer input.fcp-seek {
                flex: 1; width: auto; min-width: 0; height: 6px; accent-color: #38bdf8;
                cursor: pointer; background: transparent; margin: 0; padding: 0; border: none; border-radius: 0;
            }
            #frogChillPlayer input.fcp-seek:disabled { opacity: 0.35; cursor: default; }
            #frogChillPlayer input.fcp-vol {
                flex: 1; width: auto; min-width: 60px; accent-color: #38bdf8; cursor: pointer;
                background: transparent; margin: 0 0 0 2px; padding: 0; border: none; border-radius: 0;
            }
            #frogChillPlaylistWrap {
                display: none; flex-direction: column; gap: 6px;
                border-top: 1px solid #27272a; padding-top: 8px;
            }
            #frogChillPlayer.show-playlist:not(.is-mini) #frogChillPlaylistWrap { display: flex; }
            .fcp-pl-head {
                display: flex; align-items: center; justify-content: space-between;
                font-size: 0.66rem; font-weight: 800; letter-spacing: 0.8px;
                text-transform: uppercase; color: #71717a; padding: 0 2px;
            }
            #frogChillPlaylistList {
                display: flex; flex-direction: column; gap: 4px;
                max-height: min(210px, 28vh); overflow-y: auto; padding-right: 2px;
                scrollbar-width: thin; scrollbar-color: #3f3f46 transparent;
            }
            .fcp-pl-item {
                width: 100%; display: flex; align-items: center; gap: 8px; padding: 5px 6px;
                border-radius: 8px; border: 1px solid transparent; background: rgba(255, 255, 255, 0.02);
                color: #d4d4d8; cursor: pointer; text-align: left; transition: 0.14s; font-family: inherit;
            }
            .fcp-pl-item:hover { background: #18181b; border-color: #3f3f46; color: #fff; }
            .fcp-pl-item.active { background: rgba(56, 189, 248, 0.14); border-color: rgba(56, 189, 248, 0.55); color: #fff; }
            .fcp-pl-idx {
                font-size: 0.65rem; font-family: monospace; color: #71717a;
                width: 18px; text-align: right; flex-shrink: 0;
            }
            .fcp-pl-item.active .fcp-pl-idx { color: #38bdf8; font-weight: 800; }
            .fcp-pl-thumb {
                width: 38px; height: 22px; border-radius: 4px; object-fit: cover;
                background: #111; flex-shrink: 0; border: 1px solid #27272a;
            }
            .fcp-pl-meta { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 1px; }
            .fcp-pl-title {
                font-size: 0.74rem; font-weight: 600; white-space: nowrap;
                overflow: hidden; text-overflow: ellipsis; color: inherit;
            }
            .fcp-pl-author {
                font-size: 0.63rem; color: #71717a; white-space: nowrap;
                overflow: hidden; text-overflow: ellipsis;
            }
            .fcp-pl-empty { font-size: 0.74rem; color: #71717a; text-align: center; padding: 14px 8px; }
            .fcp-mini .fcp-title { max-width: 120px; font-size: 0.74rem; }
            @media (max-width: 768px) {
                #frogChillPlayer { bottom: 12px; right: 12px; left: 12px; width: auto; max-width: none; max-height: calc(100vh - 24px); }
                #frogChillPlayer.is-mini { left: auto; right: 12px; width: auto; max-width: calc(100vw - 24px); }
            }

            /* Global Cross-Page Pomodoro Floating Pill & Alarm */
            #frogPomoPill {
                position: fixed; bottom: 16px; left: 16px; z-index: 3560;
                display: none; align-items: center; gap: 8px;
                background: rgba(24, 24, 27, 0.96);
                backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
                border: 1px solid #22c55e; border-radius: 999px;
                padding: 6px 10px 6px 11px;
                box-shadow: 0 10px 28px rgba(0, 0, 0, 0.68);
                color: #fafafa;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            }
            #frogPomoPill.is-visible { display: inline-flex; }
            #frogPomoPill.is-paused { border-color: #facc15; }
            .fpomo-dot {
                width: 8px; height: 8px; border-radius: 50%; background: #22c55e;
                box-shadow: 0 0 8px rgba(34, 197, 94, 0.7); flex-shrink: 0;
                animation: frogSyncPulse 1.4s ease-in-out infinite;
            }
            #frogPomoPill.is-paused .fpomo-dot {
                background: #facc15; box-shadow: none; animation: none;
            }
            .fpomo-jump {
                background: none; border: none; color: #fafafa; cursor: pointer;
                display: inline-flex; align-items: center; gap: 6px; padding: 2px 2px;
                font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                font-size: 0.84rem; font-weight: 800; font-variant-numeric: tabular-nums;
            }
            .fpomo-jump:hover { color: #86efac; }
            .fpomo-btn {
                width: 26px; height: 26px; border-radius: 50%;
                border: 1px solid #3f3f46; background: #111114; color: #e4e4e7;
                cursor: pointer; font-size: 0.7rem; font-weight: 800; line-height: 1;
                display: inline-flex; align-items: center; justify-content: center;
                padding: 0; transition: 0.14s;
            }
            .fpomo-btn:hover { background: #27272a; color: #fff; border-color: #71717a; }
            .fpomo-btn.stop:hover { border-color: #ef4444; color: #fca5a5; }
            #frogPomoAlarmModal {
                position: fixed; inset: 0; z-index: 6500;
                display: none; align-items: center; justify-content: center;
                background: rgba(0, 0, 0, 0.84); padding: 18px;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            }
            #frogPomoAlarmModal.open { display: flex; }
            .fpomo-alarm-box {
                background: #18181b; border: 1px solid #22c55e; border-radius: 16px;
                padding: 24px 28px; text-align: center; max-width: 340px; width: 100%;
                box-shadow: 0 20px 50px rgba(0, 0, 0, 0.85);
                display: flex; flex-direction: column; gap: 12px; align-items: center;
            }
            .fpomo-alarm-title { font-size: 1.3rem; font-weight: 900; color: #fff; margin: 0; }
            .fpomo-alarm-sub { font-size: 0.86rem; color: #a1a1aa; margin: 0; }
            .fpomo-alarm-btn {
                background: #22c55e; color: #052e16; border: none; border-radius: 10px;
                padding: 10px 24px; font-size: 0.9rem; font-weight: 900; cursor: pointer;
            }
            .fpomo-alarm-btn:hover { opacity: 0.92; }
            @media (max-width: 768px) {
                #frogPomoPill { bottom: 12px; left: 12px; }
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
            <button type="button" id="frogDesktopMusicBtn" title="Chill YouTube Playlist" aria-label="Chill YouTube Playlist"><span class="fdn-music-icon" aria-hidden="true">🎵</span></button>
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
            <button type="button" id="fmnChillBtn" class="fmn-chill-btn"><span id="fmnChillLabel">🎵 Chill Radio</span><span id="fmnChillBadge" style="font-size:0.68rem;opacity:0.8;">Open</span></button>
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

        const chillPlayerEl = document.createElement('aside');
        chillPlayerEl.id = 'frogChillPlayer';
        chillPlayerEl.setAttribute('aria-label', 'Chill Playlist Player');
        chillPlayerEl.innerHTML = `
            <div class="fcp-full fcp-top-section">
                <div class="fcp-head">
                    <div class="fcp-head-left">
                        <span id="frogChillDot" class="fcp-dot"></span>
                        <button type="button" id="frogChillSettingsBtn" class="fcp-icon-btn" title="Playlist & Title Settings" aria-label="Playlist and Title Settings">⚙</button>
                        <button type="button" id="frogChillVideoBtn" class="fcp-icon-btn" title="Toggle Video Preview">🎬</button>
                        <button type="button" id="frogChillListBtn" class="fcp-icon-btn" title="Expand Playlist" aria-label="Expand Playlist">☰</button>
                    </div>
                    <div class="fcp-head-btns">
                        <button type="button" id="frogChillMinBtn" class="fcp-icon-btn" title="Minimize">─</button>
                        <button type="button" id="frogChillFsBtn" class="fcp-icon-btn" title="Fullscreen Video" aria-label="Fullscreen Video">⛶</button>
                        <button type="button" id="frogChillPopBtn" class="fcp-icon-btn" title="Pop-out YouTube Window">↗</button>
                        <button type="button" id="frogChillCloseBtn" class="fcp-icon-btn" title="Close Player">✕</button>
                    </div>
                </div>
                <div id="frogChillSettingsWrap" aria-label="Mini-Player Settings">
                    <div class="fcp-set-label">Channel</div>
                    <div id="frogChillChannelTabs" class="fcp-seg-row">
                        <button type="button" class="fcp-seg-btn" data-channel="stretch">Stretch</button>
                        <button type="button" class="fcp-seg-btn" data-channel="meditate">Meditate</button>
                        <button type="button" class="fcp-seg-btn" data-channel="chill">Chill</button>
                    </div>
                    <div class="fcp-set-label" id="frogChillUrlLabel">YouTube URL</div>
                    <div class="fcp-url-row">
                        <input type="text" id="frogChillUrlInput" class="fcp-url-input" placeholder="Paste YouTube playlist or video URL..." aria-label="Channel YouTube URL">
                        <button type="button" id="frogChillUrlSaveBtn" class="fcp-mini-action-btn">Save</button>
                        <button type="button" id="frogChillUrlResetBtn" class="fcp-mini-action-btn ghost" title="Reset channel URL to default">↺</button>
                    </div>
                    <div id="frogChillUrlMsg" class="fcp-url-msg"></div>
                    <div class="fcp-set-label">Title Position</div>
                    <div id="frogChillTitlePosGroup" class="fcp-seg-row">
                        <button type="button" class="fcp-seg-btn" data-title-pos="above">Above Video</button>
                        <button type="button" class="fcp-seg-btn" data-title-pos="below">Below Video</button>
                        <button type="button" class="fcp-seg-btn" data-title-pos="hidden">Hidden</button>
                    </div>
                    <div class="fcp-set-label">Start on Open</div>
                    <div id="frogChillStartShuffleGroup" class="fcp-seg-row two-col">
                        <button type="button" class="fcp-seg-btn" data-start-shuffled="false">In Order</button>
                        <button type="button" class="fcp-seg-btn" data-start-shuffled="true">🔀 Shuffled</button>
                    </div>
                </div>
            </div>
            <div id="frogChillVideoWrap" tabindex="-1">
                <div id="frogChillYtMount"></div>
                <button type="button" id="frogChillVideoCornerFsBtn" title="Fullscreen Video" aria-label="Fullscreen Video">⛶</button>
                <button type="button" id="frogChillFsTopExitBtn" title="Exit Fullscreen (Esc)" aria-label="Exit Fullscreen">✕ Exit</button>
                <div id="frogChillFsOverlay" aria-label="Fullscreen Controls">
                    <button type="button" id="frogChillFsPrevBtn" class="fcp-icon-btn" title="Previous Track">⏮</button>
                    <button type="button" id="frogChillFsPlayBtn" class="fcp-play-btn" title="Play / Pause">▶</button>
                    <button type="button" id="frogChillFsNextBtn" class="fcp-icon-btn" title="Next Track">⏭</button>
                    <button type="button" id="frogChillFsNativeBtn" class="fcp-icon-btn" title="Expand to Monitor Fullscreen" aria-label="Expand to Monitor Fullscreen">⛶</button>
                    <button type="button" id="frogChillFsExitBtn" class="fcp-icon-btn" title="Exit Fullscreen (Esc)" aria-label="Exit Fullscreen">✕</button>
                </div>
            </div>
            <div id="frogChillTitleWrap" class="fcp-full fcp-title-wrap">
                <div id="frogChillTitle" class="fcp-title fcp-title-centered" role="button" tabindex="0" aria-expanded="false" title="Click to show full title">Chill Playlist</div>
            </div>
            <div class="fcp-full fcp-bottom-section">
                <div class="fcp-controls">
                    <button type="button" id="frogChillPrevBtn" class="fcp-icon-btn" title="Previous Track">⏮</button>
                    <button type="button" id="frogChillPlayBtn" class="fcp-play-btn" title="Play / Pause">▶</button>
                    <button type="button" id="frogChillNextBtn" class="fcp-icon-btn" title="Next Track">⏭</button>
                    <button type="button" id="frogChillShuffleBtn" class="fcp-icon-btn active" title="Toggle Shuffle">🔀</button>
                    <input type="range" id="frogChillVol" class="fcp-vol" min="0" max="100" value="65" aria-label="Playlist Volume">
                </div>
                <div class="fcp-seek-row">
                    <span id="frogChillCurTime" class="fcp-time">0:00</span>
                    <input type="range" id="frogChillSeek" class="fcp-seek" min="0" max="100" value="0" step="1" aria-label="Seek Track Position" disabled>
                    <span id="frogChillDurTime" class="fcp-time end">--:--</span>
                </div>
                <div id="frogChillPlaylistWrap" aria-label="Playlist Tracks">
                    <div class="fcp-pl-head">
                        <span id="frogChillPlaylistHeading">Playlist</span>
                        <span id="frogChillPlaylistCount">Loading...</span>
                    </div>
                    <div id="frogChillPlaylistList">
                        <div class="fcp-pl-empty">Loading playlist...</div>
                    </div>
                </div>
            </div>
            <div class="fcp-mini">
                <span id="frogChillMiniDot" class="fcp-dot"></span>
                <span id="frogChillMiniTitle" class="fcp-title">Chill Playlist</span>
                <button type="button" id="frogChillMiniPlayBtn" class="fcp-icon-btn" title="Play / Pause">▶</button>
                <button type="button" id="frogChillMiniNextBtn" class="fcp-icon-btn" title="Next Track">⏭</button>
                <button type="button" id="frogChillExpandBtn" class="fcp-icon-btn" title="Expand">▢</button>
                <button type="button" id="frogChillMiniCloseBtn" class="fcp-icon-btn" title="Close Player">✕</button>
            </div>
        `;

        const pomoPill = document.createElement('div');
        pomoPill.id = 'frogPomoPill';
        pomoPill.setAttribute('aria-label', 'Active Pomodoro Timer');
        pomoPill.innerHTML = `
            <span class="fpomo-dot" aria-hidden="true"></span>
            <button type="button" id="frogPomoJumpBtn" class="fpomo-jump" title="Open Daily page"><span id="frogPomoTime">25:00</span></button>
            <button type="button" id="frogPomoToggleBtn" class="fpomo-btn" title="Pause / Resume" aria-label="Pause or resume Pomodoro">⏸</button>
            <button type="button" id="frogPomoStopBtn" class="fpomo-btn stop" title="Stop Timer" aria-label="Stop Pomodoro">✕</button>
        `;

        const pomoAlarmModal = document.createElement('div');
        pomoAlarmModal.id = 'frogPomoAlarmModal';
        pomoAlarmModal.setAttribute('role', 'alertdialog');
        pomoAlarmModal.setAttribute('aria-modal', 'true');
        pomoAlarmModal.innerHTML = `
            <div class="fpomo-alarm-box">
                <h3 class="fpomo-alarm-title">Pomodoro Complete!</h3>
                <p class="fpomo-alarm-sub">Frog time is over. Take a breath.</p>
                <button type="button" id="frogPomoAlarmDismissBtn" class="fpomo-alarm-btn">Stop Alarm</button>
            </div>
        `;

        document.body.prepend(pomoAlarmModal);
        document.body.prepend(pomoPill);
        document.body.prepend(chillPlayerEl);
        document.body.prepend(mobPanel);
        document.body.prepend(mobBackdrop);
        document.body.prepend(mobBtn);
        document.body.prepend(syncPopover);
        document.body.prepend(pullTab);
        document.body.prepend(barWrap);

        const linksWrap = document.getElementById('frogDesktopLinks');
        const mobileLinksWrap = document.getElementById('frogMobileLinks');

        let activeFile = currentFile;
        let shellActive = false;
        let shellFrame = null;
        let suppressClickUntil = 0;

        function renderDesktopLinks() {
            if (!linksWrap) return;
            linksWrap.innerHTML = getVisibleOrderedPages()
                .map(p => `<a href="${p.file}" class="fdn-link ${p.file === activeFile ? 'active' : ''}" draggable="true" data-file="${p.file}" title="Click to open · Drag to reorder">${p.short}</a>`)
                .join('');
        }

        function renderMobileLinks() {
            if (!mobileLinksWrap) return;
            mobileLinksWrap.innerHTML = getVisibleOrderedPages()
                .map(p => `<a href="${p.file}" class="fmn-item ${p.file === activeFile ? 'active' : ''}">${p.label}</a>`)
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
                const visibleOrder = Array.from(linksWrap.querySelectorAll('.fdn-link')).map(el => el.dataset.file);
                if (visibleOrder.join('|') !== startOrder.join('|')) {
                    const fullOrder = getOrderedPages().map(p => p.file);
                    const visSet = new Set(visibleOrder);
                    let vIdx = 0;
                    const mergedOrder = fullOrder.map(f => visSet.has(f) ? visibleOrder[vIdx++] : f);
                    savePageOrder(mergedOrder);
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

        window.addEventListener('frog-nav-visibility-changed', () => {
            renderDesktopLinks();
            renderMobileLinks();
        });

        window.addEventListener('frog-live-sync-applied', () => {
            syncHiddenTabsFromMaster();
            renderDesktopLinks();
            renderMobileLinks();
        });

        window.addEventListener('storage', (e) => {
            if (e.key === ORDER_KEY || e.key === HIDDEN_TABS_KEY || e.key === 'discipline_v12') {
                if (e.key === 'discipline_v12') syncHiddenTabsFromMaster();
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
            if (shellActive && shellFrame && shellFrame.contentWindow) {
                try { shellFrame.contentWindow.postMessage({ type: 'frog-bar-state', hidden: isHidden }, window.location.origin); } catch (e) {}
            }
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
            const goTarget = () => {
                if (shellActive || chillOpen) {
                    navigateInShell('data.html', '#cloudAuthBox', true);
                } else {
                    window.location.href = 'data.html#cloudAuthBox';
                }
            };
            if (st && st.authUser) {
                goTarget();
                return;
            }
            if (window.FrogLiveSync && typeof window.FrogLiveSync.signInWithGoogle === 'function') {
                window.FrogLiveSync.signInWithGoogle().catch(goTarget);
            } else {
                goTarget();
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
                if (typeof exitVideoFullscreen === 'function' && isVideoFullscreen()) {
                    exitVideoFullscreen();
                }
                if (mobPanel.classList.contains('open')) setMobileOpen(false);
                if (syncPopover.classList.contains('open')) setPopoverOpen(false);
            }
        }, true);
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && typeof exitVideoFullscreen === 'function' && isVideoFullscreen()) {
                exitVideoFullscreen();
            }
        }, true);

        // --- Persistent Shell Navigation + Floating YouTube Multi-Channel Player ---
        let chillPrefs = (function () {
            const initChannel = getMusicBtnChannel();
            const defaults = {
                volume: 65,
                shuffle: true,
                minimized: false,
                showVideo: false,
                showPlaylist: false,
                showSettings: false,
                channel: initChannel
            };
            try {
                const s = JSON.parse(localStorage.getItem(CHILL_PREFS_KEY));
                if (s && typeof s === 'object') {
                    return {
                        volume: Math.max(0, Math.min(100, Number.isFinite(Number(s.volume)) ? Number(s.volume) : 65)),
                        shuffle: s.shuffle !== false,
                        minimized: Boolean(s.minimized),
                        showVideo: Boolean(s.showVideo),
                        showPlaylist: Boolean(s.showPlaylist),
                        showSettings: false,
                        channel: initChannel
                    };
                }
            } catch (e) {}
            return defaults;
        })();

        function saveChillPrefs() {
            try {
                const toSave = {
                    volume: chillPrefs.volume,
                    shuffle: chillPrefs.shuffle,
                    minimized: chillPrefs.minimized,
                    showVideo: chillPrefs.showVideo,
                    showPlaylist: chillPrefs.showPlaylist,
                    channel: chillPrefs.channel
                };
                localStorage.setItem(CHILL_PREFS_KEY, JSON.stringify(toSave));
            } catch (e) {}
        }

        function getActiveChannel() {
            return isValidChannel(chillPrefs.channel) ? chillPrefs.channel : 'chill';
        }

        function getActiveChannelLabel(ch) {
            const key = isValidChannel(ch) ? ch : getActiveChannel();
            return FrogPlayerConfigApi.getLabel(key);
        }

        function getChannelSource(ch) {
            const key = isValidChannel(ch) ? ch : getActiveChannel();
            const raw = FrogPlayerConfigApi.getPlaylist(key);
            return parseYouTubeSource(raw) || { empty: true, listId: '', videoId: '', url: '' };
        }

        function getCachedPlaylistIdsByList(listId) {
            const clean = String(listId || '').trim();
            if (!clean) return [];
            try {
                const map = JSON.parse(localStorage.getItem(PLAYER_LIST_CACHE_MAP_KEY) || '{}');
                if (map && typeof map === 'object' && Array.isArray(map[clean])) {
                    return map[clean].filter((id) => YT_ID_RE.test(String(id || '')));
                }
                if (clean === 'PLWGC5pHwnCsrfo7aIeWRw-taMn79IBfdl') {
                    const legacy = JSON.parse(localStorage.getItem(CHILL_LIST_CACHE_KEY));
                    if (Array.isArray(legacy)) return legacy.filter((id) => YT_ID_RE.test(String(id || '')));
                }
            } catch (e) {}
            return [];
        }

        function saveCachedPlaylistIdsByList(listId, ids) {
            const clean = String(listId || '').trim();
            if (!clean || !Array.isArray(ids)) return;
            try {
                const map = JSON.parse(localStorage.getItem(PLAYER_LIST_CACHE_MAP_KEY) || '{}');
                const nextMap = (map && typeof map === 'object' && !Array.isArray(map)) ? map : {};
                nextMap[clean] = ids;
                localStorage.setItem(PLAYER_LIST_CACHE_MAP_KEY, JSON.stringify(nextMap));
                if (clean === 'PLWGC5pHwnCsrfo7aIeWRw-taMn79IBfdl') {
                    localStorage.setItem(CHILL_LIST_CACHE_KEY, JSON.stringify(ids));
                }
            } catch (e) {}
        }

        let chillOpen = false;
        let chillPlaying = false;
        let chillFsFallback = false;
        let nativeFsEntered = false;
        let ytPlayer = null;
        let ytApiLoading = false;
        let ytReady = false;
        let ytInstanceSeq = 0;
        let ytInstanceListId = '';
        let urlInputDirty = false;
        let consecutiveErrors = 0;
        let chillSeekTimer = null;
        let chillIsSeeking = false;
        const YT_ID_RE = /^[a-zA-Z0-9_-]{6,20}$/;
        let chillPlaylistIds = (function () {
            const src = getChannelSource(getActiveChannel());
            if (src.listId) return getCachedPlaylistIdsByList(src.listId);
            if (src.videoId) return [src.videoId];
            return [];
        })();
        let chillCurrentVid = '';
        let chillPendingVid = '';
        let chillPendingStartShuffle = false;
        let chillExpectedVid = '';
        let chillLoadedSourceKey = '';
        let chillPlayHistory = [];
        let chillShuffleVisited = new Set();
        let chillAutoAdvanceLock = false;
        let renderedPlaylistSig = '';
        let chillMetaFetching = new Set();
        let chillMetaSessionSkipped = new Set();
        let chillMetaQueueRunning = false;

        function saveChillPlaylistIds() {
            const src = getChannelSource(getActiveChannel());
            if (src.listId) {
                saveCachedPlaylistIdsByList(src.listId, chillPlaylistIds);
            }
        }

        let chillTrackMeta = (function () {
            try {
                const raw = JSON.parse(localStorage.getItem(CHILL_META_CACHE_KEY));
                if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
            } catch (e) {}
            return {};
        })();

        function saveChillTrackMeta() {
            try { localStorage.setItem(CHILL_META_CACHE_KEY, JSON.stringify(chillTrackMeta)); } catch (e) {}
        }

        function setTrackMeta(vid, title, author) {
            if (!YT_ID_RE.test(String(vid || ''))) return false;
            const cleanTitle = String(title || '').trim();
            const cleanAuthor = String(author || '').trim();
            if (!cleanTitle) return false;
            const prev = chillTrackMeta[vid];
            if (prev && !prev.unavailable && prev.title === cleanTitle && prev.author === cleanAuthor) return false;
            chillTrackMeta[vid] = { title: cleanTitle, author: cleanAuthor };
            return true;
        }

        function setTrackUnavailable(vid) {
            if (!YT_ID_RE.test(String(vid || ''))) return false;
            const prev = chillTrackMeta[vid];
            if (prev && prev.unavailable) return false;
            chillTrackMeta[vid] = { unavailable: true };
            return true;
        }

        function formatChillTime(sec) {
            const total = Math.max(0, Math.floor(Number(sec) || 0));
            const h = Math.floor(total / 3600);
            const m = Math.floor((total % 3600) / 60);
            const s = total % 60;
            const sPad = s < 10 ? ('0' + s) : String(s);
            if (h > 0) {
                const mPad = m < 10 ? ('0' + m) : String(m);
                return h + ':' + mPad + ':' + sPad;
            }
            return m + ':' + sPad;
        }

        function updateChillProgress() {
            const seekEl = document.getElementById('frogChillSeek');
            const curEl = document.getElementById('frogChillCurTime');
            const durEl = document.getElementById('frogChillDurTime');
            if (!seekEl || !curEl || !durEl) return;

            let dur = 0;
            let cur = 0;
            if (ytReady && ytPlayer && typeof ytPlayer.getDuration === 'function') {
                try { dur = Number(ytPlayer.getDuration()) || 0; } catch (e) { dur = 0; }
                try { cur = typeof ytPlayer.getCurrentTime === 'function' ? (Number(ytPlayer.getCurrentTime()) || 0) : 0; } catch (e) { cur = 0; }
            }

            if (dur > 0) {
                const maxSec = Math.floor(dur);
                seekEl.disabled = false;
                seekEl.max = String(maxSec);
                durEl.textContent = formatChillTime(dur);
                if (!chillIsSeeking) {
                    const curSec = Math.max(0, Math.min(maxSec, Math.floor(cur)));
                    seekEl.value = String(curSec);
                    curEl.textContent = formatChillTime(curSec);
                }
            } else {
                seekEl.disabled = true;
                seekEl.value = '0';
                curEl.textContent = chillPlaying ? 'LIVE' : '0:00';
                durEl.textContent = '--:--';
            }
        }

        function startChillProgressTimer() {
            if (chillSeekTimer) return;
            updateChillProgress();
            chillSeekTimer = setInterval(() => {
                if (chillOpen) updateChillProgress();
            }, 500);
        }

        function stopChillProgressTimer() {
            if (chillSeekTimer) {
                clearInterval(chillSeekTimer);
                chillSeekTimer = null;
            }
        }

        function setChillTitle(txt) {
            const fallback = `${getActiveChannelLabel()} Playlist`;
            const clean = String(txt || '').trim() || fallback;
            const t1 = document.getElementById('frogChillTitle');
            const t2 = document.getElementById('frogChillMiniTitle');
            if (t1) t1.textContent = clean;
            if (t2) t2.textContent = clean;
        }

        function setSettingsMsg(text, tone) {
            const msgEl = document.getElementById('frogChillUrlMsg');
            if (!msgEl) return;
            msgEl.textContent = String(text || '');
            msgEl.className = 'fcp-url-msg' + (tone ? (' ' + tone) : '');
        }

        function renderChillSettingsUI(forceInputSync) {
            const ch = getActiveChannel();
            const labels = getPlayerLabels();
            const playlists = getPlayerPlaylists();
            const titlePos = getPlayerTitlePos();

            document.querySelectorAll('#frogChillChannelTabs .fcp-seg-btn').forEach(btn => {
                const c = btn.dataset.channel;
                if (labels[c]) btn.textContent = labels[c];
                btn.classList.toggle('active', c === ch);
            });

            const urlLabel = document.getElementById('frogChillUrlLabel');
            if (urlLabel) urlLabel.textContent = `${labels[ch] || DEFAULT_PLAYER_LABELS[ch]} YouTube URL`;

            const urlInput = document.getElementById('frogChillUrlInput');
            if (urlInput) {
                const shouldSync = forceInputSync ? !urlInputDirty : (!urlInputDirty && document.activeElement !== urlInput);
                if (shouldSync) {
                    urlInput.value = playlists[ch] || '';
                }
            }

            document.querySelectorAll('#frogChillTitlePosGroup .fcp-seg-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.titlePos === titlePos);
            });

            const startShuffled = getPlayerStartShuffled();
            document.querySelectorAll('#frogChillStartShuffleGroup .fcp-seg-btn').forEach(btn => {
                const wantsShuffled = btn.dataset.startShuffled === 'true';
                btn.classList.toggle('active', wantsShuffled === startShuffled);
            });
        }

        function updatePlaylistItemElement(vid) {
            const listEl = document.getElementById('frogChillPlaylistList');
            const meta = chillTrackMeta[vid];
            if (!listEl || !meta) return;
            const row = listEl.querySelector(`.fcp-pl-item[data-vid="${vid}"]`);
            if (!row) return;
            const titleEl = row.querySelector('.fcp-pl-title');
            const authorEl = row.querySelector('.fcp-pl-author');
            if (titleEl && meta.title) titleEl.textContent = meta.title;
            if (authorEl) authorEl.textContent = meta.author || '';
        }

        function getPlayablePool() {
            return chillPlaylistIds.filter((vid) => {
                const meta = chillTrackMeta[vid];
                return YT_ID_RE.test(vid) && !(meta && meta.unavailable);
            });
        }

        function getVisiblePlaylistEntries() {
            const visible = [];
            chillPlaylistIds.forEach((vid) => {
                const meta = chillTrackMeta[vid];
                if (meta && !meta.unavailable && meta.title) {
                    visible.push({ vid, meta });
                }
            });
            return visible;
        }

        function renderChillPlaylist(scrollActiveIntoView) {
            const listEl = document.getElementById('frogChillPlaylistList');
            const countEl = document.getElementById('frogChillPlaylistCount');
            if (!listEl || !countEl) return;

            if (!chillPlaylistIds.length) {
                renderedPlaylistSig = '';
                countEl.textContent = ytReady ? 'Unavailable' : 'Loading...';
                listEl.textContent = '';
                const empty = document.createElement('div');
                empty.className = 'fcp-pl-empty';
                empty.textContent = ytReady ? 'Playlist unavailable — tap ↗ Pop-out' : 'Loading playlist...';
                listEl.appendChild(empty);
                return;
            }

            const visibleEntries = getVisiblePlaylistEntries();
            const suffix = chillMetaQueueRunning ? '…' : '';
            if (!visibleEntries.length) {
                renderedPlaylistSig = '';
                countEl.textContent = chillMetaQueueRunning ? 'Loading...' : '0 tracks';
                listEl.textContent = '';
                const empty = document.createElement('div');
                empty.className = 'fcp-pl-empty';
                empty.textContent = chillMetaQueueRunning ? 'Loading playable tracks...' : 'No playable tracks — tap ↗ Pop-out';
                listEl.appendChild(empty);
                return;
            }

            const activeDisplayIdx = visibleEntries.findIndex((entry) => entry.vid === chillCurrentVid);
            countEl.textContent = activeDisplayIdx >= 0
                ? `${activeDisplayIdx + 1} / ${visibleEntries.length}${suffix}`
                : `${visibleEntries.length} tracks${suffix}`;

            const sig = visibleEntries.map((entry) => entry.vid).join(',');
            if (sig !== renderedPlaylistSig) {
                renderedPlaylistSig = sig;
                listEl.textContent = '';
                const frag = document.createDocumentFragment();
                visibleEntries.forEach((entry, displayIdx) => {
                    const { vid, meta } = entry;
                    const isActive = displayIdx === activeDisplayIdx;
                    const item = document.createElement('button');
                    item.type = 'button';
                    item.className = 'fcp-pl-item' + (isActive ? ' active' : '');
                    item.dataset.index = String(displayIdx);
                    item.dataset.vid = vid;

                    const idxEl = document.createElement('span');
                    idxEl.className = 'fcp-pl-idx';
                    idxEl.textContent = isActive ? '▶' : String(displayIdx + 1);

                    const thumb = document.createElement('img');
                    thumb.className = 'fcp-pl-thumb';
                    thumb.src = `https://i.ytimg.com/vi/${vid}/default.jpg`;
                    thumb.alt = '';
                    thumb.loading = 'lazy';

                    const metaEl = document.createElement('span');
                    metaEl.className = 'fcp-pl-meta';

                    const titleEl = document.createElement('span');
                    titleEl.className = 'fcp-pl-title';
                    titleEl.textContent = meta.title;

                    const authorEl = document.createElement('span');
                    authorEl.className = 'fcp-pl-author';
                    authorEl.textContent = meta.author || '';

                    metaEl.appendChild(titleEl);
                    metaEl.appendChild(authorEl);
                    item.appendChild(idxEl);
                    item.appendChild(thumb);
                    item.appendChild(metaEl);

                    item.addEventListener('click', () => {
                        playTrackByVid(vid, { recordHistory: true });
                    });
                    frag.appendChild(item);
                });
                listEl.appendChild(frag);
            } else {
                const items = listEl.querySelectorAll('.fcp-pl-item');
                items.forEach((row, displayIdx) => {
                    const active = displayIdx === activeDisplayIdx;
                    row.classList.toggle('active', active);
                    const idxEl = row.querySelector('.fcp-pl-idx');
                    if (idxEl) idxEl.textContent = active ? '▶' : String(displayIdx + 1);
                });
            }

            if (scrollActiveIntoView) {
                const activeEl = listEl.querySelector('.fcp-pl-item.active');
                if (activeEl && typeof activeEl.scrollIntoView === 'function') {
                    activeEl.scrollIntoView({ block: 'nearest' });
                }
            }
        }

        function playTrackByVid(vid, opts) {
            const cleanVid = String(vid || '').trim();
            if (!YT_ID_RE.test(cleanVid)) return;
            const o = opts && typeof opts === 'object' ? opts : {};
            if (o.recordHistory && chillCurrentVid && chillCurrentVid !== cleanVid) {
                if (chillPlayHistory[chillPlayHistory.length - 1] !== chillCurrentVid) {
                    chillPlayHistory.push(chillCurrentVid);
                    if (chillPlayHistory.length > 100) {
                        chillPlayHistory = chillPlayHistory.slice(chillPlayHistory.length - 100);
                    }
                }
            }
            chillCurrentVid = cleanVid;
            chillExpectedVid = cleanVid;
            chillShuffleVisited.add(cleanVid);
            chillAutoAdvanceLock = false;

            const cachedMeta = chillTrackMeta[cleanVid];
            if (cachedMeta && cachedMeta.title) {
                setChillTitle(cachedMeta.title);
            }
            renderChillPlaylist(Boolean(o.scrollIntoView));
            syncChillUI();

            if (ytReady && ytPlayer && typeof ytPlayer.loadVideoById === 'function') {
                chillPendingVid = '';
                try { ytPlayer.loadVideoById({ videoId: cleanVid, startSeconds: 0 }); } catch (e) {}
            } else {
                chillPendingVid = cleanVid;
                ensureYouTubeApiAndPlayer();
            }
        }

        function playNextTrack() {
            const pool = getPlayablePool();
            if (!pool.length) {
                if (ytReady && ytPlayer && typeof ytPlayer.nextVideo === 'function') {
                    try { ytPlayer.nextVideo(); } catch (e) {}
                }
                return;
            }
            let nextVid = '';
            if (chillPrefs.shuffle) {
                let candidates = pool.filter((v) => v !== chillCurrentVid && !chillShuffleVisited.has(v));
                if (!candidates.length) {
                    chillShuffleVisited.clear();
                    if (chillCurrentVid && pool.length > 1) chillShuffleVisited.add(chillCurrentVid);
                    candidates = pool.filter((v) => v !== chillCurrentVid);
                }
                if (!candidates.length) candidates = pool;
                nextVid = candidates[Math.floor(Math.random() * candidates.length)];
            } else {
                const curIdx = pool.indexOf(chillCurrentVid);
                nextVid = curIdx >= 0 ? pool[(curIdx + 1) % pool.length] : pool[0];
            }
            if (nextVid) {
                playTrackByVid(nextVid, { recordHistory: true });
            }
        }

        function playPrevTrack() {
            while (chillPlayHistory.length > 0) {
                const prevVid = chillPlayHistory.pop();
                const meta = prevVid ? chillTrackMeta[prevVid] : null;
                if (prevVid && YT_ID_RE.test(prevVid) && prevVid !== chillCurrentVid && !(meta && meta.unavailable)) {
                    playTrackByVid(prevVid, { recordHistory: false });
                    return;
                }
            }
            const pool = getPlayablePool();
            if (!pool.length) {
                if (ytReady && ytPlayer && typeof ytPlayer.previousVideo === 'function') {
                    try { ytPlayer.previousVideo(); } catch (e) {}
                }
                return;
            }
            const curIdx = pool.indexOf(chillCurrentVid);
            const prevIdx = curIdx <= 0 ? (pool.length - 1) : (curIdx - 1);
            const fallbackVid = pool[prevIdx];
            if (fallbackVid) {
                playTrackByVid(fallbackVid, { recordHistory: false });
            }
        }

        async function fetchSingleTrackMeta(vid) {
            const ytWatchUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(vid);
            const oembedUrl = 'https://www.youtube.com/oembed?url=' + encodeURIComponent(ytWatchUrl) + '&format=json';
            let transientFailure = false;
            try {
                const res = await fetch(oembedUrl);
                if (res.status === 400 || res.status === 401 || res.status === 403 || res.status === 404) {
                    return { unavailable: true };
                }
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.title) {
                        return { title: String(data.title), author: String(data.author_name || ''), unavailable: false };
                    }
                    return { unavailable: true };
                }
                transientFailure = true;
            } catch (e) {
                transientFailure = true;
            }

            if (transientFailure) {
                try {
                    const res2 = await fetch('https://noembed.com/embed?url=' + encodeURIComponent(ytWatchUrl));
                    if (res2.ok) {
                        const data2 = await res2.json();
                        if (data2 && data2.error) return { unavailable: true };
                        if (data2 && data2.title) {
                            return { title: String(data2.title), author: String(data2.author_name || ''), unavailable: false };
                        }
                    }
                } catch (e) {}
            }
            return null;
        }

        async function hydrateChillPlaylistTitles() {
            if (chillMetaQueueRunning || !chillPlaylistIds.length) return;
            chillMetaQueueRunning = true;
            renderChillPlaylist(false);
            try {
                while (chillPrefs.showPlaylist && chillOpen) {
                    const ordered = [];
                    const curIdx = chillCurrentVid ? chillPlaylistIds.indexOf(chillCurrentVid) : -1;
                    const start = Math.max(0, curIdx);
                    for (let i = start; i < chillPlaylistIds.length; i++) ordered.push(chillPlaylistIds[i]);
                    for (let i = 0; i < start; i++) ordered.push(chillPlaylistIds[i]);

                    const batch = ordered.filter((vid) => {
                        const meta = chillTrackMeta[vid];
                        return YT_ID_RE.test(vid) && !chillMetaFetching.has(vid) && !chillMetaSessionSkipped.has(vid) && !(meta && (meta.title || meta.unavailable));
                    }).slice(0, 8);

                    if (!batch.length) break;
                    batch.forEach((vid) => chillMetaFetching.add(vid));

                    let changed = false;
                    await Promise.all(batch.map(async (vid) => {
                        try {
                            const info = await fetchSingleTrackMeta(vid);
                            if (info && info.unavailable) {
                                if (setTrackUnavailable(vid)) changed = true;
                            } else if (info && info.title) {
                                if (setTrackMeta(vid, info.title, info.author)) {
                                    changed = true;
                                    updatePlaylistItemElement(vid);
                                }
                            } else {
                                chillMetaSessionSkipped.add(vid);
                            }
                        } finally {
                            chillMetaFetching.delete(vid);
                        }
                    }));
                    if (changed) {
                        saveChillTrackMeta();
                        renderChillPlaylist(false);
                    }
                }
            } finally {
                chillMetaQueueRunning = false;
                renderChillPlaylist(false);
            }
        }

        function refreshChillPlaylistFromPlayer(scrollActiveIntoView) {
            const activeSrc = getChannelSource(getActiveChannel());
            if (activeSrc.empty) {
                renderChillPlaylist(false);
                return;
            }
            if (ytReady && ytPlayer) {
                if (activeSrc.listId && ytInstanceListId === activeSrc.listId) {
                    try {
                        const rawList = typeof ytPlayer.getPlaylist === 'function' ? ytPlayer.getPlaylist() : null;
                        if (Array.isArray(rawList) && rawList.length > 0) {
                            const filtered = rawList.filter((id) => YT_ID_RE.test(String(id || '')));
                            if (filtered.length > 0 && filtered.join(',') !== chillPlaylistIds.join(',')) {
                                chillPlaylistIds = filtered;
                                saveCachedPlaylistIdsByList(activeSrc.listId, filtered);
                            }
                        }
                    } catch (e) {}
                } else if (activeSrc.videoId && !activeSrc.listId && (!chillPlaylistIds.length || chillPlaylistIds[0] !== activeSrc.videoId)) {
                    chillPlaylistIds = [activeSrc.videoId];
                }

                try {
                    const info = typeof ytPlayer.getVideoData === 'function' ? ytPlayer.getVideoData() : null;
                    if (info && info.video_id && YT_ID_RE.test(info.video_id)) {
                        const acceptsVid = !chillExpectedVid || info.video_id === chillExpectedVid;
                        if (acceptsVid) {
                            chillCurrentVid = info.video_id;
                            chillShuffleVisited.add(info.video_id);
                            if (info.video_id === chillExpectedVid) chillExpectedVid = '';
                        }
                        if (info.title) {
                            if (setTrackMeta(info.video_id, info.title, info.author || '')) {
                                saveChillTrackMeta();
                                updatePlaylistItemElement(info.video_id);
                            }
                            if (acceptsVid) setChillTitle(info.title);
                        }
                    }
                } catch (e) {}
            }

            renderChillPlaylist(Boolean(scrollActiveIntoView));
            if (chillPrefs.showPlaylist && chillOpen && chillPlaylistIds.length > 0) {
                hydrateChillPlaylistTitles();
            }
        }

        function syncChillUI(forceUrlInputSync) {
            const titlePos = getPlayerTitlePos();
            const chLabel = getActiveChannelLabel();
            chillPlayerEl.classList.toggle('open', chillOpen);
            chillPlayerEl.classList.toggle('is-playing', Boolean(chillOpen && chillPlaying));
            chillPlayerEl.classList.toggle('is-mini', Boolean(chillPrefs.minimized));
            chillPlayerEl.classList.toggle('show-video', Boolean(chillPrefs.showVideo));
            chillPlayerEl.classList.toggle('show-playlist', Boolean(chillPrefs.showPlaylist));
            chillPlayerEl.classList.toggle('show-settings', Boolean(chillPrefs.showSettings));
            chillPlayerEl.classList.toggle('title-above', titlePos === 'above');
            chillPlayerEl.classList.toggle('title-hidden', titlePos === 'hidden');

            const plHeading = document.getElementById('frogChillPlaylistHeading');
            if (plHeading) plHeading.textContent = `${chLabel} Playlist`;

            const musicTargetLabel = getActiveChannelLabel(getMusicBtnChannel());
            const dBtn = document.getElementById('frogDesktopMusicBtn');
            if (dBtn) {
                dBtn.classList.toggle('is-open', chillOpen);
                dBtn.classList.toggle('is-playing', chillOpen && chillPlaying);
                dBtn.title = `${musicTargetLabel} Playlist`;
                dBtn.setAttribute('aria-label', `${musicTargetLabel} Playlist`);
            }
            const mChillBtn = document.getElementById('fmnChillBtn');
            const mChillLabel = document.getElementById('fmnChillLabel');
            const mChillBadge = document.getElementById('fmnChillBadge');
            if (mChillBtn) mChillBtn.classList.toggle('is-playing', chillOpen && chillPlaying);
            if (mChillLabel) mChillLabel.textContent = `🎵 ${musicTargetLabel} Radio`;
            if (mChillBadge) mChillBadge.textContent = chillOpen ? (chillPlaying ? 'Playing' : 'Open') : 'Open';

            const dot1 = document.getElementById('frogChillDot');
            const dot2 = document.getElementById('frogChillMiniDot');
            if (dot1) dot1.classList.toggle('playing', chillPlaying);
            if (dot2) dot2.classList.toggle('playing', chillPlaying);

            const pBtn1 = document.getElementById('frogChillPlayBtn');
            const pBtn2 = document.getElementById('frogChillMiniPlayBtn');
            const pBtnFs = document.getElementById('frogChillFsPlayBtn');
            const pIcon = chillPlaying ? '⏸' : '▶';
            if (pBtn1) pBtn1.textContent = pIcon;
            if (pBtn2) pBtn2.textContent = pIcon;
            if (pBtnFs) pBtnFs.textContent = pIcon;

            const isFs = isVideoFullscreen();
            chillPlayerEl.classList.toggle('is-fs-fallback', Boolean(chillFsFallback));
            const fsBtn = document.getElementById('frogChillFsBtn');
            if (fsBtn) {
                fsBtn.classList.toggle('active', isFs);
                fsBtn.title = isFs ? 'Exit Fullscreen' : 'Fullscreen Video';
            }
            const fsNativeBtn = document.getElementById('frogChillFsNativeBtn');
            if (fsNativeBtn) {
                const isNative = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
                fsNativeBtn.classList.toggle('active', isNative);
            }

            const setBtn = document.getElementById('frogChillSettingsBtn');
            if (setBtn) setBtn.classList.toggle('active', Boolean(chillPrefs.showSettings));
            const lBtn = document.getElementById('frogChillListBtn');
            if (lBtn) lBtn.classList.toggle('active', Boolean(chillPrefs.showPlaylist));
            const vBtn = document.getElementById('frogChillVideoBtn');
            if (vBtn) vBtn.classList.toggle('active', Boolean(chillPrefs.showVideo));
            const sBtn = document.getElementById('frogChillShuffleBtn');
            if (sBtn) sBtn.classList.toggle('active', Boolean(chillPrefs.shuffle));
            const volEl = document.getElementById('frogChillVol');
            if (volEl) volEl.value = String(chillPrefs.volume);

            renderChillSettingsUI(Boolean(forceUrlInputSync));
        }

        function destroyYtPlayerInstance() {
            ytInstanceSeq += 1;
            ytInstanceListId = '';
            ytReady = false;
            chillPlaying = false;
            if (ytPlayer) {
                try {
                    if (typeof ytPlayer.stopVideo === 'function') ytPlayer.stopVideo();
                } catch (e) {}
                try {
                    if (typeof ytPlayer.destroy === 'function') ytPlayer.destroy();
                } catch (e) {}
                ytPlayer = null;
            }
            const videoWrap = document.getElementById('frogChillVideoWrap');
            if (videoWrap && !document.getElementById('frogChillYtMount')) {
                const mount = document.createElement('div');
                mount.id = 'frogChillYtMount';
                videoWrap.prepend(mount);
            }
        }

        function createYtPlayerInstance() {
            if (ytPlayer || !(window.YT && window.YT.Player)) return;
            const src = getChannelSource(getActiveChannel());
            if (src.empty) return;
            const mySeq = ++ytInstanceSeq;
            const expectedListId = src.listId || '';
            ytInstanceListId = expectedListId;
            chillLoadedSourceKey = `${expectedListId}|${src.videoId}`;
            const playerVars = {
                autoplay: 1,
                controls: 0,
                iv_load_policy: 3,
                fs: 0,
                modestbranding: 1,
                rel: 0,
                playsinline: 1,
                origin: window.location.origin
            };
            if (expectedListId) {
                playerVars.listType = 'playlist';
                playerVars.list = expectedListId;
                if (chillPendingVid) {
                    const startIdx = chillPlaylistIds.indexOf(chillPendingVid);
                    if (startIdx >= 0) playerVars.index = startIdx;
                }
            }
            const opts = {
                width: '280',
                height: '158',
                playerVars,
                events: {
                    onReady: (ev) => {
                        if (mySeq !== ytInstanceSeq) return;
                        ytReady = true;
                        try { ev.target.setVolume(chillPrefs.volume); } catch (e) {}
                        const readySrc = getChannelSource(getActiveChannel());
                        if (readySrc.empty) {
                            try { ev.target.stopVideo(); } catch (e) {}
                            chillPlaying = false;
                            syncChillUI();
                            return;
                        }
                        if (expectedListId && readySrc.listId === expectedListId) {
                            try {
                                const rawList = typeof ev.target.getPlaylist === 'function' ? ev.target.getPlaylist() : null;
                                if (Array.isArray(rawList) && rawList.length > 0) {
                                    const filtered = rawList.filter((id) => YT_ID_RE.test(String(id || '')));
                                    if (filtered.length > 0) {
                                        chillPlaylistIds = filtered;
                                        saveCachedPlaylistIdsByList(expectedListId, filtered);
                                    }
                                }
                            } catch (e) {}
                        } else if (readySrc.videoId && !readySrc.listId) {
                            chillPlaylistIds = [readySrc.videoId];
                        }
                        if (chillPendingStartShuffle && !chillPendingVid && expectedListId) {
                            chillPendingStartShuffle = false;
                            const pick = pickRandomPlayableVid('');
                            if (pick) chillPendingVid = pick;
                        }
                        if (chillPendingVid) {
                            playTrackByVid(chillPendingVid, { recordHistory: false });
                        } else {
                            try { ev.target.playVideo(); } catch (e) {}
                        }
                        updateChillProgress();
                        refreshChillPlaylistFromPlayer(chillPrefs.showPlaylist);
                        if (!chillPlaylistIds.length) {
                            setTimeout(() => {
                                if (mySeq === ytInstanceSeq && !chillPlaylistIds.length) {
                                    refreshChillPlaylistFromPlayer(chillPrefs.showPlaylist);
                                }
                            }, 900);
                        }
                    },
                    onStateChange: (ev) => {
                        if (mySeq !== ytInstanceSeq) return;
                        const YTState = window.YT && window.YT.PlayerState;
                        if (!YTState) return;
                        if (ev.data === YTState.PLAYING) {
                            chillPlaying = true;
                            consecutiveErrors = 0;
                            chillAutoAdvanceLock = false;
                        } else if (ev.data === YTState.PAUSED) {
                            chillPlaying = false;
                        } else if (ev.data === YTState.ENDED) {
                            chillPlaying = false;
                            if (!chillAutoAdvanceLock && chillOpen) {
                                const endSrc = getChannelSource(getActiveChannel());
                                if (!endSrc.empty && (chillPlaylistIds.length > 1 || endSrc.listId)) {
                                    chillAutoAdvanceLock = true;
                                    playNextTrack();
                                    return;
                                }
                            }
                        }
                        try {
                            const info = ev.target && typeof ev.target.getVideoData === 'function' ? ev.target.getVideoData() : null;
                            if (info && info.video_id && YT_ID_RE.test(info.video_id)) {
                                const acceptsVid = !chillExpectedVid || info.video_id === chillExpectedVid || ev.data === YTState.PLAYING;
                                if (acceptsVid) {
                                    chillCurrentVid = info.video_id;
                                    chillShuffleVisited.add(info.video_id);
                                    if (info.video_id === chillExpectedVid || ev.data === YTState.PLAYING) chillExpectedVid = '';
                                    if (info.title) setChillTitle(info.title);
                                }
                            }
                        } catch (e) {}
                        updateChillProgress();
                        syncChillUI();
                        refreshChillPlaylistFromPlayer(false);
                    },
                    onError: (ev) => {
                        if (mySeq !== ytInstanceSeq) return;
                        if (ev && (ev.data === 100 || ev.data === 101 || ev.data === 150)) {
                            let badVid = '';
                            try {
                                const info = ev.target && typeof ev.target.getVideoData === 'function' ? ev.target.getVideoData() : null;
                                if (info && info.video_id) badVid = info.video_id;
                            } catch (e) {}
                            if (!badVid && chillCurrentVid) badVid = chillCurrentVid;
                            if (badVid && setTrackUnavailable(badVid)) {
                                saveChillTrackMeta();
                                renderChillPlaylist(false);
                            }
                        }
                        consecutiveErrors += 1;
                        if (consecutiveErrors < 8 && getPlayablePool().length > 1) {
                            setChillTitle('Skipping blocked track...');
                            playNextTrack();
                        } else {
                            chillPlaying = false;
                            setChillTitle('Embed unavailable — tap ↗ Pop-out');
                            syncChillUI();
                        }
                    }
                }
            };
            if (!src.listId && src.videoId) {
                opts.videoId = src.videoId;
            }
            try {
                ytPlayer = new window.YT.Player('frogChillYtMount', opts);
            } catch (e) {
                setChillTitle('Tap ↗ Pop-out to listen');
            }
        }

        function ensureYouTubeApiAndPlayer() {
            const src = getChannelSource(getActiveChannel());
            if (src.empty) return;
            if (window.YT && window.YT.Player) {
                createYtPlayerInstance();
                return;
            }
            if (ytApiLoading) return;
            ytApiLoading = true;
            const prevReady = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = function () {
                if (typeof prevReady === 'function') {
                    try { prevReady(); } catch (e) {}
                }
                createYtPlayerInstance();
            };
            const tag = document.createElement('script');
            tag.src = 'https://www.youtube.com/iframe_api';
            tag.async = true;
            tag.onerror = () => {
                setChillTitle('Offline / blocked — tap ↗ Pop-out');
            };
            document.head.appendChild(tag);
        }

        function pickRandomPlayableVid(excludeVid) {
            const pool = getPlayablePool();
            if (!pool.length) return '';
            let candidates = excludeVid ? pool.filter((v) => v !== excludeVid) : pool;
            if (!candidates.length) candidates = pool;
            return candidates[Math.floor(Math.random() * candidates.length)];
        }

        function applyActiveChannelSource(opts) {
            const o = opts && typeof opts === 'object' ? opts : {};
            const ch = getActiveChannel();
            const label = getActiveChannelLabel(ch);
            const src = getChannelSource(ch);
            const nextKey = `${src.listId}|${src.videoId}`;
            const sourceChanged = Boolean(o.forceReload || nextKey !== chillLoadedSourceKey);

            if (sourceChanged) {
                chillCurrentVid = '';
                chillPendingVid = '';
                chillPendingStartShuffle = false;
                chillExpectedVid = '';
                chillPlayHistory = [];
                chillShuffleVisited = new Set();
                chillAutoAdvanceLock = false;
                consecutiveErrors = 0;
                renderedPlaylistSig = '';
                chillMetaSessionSkipped.clear();
                destroyYtPlayerInstance();
            }

            if (src.empty) {
                chillPlaylistIds = [];
                chillLoadedSourceKey = '|';
                chillPlaying = false;
                chillPrefs.showSettings = true;
                chillPrefs.minimized = false;
                setChillTitle(`${label} — Set URL`);
                setSettingsMsg(`Paste a YouTube playlist or video URL for ${label} and tap Save.`, 'info');
                renderChillPlaylist(false);
                updateChillProgress();
                syncChillUI(true);
                return;
            }

            if (src.listId) {
                chillPlaylistIds = getCachedPlaylistIdsByList(src.listId);
            } else if (src.videoId) {
                chillPlaylistIds = [src.videoId];
            } else {
                chillPlaylistIds = [];
            }

            if (o.startShuffled && src.listId) {
                if (getPlayablePool().length > 1) {
                    const pick = pickRandomPlayableVid('');
                    if (pick) {
                        chillPendingVid = pick;
                        chillCurrentVid = pick;
                        chillExpectedVid = pick;
                        chillShuffleVisited.add(pick);
                    }
                    chillPendingStartShuffle = false;
                } else {
                    chillPendingStartShuffle = true;
                }
            } else {
                chillPendingStartShuffle = false;
            }

            setSettingsMsg('', '');
            setChillTitle(`${label} Playlist`);

            if (src.videoId && !src.listId) {
                const cached = chillTrackMeta[src.videoId];
                if (cached && cached.title) {
                    setChillTitle(cached.title);
                } else {
                    fetchSingleTrackMeta(src.videoId).then((info) => {
                        if (info && info.title) {
                            if (setTrackMeta(src.videoId, info.title, info.author)) saveChillTrackMeta();
                            if (getActiveChannel() === ch && chillCurrentVid === src.videoId) {
                                setChillTitle(info.title);
                            }
                            renderChillPlaylist(false);
                        }
                    });
                }
            }

            renderChillPlaylist(false);

            if (o.autoPlay !== false) {
                if (!ytPlayer) {
                    ensureYouTubeApiAndPlayer();
                } else if (ytReady) {
                    try { ytPlayer.playVideo(); } catch (e) {}
                }
            }
            syncChillUI(true);
        }

        function switchChannel(ch, opts) {
            if (!isValidChannel(ch)) return;
            const o = opts && typeof opts === 'object' ? opts : {};
            const changed = chillPrefs.channel !== ch;
            chillPrefs.channel = ch;
            saveChillPrefs();
            if (changed) urlInputDirty = false;
            if (changed || o.forceReload || !chillLoadedSourceKey) {
                applyActiveChannelSource({ forceReload: Boolean(changed || o.forceReload), autoPlay: o.autoPlay !== false, startShuffled: Boolean(o.startShuffled) });
            } else {
                syncChillUI(true);
            }
        }

        function openChillPlayer(channel) {
            const targetCh = (typeof channel === 'string' && isValidChannel(channel)) ? channel : '';
            const wasOpen = chillOpen;
            const shouldStartShuffled = !wasOpen && getPlayerStartShuffled();
            chillOpen = true;
            chillMetaSessionSkipped.clear();
            setMobileOpen(false);
            if (targetCh) {
                switchChannel(targetCh, { forceReload: !wasOpen || chillPrefs.channel !== targetCh, autoPlay: true, startShuffled: shouldStartShuffled });
            } else {
                const curSrc = getChannelSource(getActiveChannel());
                if (curSrc.empty) {
                    applyActiveChannelSource({ forceReload: false, autoPlay: false });
                } else if (!chillLoadedSourceKey) {
                    applyActiveChannelSource({ forceReload: true, autoPlay: true, startShuffled: shouldStartShuffled });
                } else {
                    syncChillUI(true);
                    ensureYouTubeApiAndPlayer();
                    if (shouldStartShuffled && curSrc.listId && getPlayablePool().length > 1) {
                        const pick = pickRandomPlayableVid(chillCurrentVid);
                        if (pick) playTrackByVid(pick, { recordHistory: false });
                    } else if (ytReady && ytPlayer) {
                        if (chillPendingVid) {
                            playTrackByVid(chillPendingVid, { recordHistory: false });
                        } else {
                            try { ytPlayer.playVideo(); } catch (e) {}
                            try {
                                const st = typeof ytPlayer.getPlayerState === 'function' ? ytPlayer.getPlayerState() : null;
                                if ((st === -1 || st === 0) && chillCurrentVid && typeof ytPlayer.loadVideoById === 'function') {
                                    ytPlayer.loadVideoById({ videoId: chillCurrentVid, startSeconds: 0 });
                                }
                            } catch (e) {}
                        }
                    }
                    if (ytReady && chillPrefs.showPlaylist) {
                        refreshChillPlaylistFromPlayer(true);
                    }
                }
            }
            startChillProgressTimer();
            syncChillUI();
        }

        function isVideoFullscreen() {
            return Boolean(chillFsFallback || document.fullscreenElement || document.webkitFullscreenElement);
        }

        function enterVideoFullscreen() {
            const videoWrap = document.getElementById('frogChillVideoWrap');
            if (!videoWrap) return;
            if (!chillOpen) openChillPlayer();
            const src = getChannelSource(getActiveChannel());
            if (src.empty) {
                chillPrefs.showSettings = true;
                chillPrefs.minimized = false;
                syncChillUI(true);
                setSettingsMsg(`Paste a YouTube playlist or video URL for ${getActiveChannelLabel()} first.`, 'info');
                return;
            }
            chillPrefs.showVideo = true;
            chillPrefs.minimized = false;
            saveChillPrefs();
            chillFsFallback = true;
            syncChillUI();

            // Request real monitor-sized fullscreen directly on the user click;
            // CSS .is-fs-fallback remains active as instant safety if an embedded webview ignores Fullscreen API.
            const req = videoWrap.requestFullscreen || videoWrap.webkitRequestFullscreen;
            if (typeof req === 'function') {
                try {
                    const p = req.call(videoWrap);
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                } catch (e) {}
            }
            try {
                const topExitBtn = document.getElementById('frogChillFsTopExitBtn');
                if (topExitBtn) topExitBtn.focus({ preventScroll: true });
            } catch (e) {}
        }

        function exitVideoFullscreen() {
            nativeFsEntered = false;
            chillFsFallback = false;
            const fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
            if (fsEl) {
                const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
                if (typeof exitFn === 'function') {
                    try {
                        const p = exitFn.call(document);
                        if (p && typeof p.catch === 'function') p.catch(() => {});
                    } catch (e) {}
                }
            }
            syncChillUI();
        }

        function toggleNativeMonitorFullscreen() {
            const curFs = document.fullscreenElement || document.webkitFullscreenElement || null;
            if (curFs) {
                const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
                if (typeof exitFn === 'function') {
                    try {
                        const p = exitFn.call(document);
                        if (p && typeof p.catch === 'function') p.catch(() => {});
                    } catch (e) {}
                }
                syncChillUI();
                return;
            }
            const videoWrap = document.getElementById('frogChillVideoWrap') || document.documentElement;
            const req = videoWrap && (videoWrap.requestFullscreen || videoWrap.webkitRequestFullscreen);
            if (typeof req === 'function') {
                try {
                    const p = req.call(videoWrap);
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                } catch (e) {}
            }
        }

        function toggleVideoFullscreen() {
            if (isVideoFullscreen()) exitVideoFullscreen();
            else enterVideoFullscreen();
        }

        function closeChillPlayer() {
            exitVideoFullscreen();
            chillOpen = false;
            chillPlaying = false;
            chillIsSeeking = false;
            stopChillProgressTimer();
            if (ytReady && ytPlayer) {
                try {
                    if (typeof ytPlayer.stopVideo === 'function') ytPlayer.stopVideo();
                    else if (typeof ytPlayer.pauseVideo === 'function') ytPlayer.pauseVideo();
                } catch (e) {}
            }
            syncChillUI();
        }

        function toggleChillPlayer(channel) {
            const targetCh = (typeof channel === 'string' && isValidChannel(channel)) ? channel : '';
            if (targetCh) {
                if (!chillOpen) {
                    openChillPlayer(targetCh);
                } else if (getActiveChannel() === targetCh) {
                    closeChillPlayer();
                } else {
                    openChillPlayer(targetCh);
                }
                return;
            }
            if (chillOpen) closeChillPlayer();
            else openChillPlayer(getMusicBtnChannel());
        }

        function toggleMusicBtnPlayer() {
            if (chillOpen) closeChillPlayer();
            else openChillPlayer(getMusicBtnChannel());
        }

        function toggleChillPlayPause() {
            if (!chillOpen) { openChillPlayer(); return; }
            const src = getChannelSource(getActiveChannel());
            if (src.empty) {
                chillPrefs.showSettings = true;
                syncChillUI(true);
                setSettingsMsg(`Paste a YouTube playlist or video URL for ${getActiveChannelLabel()} first.`, 'info');
                return;
            }
            if (!ytReady || !ytPlayer) { ensureYouTubeApiAndPlayer(); return; }
            try {
                if (chillPlaying) ytPlayer.pauseVideo();
                else ytPlayer.playVideo();
            } catch (e) {}
        }

        function navigateInShell(targetFile, hash, pushHistory) {
            if (!VALID_FILES.has(targetFile)) return false;
            if (!shellActive) {
                if (window.history && (!history.state || !history.state.frogShellFile)) {
                    try { history.replaceState({ frogShellFile: currentFile, frogShellHash: window.location.hash || '' }, '', window.location.href); } catch (e) {}
                }
                const keepIds = new Set([
                    'frogShellFrame',
                    'frogDesktopBarWrap',
                    'frogDesktopPullTab',
                    'frogSyncPopover',
                    'frogMobileMenuBtn',
                    'frogMobileMenuBackdrop',
                    'frogMobileMenuPanel',
                    'frogChillPlayer',
                    'frogPomoPill',
                    'frogPomoAlarmModal'
                ]);
                Array.from(document.body.children).forEach(el => {
                    if (!keepIds.has(el.id)) el.style.display = 'none';
                });
                document.documentElement.style.overflow = 'hidden';
                document.body.style.overflow = 'hidden';

                shellFrame = document.createElement('iframe');
                shellFrame.id = 'frogShellFrame';
                shellFrame.title = 'Daily Frog Workspace';
                shellFrame.setAttribute('allow', 'autoplay; fullscreen; screen-wake-lock');
                shellFrame.addEventListener('load', () => {
                    mobBtn.classList.remove('is-scrolled');
                    barWrap.classList.remove('is-scrolled');
                    if (shellFrame.contentWindow) {
                        try {
                            shellFrame.contentWindow.postMessage({ type: 'frog-bar-state', hidden: barWrap.classList.contains('is-hidden') }, window.location.origin);
                        } catch (e) {}
                    }
                    try {
                        if (shellFrame.contentDocument && !shellFrame.contentDocument.__frogEscBound) {
                            shellFrame.contentDocument.__frogEscBound = true;
                            shellFrame.contentDocument.addEventListener('keydown', (e) => {
                                if (e.key === 'Escape' && isVideoFullscreen()) {
                                    exitVideoFullscreen();
                                }
                            }, true);
                        }
                    } catch (e) {}
                });
                document.body.prepend(shellFrame);
                shellActive = true;
            }

            activeFile = targetFile;
            renderDesktopLinks();
            renderMobileLinks();
            setMobileOpen(false);
            setPopoverOpen(false);
            try { localStorage.setItem(LAST_PAGE_KEY, targetFile); } catch (e) {}

            shellFrame.src = targetFile + '?frog_shell=1' + (hash || '');
            if (pushHistory) {
                try { history.pushState({ frogShellFile: targetFile, frogShellHash: hash || '' }, '', targetFile + (hash || '')); } catch (e) {}
            }
            return true;
        }

        document.addEventListener('click', (e) => {
            if (!(shellActive || chillOpen)) return;
            if (Date.now() < suppressClickUntil) { e.preventDefault(); return; }
            if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
            const parsed = parseInternalLink(a);
            if (!parsed) return;
            e.preventDefault();
            navigateInShell(parsed.file, parsed.hash, true);
        });

        window.addEventListener('message', (e) => {
            if (e.origin !== window.location.origin || !e.data || typeof e.data !== 'object') return;
            if (e.data.type === 'frog-nav') {
                navigateInShell(e.data.file, e.data.hash, true);
            } else if (e.data.type === 'frog-scroll') {
                const scrolled = Boolean(e.data.scrolled);
                mobBtn.classList.toggle('is-scrolled', scrolled);
                barWrap.classList.toggle('is-scrolled', scrolled);
            } else if (e.data.type === 'frog-title' && e.data.title) {
                document.title = String(e.data.title);
            } else if (e.data.type === 'frog-chill-cmd') {
                if (e.data.cmd === 'open') openChillPlayer(e.data.channel);
                else if (e.data.cmd === 'channel') openChillPlayer(e.data.channel);
                else if (e.data.cmd === 'close') closeChillPlayer();
                else toggleChillPlayer(e.data.channel);
            } else if (e.data.type === 'frog-nav-visibility') {
                renderDesktopLinks();
                renderMobileLinks();
            } else if (e.data.type === 'frog-pomo-changed') {
                if (e.data.playStart) playPomoChime();
                syncPomoUI();
            } else if (e.data.type === 'frog-player-config-changed') {
                syncPlayerConfigFromMaster();
                syncChillUI(false);
                if (shellActive && shellFrame && shellFrame.contentWindow && e.source !== shellFrame.contentWindow) {
                    try {
                        shellFrame.contentWindow.postMessage({ type: 'frog-player-config-changed', detail: e.data.detail || {} }, window.location.origin);
                    } catch (err) {}
                }
            }
        });

        window.addEventListener('popstate', (e) => {
            if (!shellActive) return;
            const target = (e.state && VALID_FILES.has(e.state.frogShellFile)) ? e.state.frogShellFile : getCurrentFile();
            const hash = (e.state && e.state.frogShellHash) || window.location.hash || '';
            navigateInShell(target, hash, false);
        });

        document.getElementById('frogDesktopMusicBtn').addEventListener('click', toggleMusicBtnPlayer);
        document.getElementById('fmnChillBtn').addEventListener('click', toggleMusicBtnPlayer);
        document.getElementById('frogChillPlayBtn').addEventListener('click', toggleChillPlayPause);
        document.getElementById('frogChillMiniPlayBtn').addEventListener('click', toggleChillPlayPause);
        document.getElementById('frogChillPrevBtn').addEventListener('click', playPrevTrack);
        document.getElementById('frogChillNextBtn').addEventListener('click', playNextTrack);
        document.getElementById('frogChillMiniNextBtn').addEventListener('click', playNextTrack);
        document.getElementById('frogChillShuffleBtn').addEventListener('click', () => {
            chillPrefs.shuffle = !chillPrefs.shuffle;
            saveChillPrefs();
            chillShuffleVisited.clear();
            if (chillCurrentVid) chillShuffleVisited.add(chillCurrentVid);
            syncChillUI();
        });
        const chillSeekEl = document.getElementById('frogChillSeek');
        if (chillSeekEl) {
            const beginSeek = () => { chillIsSeeking = true; };
            const endSeekSoon = () => { setTimeout(() => { chillIsSeeking = false; }, 0); };
            ['pointerdown', 'mousedown', 'touchstart'].forEach(evt => chillSeekEl.addEventListener(evt, beginSeek));
            ['pointerup', 'mouseup', 'touchend', 'blur'].forEach(evt => chillSeekEl.addEventListener(evt, endSeekSoon));
            chillSeekEl.addEventListener('input', (e) => {
                chillIsSeeking = true;
                const curEl = document.getElementById('frogChillCurTime');
                if (curEl) curEl.textContent = formatChillTime(e.target.value);
            });
            chillSeekEl.addEventListener('change', (e) => {
                const sec = Number(e.target.value) || 0;
                if (ytReady && ytPlayer && typeof ytPlayer.seekTo === 'function') {
                    try { ytPlayer.seekTo(sec, true); } catch (err) {}
                }
                chillIsSeeking = false;
                updateChillProgress();
            });
        }
        document.getElementById('frogChillVol').addEventListener('input', (e) => {
            chillPrefs.volume = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
            saveChillPrefs();
            if (ytReady && ytPlayer && typeof ytPlayer.setVolume === 'function') {
                try { ytPlayer.setVolume(chillPrefs.volume); } catch (err) {}
            }
        });
        const chillTitleEl = document.getElementById('frogChillTitle');
        if (chillTitleEl) {
            const toggleTitleExpand = () => {
                const expanded = chillTitleEl.classList.toggle('is-expanded');
                chillTitleEl.setAttribute('aria-expanded', expanded ? 'true' : 'false');
                chillTitleEl.title = expanded ? 'Click to collapse title' : 'Click to show full title';
            };
            chillTitleEl.addEventListener('click', toggleTitleExpand);
            chillTitleEl.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleTitleExpand();
                }
            });
        }
        document.getElementById('frogChillListBtn').addEventListener('click', () => {
            chillPrefs.showPlaylist = !chillPrefs.showPlaylist;
            saveChillPrefs();
            syncChillUI();
            if (chillPrefs.showPlaylist) {
                refreshChillPlaylistFromPlayer(true);
            }
        });
        document.getElementById('frogChillVideoBtn').addEventListener('click', () => {
            chillPrefs.showVideo = !chillPrefs.showVideo;
            saveChillPrefs();
            syncChillUI();
        });
        const chillVideoWrapEl = document.getElementById('frogChillVideoWrap');
        if (chillVideoWrapEl) {
            chillVideoWrapEl.addEventListener('click', () => {
                if (chillOpen && chillPlaying) toggleChillPlayPause();
            });
        }
        document.getElementById('frogChillFsBtn').addEventListener('click', toggleVideoFullscreen);
        const chillCornerFsBtn = document.getElementById('frogChillVideoCornerFsBtn');
        if (chillCornerFsBtn) {
            chillCornerFsBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                enterVideoFullscreen();
            });
        }
        const chillFsOverlayEl = document.getElementById('frogChillFsOverlay');
        if (chillFsOverlayEl) {
            chillFsOverlayEl.addEventListener('click', (e) => {
                e.stopPropagation();
            });
        }
        document.getElementById('frogChillFsPrevBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            playPrevTrack();
        });
        document.getElementById('frogChillFsPlayBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleChillPlayPause();
        });
        document.getElementById('frogChillFsNextBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            playNextTrack();
        });
        document.getElementById('frogChillFsNativeBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleNativeMonitorFullscreen();
        });
        const chillTopExitBtn = document.getElementById('frogChillFsTopExitBtn');
        if (chillTopExitBtn) {
            chillTopExitBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                exitVideoFullscreen();
            });
        }
        document.getElementById('frogChillFsExitBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            exitVideoFullscreen();
        });
        ['fullscreenchange', 'webkitfullscreenchange'].forEach(evt => {
            document.addEventListener(evt, () => {
                const nowNative = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
                if (nowNative) {
                    nativeFsEntered = true;
                } else if (nativeFsEntered) {
                    nativeFsEntered = false;
                    chillFsFallback = false;
                }
                syncChillUI();
            });
        });
        document.getElementById('frogChillMinBtn').addEventListener('click', () => {
            chillPrefs.minimized = true;
            saveChillPrefs();
            syncChillUI();
        });
        document.getElementById('frogChillExpandBtn').addEventListener('click', () => {
            chillPrefs.minimized = false;
            saveChillPrefs();
            syncChillUI();
        });
        document.getElementById('frogChillSettingsBtn').addEventListener('click', () => {
            chillPrefs.showSettings = !chillPrefs.showSettings;
            if (chillPrefs.showSettings) {
                urlInputDirty = false;
                setSettingsMsg('', '');
            }
            syncChillUI(true);
        });
        document.querySelectorAll('#frogChillChannelTabs .fcp-seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const ch = btn.dataset.channel;
                if (isValidChannel(ch)) {
                    urlInputDirty = false;
                    switchChannel(ch, { autoPlay: chillOpen });
                }
            });
        });
        document.querySelectorAll('#frogChillTitlePosGroup .fcp-seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const pos = btn.dataset.titlePos;
                FrogPlayerConfigApi.setTitlePos(pos);
                syncChillUI();
            });
        });
        document.querySelectorAll('#frogChillStartShuffleGroup .fcp-seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                FrogPlayerConfigApi.setStartShuffled(btn.dataset.startShuffled === 'true');
                syncChillUI();
            });
        });
        function handleSaveChannelUrl() {
            const ch = getActiveChannel();
            const label = getActiveChannelLabel(ch);
            const inp = document.getElementById('frogChillUrlInput');
            const raw = inp ? inp.value : '';
            const parsed = FrogPlayerConfigApi.setPlaylist(ch, raw);
            if (!parsed) {
                setSettingsMsg('Enter a valid YouTube playlist or video link.', 'err');
                return;
            }
            urlInputDirty = false;
            if (inp) inp.value = parsed.url;
            applyActiveChannelSource({ forceReload: true, autoPlay: chillOpen && !parsed.empty });
            setSettingsMsg(
                parsed.empty ? `${label} URL cleared.` : `Saved ${label} ${parsed.listId ? 'playlist' : 'video'}!`,
                parsed.empty ? 'info' : 'ok'
            );
        }
        document.getElementById('frogChillUrlSaveBtn').addEventListener('click', handleSaveChannelUrl);
        document.getElementById('frogChillUrlInput').addEventListener('input', () => {
            urlInputDirty = true;
        });
        document.getElementById('frogChillUrlInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleSaveChannelUrl();
            }
        });
        document.getElementById('frogChillUrlResetBtn').addEventListener('click', () => {
            const ch = getActiveChannel();
            const label = getActiveChannelLabel(ch);
            const resetUrl = FrogPlayerConfigApi.resetPlaylist(ch);
            urlInputDirty = false;
            const inp = document.getElementById('frogChillUrlInput');
            if (inp) inp.value = resetUrl;
            applyActiveChannelSource({ forceReload: true, autoPlay: chillOpen && Boolean(resetUrl) });
            setSettingsMsg(`Reset ${label} to default.`, 'info');
        });
        document.getElementById('frogChillPopBtn').addEventListener('click', () => {
            if (ytReady && ytPlayer && typeof ytPlayer.pauseVideo === 'function') {
                try { ytPlayer.pauseVideo(); chillPlaying = false; syncChillUI(); } catch (e) {}
            }
            const src = getChannelSource(getActiveChannel());
            let popUrl = src.url || '';
            if (chillCurrentVid && src.listId) {
                popUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(chillCurrentVid)}&list=${encodeURIComponent(src.listId)}`;
            } else if (!popUrl) {
                popUrl = 'https://www.youtube.com';
            }
            window.open(popUrl, 'chillPlayer', 'width=400,height=750,left=50,top=50');
        });
        document.getElementById('frogChillCloseBtn').addEventListener('click', closeChillPlayer);
        document.getElementById('frogChillMiniCloseBtn').addEventListener('click', closeChillPlayer);

        window.addEventListener('frog-player-config-changed', () => {
            syncChillUI(false);
        });
        window.addEventListener('frog-live-sync-applied', () => {
            syncPlayerConfigFromMaster();
            syncChillUI(false);
        });
        window.addEventListener('storage', (e) => {
            if (
                e.key === PLAYER_LABELS_KEY ||
                e.key === PLAYER_PLAYLISTS_KEY ||
                e.key === PLAYER_PLAYLISTS_TS_KEY ||
                e.key === PLAYER_TITLE_POS_KEY ||
                e.key === PLAYER_MUSIC_BTN_CH_KEY ||
                e.key === PLAYER_START_SHUFFLED_KEY ||
                e.key === 'discipline_v12'
            ) {
                if (e.key === 'discipline_v12') syncPlayerConfigFromMaster();
                syncChillUI(false);
            }
        });

        // --- Cross-Page Persistent Pomodoro Timer ---
        const POMO_KEY = 'frog_pomo_state_v1';
        let pomoAudioCtx = null;
        let pomoTickInterval = null;
        let pomoAlarmLoop = null;

        function playPomoChime() {
            try {
                if (!pomoAudioCtx) pomoAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
                if (pomoAudioCtx.state === 'suspended') pomoAudioCtx.resume();
                const now = pomoAudioCtx.currentTime;
                [174, 348, 522].forEach((freq) => {
                    const osc = pomoAudioCtx.createOscillator();
                    const gain = pomoAudioCtx.createGain();
                    osc.frequency.setValueAtTime(freq, now);
                    gain.gain.setValueAtTime(0, now);
                    gain.gain.linearRampToValueAtTime(0.1, now + 0.05);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 3);
                    osc.connect(gain);
                    gain.connect(pomoAudioCtx.destination);
                    osc.start(now);
                    osc.stop(now + 3.1);
                });
            } catch (e) {}
        }

        function formatPomoClock(sec) {
            const s = Math.max(0, Math.floor(Number(sec) || 0));
            const h = Math.floor(s / 3600);
            const m = Math.floor((s % 3600) / 60);
            const r = s % 60;
            if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
            return `${m}:${r < 10 ? '0' : ''}${r}`;
        }

        function readPomoState() {
            let raw = null;
            try { raw = JSON.parse(localStorage.getItem(POMO_KEY)); } catch (e) { raw = null; }
            if (!raw || typeof raw !== 'object' || !raw.status || raw.status === 'idle') {
                return { id: null, label: '', durationSec: 0, status: 'idle', endAt: 0, remainingSec: 0, updatedAt: 0 };
            }
            let rem = Number(raw.remainingSec) || 0;
            if (raw.status === 'running') {
                rem = Math.max(0, Math.ceil(((Number(raw.endAt) || 0) - Date.now()) / 1000));
            }
            return {
                id: raw.id || null,
                label: String(raw.label || ''),
                durationSec: Number(raw.durationSec) || 0,
                status: raw.status,
                endAt: Number(raw.endAt) || 0,
                remainingSec: rem,
                updatedAt: Number(raw.updatedAt) || 0
            };
        }

        function broadcastPomoState(next) {
            try { localStorage.setItem(POMO_KEY, JSON.stringify(next)); } catch (e) {}
            try { window.dispatchEvent(new CustomEvent('frog-pomo-changed', { detail: next })); } catch (e) {}
            if (shellActive && shellFrame && shellFrame.contentWindow) {
                try { shellFrame.contentWindow.postMessage({ type: 'frog-pomo-changed' }, window.location.origin); } catch (e) {}
            }
        }

        function startPomoAlarm() {
            const modal = document.getElementById('frogPomoAlarmModal');
            if (modal) modal.classList.add('open');
            if (!pomoAlarmLoop) {
                playPomoChime();
                pomoAlarmLoop = setInterval(playPomoChime, 2000);
            }
        }

        function stopPomoAlarm() {
            if (pomoAlarmLoop) {
                clearInterval(pomoAlarmLoop);
                pomoAlarmLoop = null;
            }
            const modal = document.getElementById('frogPomoAlarmModal');
            if (modal) modal.classList.remove('open');
        }

        function syncPomoUI() {
            const st = readPomoState();
            const pill = document.getElementById('frogPomoPill');
            const timeEl = document.getElementById('frogPomoTime');
            const toggleBtn = document.getElementById('frogPomoToggleBtn');

            if (st.status === 'running' && st.remainingSec <= 0) {
                const ringing = { ...st, status: 'ringing', endAt: 0, remainingSec: 0, updatedAt: Date.now() };
                broadcastPomoState(ringing);
                if (pill) pill.classList.remove('is-visible', 'is-paused');
                if (pomoTickInterval) { clearInterval(pomoTickInterval); pomoTickInterval = null; }
                startPomoAlarm();
                return;
            }

            if (st.status === 'ringing') {
                if (pill) pill.classList.remove('is-visible', 'is-paused');
                if (pomoTickInterval) { clearInterval(pomoTickInterval); pomoTickInterval = null; }
                startPomoAlarm();
                return;
            }

            stopPomoAlarm();

            if (st.status === 'running' || st.status === 'paused') {
                if (pill) {
                    pill.classList.add('is-visible');
                    pill.classList.toggle('is-paused', st.status === 'paused');
                }
                if (timeEl) timeEl.textContent = formatPomoClock(st.remainingSec);
                if (toggleBtn) {
                    toggleBtn.textContent = st.status === 'paused' ? '▶' : '⏸';
                    toggleBtn.title = st.status === 'paused' ? 'Resume Timer' : 'Pause Timer';
                }
                if (st.status === 'running' && !pomoTickInterval) {
                    pomoTickInterval = setInterval(syncPomoUI, 500);
                } else if (st.status === 'paused' && pomoTickInterval) {
                    clearInterval(pomoTickInterval);
                    pomoTickInterval = null;
                }
            } else {
                if (pill) pill.classList.remove('is-visible', 'is-paused');
                if (pomoTickInterval) { clearInterval(pomoTickInterval); pomoTickInterval = null; }
            }
        }

        const FrogPomodoroApi = {
            getState: readPomoState,
            start: (minutes, id, label) => {
                const sec = Math.max(1, Math.round((Number(minutes) || 25) * 60));
                stopPomoAlarm();
                const next = { id: id || 'timer25', label: label || `${minutes}:00`, durationSec: sec, status: 'running', endAt: Date.now() + sec * 1000, remainingSec: sec, updatedAt: Date.now() };
                broadcastPomoState(next);
                playPomoChime();
                syncPomoUI();
            },
            togglePause: () => {
                const cur = readPomoState();
                if (cur.status === 'running') {
                    broadcastPomoState({ ...cur, status: 'paused', endAt: 0, remainingSec: cur.remainingSec, updatedAt: Date.now() });
                } else if (cur.status === 'paused') {
                    const rem = Math.max(1, cur.remainingSec);
                    broadcastPomoState({ ...cur, status: 'running', endAt: Date.now() + rem * 1000, remainingSec: rem, updatedAt: Date.now() });
                }
                syncPomoUI();
            },
            reset: () => {
                stopPomoAlarm();
                broadcastPomoState({ id: null, label: '', durationSec: 0, status: 'idle', endAt: 0, remainingSec: 0, updatedAt: Date.now() });
                syncPomoUI();
            },
            dismissAlarm: () => {
                stopPomoAlarm();
                broadcastPomoState({ id: null, label: '', durationSec: 0, status: 'idle', endAt: 0, remainingSec: 0, updatedAt: Date.now() });
                syncPomoUI();
            }
        };
        window.FrogPomodoro = FrogPomodoroApi;

        const pomoJumpBtn = document.getElementById('frogPomoJumpBtn');
        if (pomoJumpBtn) {
            pomoJumpBtn.addEventListener('click', () => {
                if (activeFile !== 'index.html') {
                    if (shellActive || chillOpen) navigateInShell('index.html', '', true);
                    else window.location.href = 'index.html';
                }
            });
        }
        const pomoToggleBtn = document.getElementById('frogPomoToggleBtn');
        if (pomoToggleBtn) pomoToggleBtn.addEventListener('click', () => FrogPomodoroApi.togglePause());
        const pomoStopBtn = document.getElementById('frogPomoStopBtn');
        if (pomoStopBtn) pomoStopBtn.addEventListener('click', () => FrogPomodoroApi.reset());
        const pomoAlarmDismissBtn = document.getElementById('frogPomoAlarmDismissBtn');
        if (pomoAlarmDismissBtn) pomoAlarmDismissBtn.addEventListener('click', () => FrogPomodoroApi.dismissAlarm());

        window.addEventListener('storage', (e) => {
            if (e.key === POMO_KEY) syncPomoUI();
        });
        window.addEventListener('frog-pomo-changed', syncPomoUI);
        syncPomoUI();

        syncChillUI(true);
        window.FrogChillPlayer = {
            open: openChillPlayer,
            openChannel: (ch) => openChillPlayer(ch),
            toggle: toggleChillPlayer,
            close: closeChillPlayer
        };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectTopNav);
    } else {
        injectTopNav();
    }
})();
