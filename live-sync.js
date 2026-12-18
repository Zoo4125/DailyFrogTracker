(function (root, factory) {
    const api = factory(root);
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.FrogLiveSync = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
    'use strict';

    const STATE_KEY = 'discipline_v12';
    const ENABLED_KEY = 'frog_live_sync_enabled';
    const REV_KEY = 'frog_live_sync_rev';
    const DIRTY_KEY = 'frog_live_sync_dirty';
    const DEVICE_ID_KEY = 'frog_device_id';
    const BACKUPS_KEY = 'dailyfrog_full_backups';
    const MAX_BACKUPS = 6;
    const MAX_CLOUD_BYTES = 1048576; // 1 MB Firestore doc limit
    const MAX_CLOUD_SLOTS = 6;
    const DEBOUNCE_MS = 650;
    const SYNC_META_KEYS = ['_source', '_timestamp', '_rev', '_slotMeta', '_remoteSignal', '_signalSource', '_signalTime'];

    // --- Pure Helpers ---
    function isPermissionDeniedError(err) {
        if (!err || typeof err !== 'object') return false;
        if (err.code === 'permission-denied') return true;
        return /permission[-_\s]?denied|missing or insufficient permissions/i.test(String(err.message || ''));
    }

    function stripUndefined(val) {
        if (val === undefined) return undefined;
        if (val === null || typeof val !== 'object') return val;
        if (Array.isArray(val)) {
            const arr = [];
            for (let i = 0; i < val.length; i++) {
                const v = stripUndefined(val[i]);
                if (v !== undefined) arr.push(v);
            }
            return arr;
        }
        const out = {};
        Object.keys(val).forEach((k) => {
            const v = stripUndefined(val[k]);
            if (v !== undefined) out[k] = v;
        });
        return out;
    }

    function sanitizeState(raw) {
        if (!raw || typeof raw !== 'object') return {};
        const cleaned = stripUndefined(raw);
        if (!cleaned || typeof cleaned !== 'object') return {};
        SYNC_META_KEYS.forEach((k) => { delete cleaned[k]; });
        return cleaned;
    }

    function computeByteSize(obj) {
        try {
            const json = JSON.stringify(obj || {});
            if (typeof TextEncoder !== 'undefined') {
                return new TextEncoder().encode(json).length;
            }
            if (typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function') {
                return Buffer.byteLength(json, 'utf8');
            }
            return unescape(encodeURIComponent(json)).length;
        } catch (e) {
            return 0;
        }
    }

    function formatBytes(bytes) {
        const b = Number(bytes) || 0;
        if (b >= MAX_CLOUD_BYTES) {
            return (b / MAX_CLOUD_BYTES).toFixed(2) + ' MB';
        }
        return (b / 1024).toFixed(1) + ' KB';
    }

    function stableStringify(val) {
        if (val === null || typeof val !== 'object') return JSON.stringify(val);
        if (Array.isArray(val)) {
            return '[' + val.map((item) => stableStringify(item)).join(',') + ']';
        }
        const keys = Object.keys(val).sort();
        const parts = [];
        for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            if (val[k] === undefined) continue;
            parts.push(JSON.stringify(k) + ':' + stableStringify(val[k]));
        }
        return '{' + parts.join(',') + '}';
    }

    function normalizeForSignature(raw) {
        const clean = sanitizeState(raw);
        delete clean.lastUpdated;

        if (clean.dailyData && typeof clean.dailyData === 'object') {
            const prunedDaily = {};
            Object.keys(clean.dailyData).forEach((dateKey) => {
                const d = clean.dailyData[dateKey];
                if (!d || typeof d !== 'object') return;
                const habits = Array.isArray(d.habits)
                    ? d.habits.filter((h) => h !== null && h !== undefined)
                    : (typeof d.habits === 'object' ? Object.values(d.habits).filter(Boolean) : []);
                if (d.isDayOff || habits.length > 0) {
                    const entry = { habits: habits, percent: Number(d.percent) || 0 };
                    if (d.isDayOff) entry.isDayOff = true;
                    prunedDaily[dateKey] = entry;
                }
            });
            clean.dailyData = prunedDaily;
        }

        return stableStringify(clean);
    }

    function hasNonEmptyObjectNotes(map) {
        if (!map || typeof map !== 'object') return false;
        return Object.values(map).some((v) => String(v || '').trim().length > 0);
    }

    function isUntouchedDefaultHabits(lifeHabits) {
        if (!Array.isArray(lifeHabits) || lifeHabits.length === 0) return true;
        if (lifeHabits.length > 1) return false;
        const h = lifeHabits[0];
        if (!h || typeof h !== 'object') return true;
        const logs = h.logs && typeof h.logs === 'object' ? Object.values(h.logs) : [];
        const hasLog = logs.some((l) => l && (l.stamped || l.rest || (l.note && String(l.note).trim()) || (Array.isArray(l.variationIds) && l.variationIds.length > 0)));
        const vars = Array.isArray(h.variations) ? h.variations : [];
        const combos = h.combos && typeof h.combos === 'object' ? Object.keys(h.combos) : [];
        return !hasLog && vars.length === 0 && combos.length === 0 && h.name === 'Read 20 Pages' && Number(h.id) === 1;
    }

    function isEffectivelyEmptyState(raw) {
        const s = sanitizeState(raw);
        if (!s || Object.keys(s).length === 0) return true;

        if (s.dailyData && typeof s.dailyData === 'object') {
            const hasRealDay = Object.values(s.dailyData).some((d) => {
                if (!d || typeof d !== 'object') return false;
                if (d.isDayOff) return true;
                const habits = Array.isArray(d.habits)
                    ? d.habits.filter(Boolean)
                    : (d.habits && typeof d.habits === 'object' ? Object.values(d.habits).filter(Boolean) : []);
                return habits.length > 0;
            });
            if (hasRealDay) return false;
        }

        if (Array.isArray(s.backlog) && s.backlog.length > 0) return false;
        if (Array.isArray(s.longTermGoals) && s.longTermGoals.length > 0) return false;
        if (Array.isArray(s.dailyRoutine) && s.dailyRoutine.length > 0) return false;
        if (Array.isArray(s.flashcards) && s.flashcards.length > 0) return false;
        if (Array.isArray(s.fcStudyDays) && s.fcStudyDays.length > 0) return false;
        if (Array.isArray(s.mileage) && s.mileage.length > 0) return false;
        if (Array.isArray(s.climbingMaxes) && s.climbingMaxes.length > 0) return false;
        if (Array.isArray(s.breathingSessions) && s.breathingSessions.length > 0) return false;
        if (Array.isArray(s.workoutTemplates) && s.workoutTemplates.length > 0) return false;
        if (Array.isArray(s.savedExercises) && s.savedExercises.length > 0) return false;
        if (Array.isArray(s.intervalPresets) && s.intervalPresets.length > 0) return false;
        if (Array.isArray(s.personalNotes) && s.personalNotes.length > 0) return false;
        if (Array.isArray(s.cookbookRecipes) && s.cookbookRecipes.length > 0) return false;

        if (s.workouts && typeof s.workouts === 'object') {
            const hasWorkout = Object.values(s.workouts).some((w) => {
                if (!w || typeof w !== 'object') return false;
                const exs = Array.isArray(w.exercises) ? w.exercises : [];
                return exs.length > 0 || (w.name && String(w.name).trim()) || (w.notes && String(w.notes).trim());
            });
            if (hasWorkout) return false;
        }

        if (hasNonEmptyObjectNotes(s.monthNotes)) return false;
        if (hasNonEmptyObjectNotes(s.studyNotes)) return false;
        if (!isUntouchedDefaultHabits(s.lifeHabits)) return false;

        return true;
    }

    function decideSyncAction(opts) {
        const localState = opts && opts.localState ? opts.localState : {};
        const cloudState = opts ? opts.cloudState : null;
        const localRev = Number(opts && opts.localRev) || 0;
        const cloudRev = Number(opts && opts.cloudRev) || 0;
        const isDirty = Boolean(opts && opts.isDirty);

        if (!cloudState || typeof cloudState !== 'object') {
            return isEffectivelyEmptyState(localState) ? 'noop' : 'push-local';
        }

        if (normalizeForSignature(localState) === normalizeForSignature(cloudState)) {
            return 'noop';
        }

        if (isDirty && localRev > 0 && cloudRev === localRev) {
            return 'push-local';
        }

        if (isEffectivelyEmptyState(localState)) {
            return 'adopt-cloud';
        }

        if (!isDirty) {
            if (localRev === 0) return 'merge-and-push';
            if (cloudRev >= localRev) return 'adopt-cloud';
            return 'push-local';
        }

        // Device has unsynced local changes with either localRev === 0 or cloudRev !== localRev (offline conflict)
        return 'merge-and-push';
    }

    function computeStateStats(raw) {
        const s = sanitizeState(raw);
        let tasks = 0;
        if (s.dailyData && typeof s.dailyData === 'object') {
            Object.values(s.dailyData).forEach((d) => {
                if (!d || typeof d !== 'object') return;
                const h = Array.isArray(d.habits) ? d.habits : (d.habits && typeof d.habits === 'object' ? Object.values(d.habits) : []);
                tasks += h.filter(Boolean).length;
            });
        }
        let workouts = 0;
        if (s.workouts && typeof s.workouts === 'object') {
            Object.values(s.workouts).forEach((w) => {
                if (w && ((Array.isArray(w.exercises) && w.exercises.length > 0) || (w.name && String(w.name).trim()))) {
                    workouts += 1;
                }
            });
        }
        return {
            tasks: tasks,
            workouts: workouts,
            climbing: Array.isArray(s.climbingMaxes) ? s.climbingMaxes.length : 0,
            habits: Array.isArray(s.lifeHabits) ? s.lifeHabits.length : 0,
            flashcards: Array.isArray(s.flashcards) ? s.flashcards.length : 0,
            mileage: Array.isArray(s.mileage) ? s.mileage.length : 0,
            breathing: Array.isArray(s.breathingSessions) ? s.breathingSessions.length : 0,
            goals: Array.isArray(s.longTermGoals) ? s.longTermGoals.length : 0
        };
    }

    // --- Browser Runtime Engine ---
    const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined' && typeof localStorage !== 'undefined';

    let deviceId = '';
    let lastKnownSig = '';
    let lastSyncedRev = 0;
    let initialCloudLoaded = false;
    let isApplyingRemote = false;
    let isFlushing = false;
    let pushTimer = null;
    let pendingRemoteState = null;
    let typingBlurAttached = false;
    let typingFallbackTimer = null;
    let snapshotUnsub = null;
    let firebaseHooked = false;
    let authHooked = false;
    let lastAuthUid = null;
    const pageCallbacks = new Set();
    const statusListeners = new Set();

    const statusObj = {
        state: 'connecting', // connecting | syncing | synced | offline | paused | auth_required | error
        enabled: true,
        cloudBytes: 0,
        maxBytes: MAX_CLOUD_BYTES,
        cloudUpdatedAt: null,
        lastSyncedAt: null,
        lastSyncedRev: 0,
        dirty: false,
        authUser: null,
        authRequired: false,
        authReady: false,
        error: null
    };

    function getDeviceId() {
        if (!isBrowser) return 'node-test';
        if (deviceId) return deviceId;
        try {
            let id = localStorage.getItem(DEVICE_ID_KEY);
            if (!id) {
                id = 'dev-' + Math.random().toString(36).slice(2, 11);
                localStorage.setItem(DEVICE_ID_KEY, id);
            }
            deviceId = id;
            return id;
        } catch (e) {
            return 'dev-anon';
        }
    }

    function readEnabledPref() {
        if (!isBrowser) return true;
        try {
            const v = localStorage.getItem(ENABLED_KEY);
            return v === null ? true : v !== '0';
        } catch (e) {
            return true;
        }
    }

    function readLocalRev() {
        if (!isBrowser) return 0;
        try {
            return Math.max(0, parseInt(localStorage.getItem(REV_KEY) || '0', 10) || 0);
        } catch (e) {
            return 0;
        }
    }

    function writeLocalRev(rev) {
        lastSyncedRev = Math.max(0, Number(rev) || 0);
        statusObj.lastSyncedRev = lastSyncedRev;
        if (!isBrowser) return;
        try { localStorage.setItem(REV_KEY, String(lastSyncedRev)); } catch (e) {}
    }

    function isDirtyLocal() {
        if (!isBrowser) return false;
        try { return localStorage.getItem(DIRTY_KEY) === '1'; } catch (e) { return false; }
    }

    function setDirtyLocal(val) {
        statusObj.dirty = Boolean(val);
        if (!isBrowser) return;
        try { localStorage.setItem(DIRTY_KEY, val ? '1' : '0'); } catch (e) {}
    }

    function readLocalStateSafe() {
        if (!isBrowser) return {};
        try {
            return sanitizeState(JSON.parse(localStorage.getItem(STATE_KEY) || '{}') || {});
        } catch (e) {
            return {};
        }
    }

    function writeLocalStateRemote(cleanState) {
        if (!isBrowser) return;
        const payload = sanitizeState(cleanState);
        isApplyingRemote = true;
        try {
            localStorage.setItem(STATE_KEY, JSON.stringify(payload));
            lastKnownSig = normalizeForSignature(payload);
        } finally {
            isApplyingRemote = false;
        }
    }

    function createSafetyBackup(reason, type) {
        if (!isBrowser) return;
        try {
            const current = readLocalStateSafe();
            if (isEffectivelyEmptyState(current)) return;
            let list = [];
            try {
                list = JSON.parse(localStorage.getItem(BACKUPS_KEY) || '[]');
                if (!Array.isArray(list)) list = [];
            } catch (e) { list = []; }
            list.unshift({
                id: 'bk_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
                timestamp: Date.now(),
                dateStr: new Date().toDateString(),
                reason: reason || 'Pre-Live-Merge Backup',
                type: type || 'safety',
                data: current
            });
            localStorage.setItem(BACKUPS_KEY, JSON.stringify(list.slice(0, MAX_BACKUPS)));
        } catch (e) {}
    }

    function emitStatus(patch) {
        if (patch && typeof patch === 'object') {
            Object.assign(statusObj, patch);
        }
        statusObj.enabled = readEnabledPref();
        statusObj.dirty = isDirtyLocal();
        statusObj.lastSyncedRev = lastSyncedRev;
        const snapshot = { ...statusObj };
        statusListeners.forEach((fn) => {
            try { fn(snapshot); } catch (e) {}
        });
        if (isBrowser && typeof window.dispatchEvent === 'function') {
            try {
                window.dispatchEvent(new CustomEvent('frog-live-sync-status', { detail: snapshot }));
            } catch (e) {}
        }
    }

    function isUserActivelyTyping() {
        if (!isBrowser) return false;
        const el = document.activeElement;
        if (!el || el === document.body || el === document.documentElement) return false;
        const tag = (el.tagName || '').toUpperCase();
        if (tag === 'TEXTAREA') return true;
        if (tag === 'INPUT') {
            const t = (el.type || 'text').toLowerCase();
            return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color', 'range'].includes(t);
        }
        return Boolean(el.isContentEditable);
    }

    function deliverToPage(cleanState) {
        if (!isBrowser) return;
        if (isUserActivelyTyping()) {
            pendingRemoteState = cleanState;
            const active = document.activeElement;
            if (active && !typingBlurAttached) {
                typingBlurAttached = true;
                const flushPending = () => {
                    typingBlurAttached = false;
                    if (typingFallbackTimer) {
                        clearTimeout(typingFallbackTimer);
                        typingFallbackTimer = null;
                    }
                    if (pendingRemoteState && !isUserActivelyTyping()) {
                        const s = pendingRemoteState;
                        pendingRemoteState = null;
                        deliverToPage(s);
                    }
                };
                active.addEventListener('blur', flushPending, { once: true });
                typingFallbackTimer = setTimeout(flushPending, 12000);
            }
            return;
        }

        pageCallbacks.forEach((cb) => {
            try { cb(sanitizeState(cleanState)); } catch (e) {}
        });
    }

    async function pushStateToCloud(localState, nextRev) {
        const stateRef = window.fbDoc(window.fbDb, 'appData', 'masterState');
        const payload = {
            ...sanitizeState(localState),
            _source: getDeviceId(),
            _timestamp: Date.now(),
            _rev: nextRev
        };
        const bytes = computeByteSize(payload);
        await window.fbSetDoc(stateRef, payload);
        writeLocalRev(nextRev);
        setDirtyLocal(false);
        lastKnownSig = normalizeForSignature(localState);
        emitStatus({
            state: readEnabledPref() ? 'synced' : 'paused',
            cloudBytes: bytes,
            cloudUpdatedAt: payload._timestamp,
            lastSyncedAt: Date.now(),
            authRequired: false,
            error: null
        });
    }

    async function flushPush(forceImmediate) {
        if (!isBrowser || !window.fbDb) return;
        if (!readEnabledPref() && !forceImmediate) {
            emitStatus({ state: 'paused' });
            return;
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            emitStatus({ state: 'offline' });
            return;
        }
        if (isFlushing) return;
        isFlushing = true;
        emitStatus({ state: 'syncing', error: null });

        try {
            const stateRef = window.fbDoc(window.fbDb, 'appData', 'masterState');
            const docSnap = await window.fbGetDoc(stateRef);
            let localState = readLocalStateSafe();
            const cloudExists = docSnap && docSnap.exists();
            const rawCloud = cloudExists ? docSnap.data() : null;
            const cloudRev = rawCloud ? (Number(rawCloud._rev) || 0) : 0;

            if (cloudExists) {
                emitStatus({
                    cloudBytes: computeByteSize(rawCloud),
                    cloudUpdatedAt: rawCloud._timestamp || rawCloud.lastUpdated || null
                });
            }

            if (forceImmediate) {
                const targetRev = Math.max(cloudRev, readLocalRev()) + 1;
                await pushStateToCloud(localState, targetRev);
                return;
            }

            const action = decideSyncAction({
                localState: localState,
                cloudState: rawCloud,
                localRev: readLocalRev(),
                cloudRev: cloudRev,
                isDirty: isDirtyLocal(),
                isFirstLoad: false
            });

            if (action === 'noop') {
                writeLocalRev(Math.max(readLocalRev(), cloudRev));
                setDirtyLocal(false);
                emitStatus({ state: 'synced', lastSyncedAt: Date.now(), authRequired: false, error: null });
            } else if (action === 'adopt-cloud') {
                const cleanCloud = sanitizeState(rawCloud);
                writeLocalStateRemote(cleanCloud);
                writeLocalRev(cloudRev);
                setDirtyLocal(false);
                deliverToPage(cleanCloud);
                emitStatus({ state: 'synced', lastSyncedAt: Date.now(), authRequired: false, error: null });
            } else if (action === 'merge-and-push') {
                createSafetyBackup('Pre-Live-Merge Backup', 'safety');
                const mergedObj = (root && root.FrogSyncMerge && typeof root.FrogSyncMerge.mergeStates === 'function')
                    ? root.FrogSyncMerge.mergeStates(localState, rawCloud).merged
                    : localState;
                const cleanMerged = sanitizeState(mergedObj);
                cleanMerged.lastUpdated = Date.now();
                writeLocalStateRemote(cleanMerged);
                deliverToPage(cleanMerged);
                const nextRev = Math.max(cloudRev, readLocalRev()) + 1;
                await pushStateToCloud(cleanMerged, nextRev);
            } else if (action === 'push-local') {
                const nextRev = Math.max(cloudRev, readLocalRev()) + 1;
                await pushStateToCloud(localState, nextRev);
            }
        } catch (err) {
            if (isPermissionDeniedError(err)) {
                if (snapshotUnsub) {
                    try { snapshotUnsub(); } catch (e) {}
                    snapshotUnsub = null;
                }
                firebaseHooked = false;
                emitStatus({
                    state: 'auth_required',
                    authRequired: true,
                    error: 'Sign in with Google required for private cloud sync'
                });
            } else {
                const offlineNow = (typeof navigator !== 'undefined' && navigator.onLine === false);
                emitStatus({
                    state: offlineNow ? 'offline' : 'error',
                    error: err && err.message ? err.message : 'Sync failed'
                });
            }
        } finally {
            isFlushing = false;
        }
    }

    function scheduleDebouncedPush() {
        if (!isBrowser) return;
        if (!readEnabledPref()) {
            emitStatus({ state: 'paused' });
            return;
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            emitStatus({ state: 'offline' });
            return;
        }
        if (pushTimer) clearTimeout(pushTimer);
        emitStatus({ state: 'syncing' });
        pushTimer = setTimeout(() => {
            pushTimer = null;
            if (!initialCloudLoaded && window.fbDb) {
                // Wait briefly; onSnapshot initial callback will flush dirty state
                return;
            }
            flushPush(false);
        }, DEBOUNCE_MS);
    }

    function notifyLocalSave() {
        if (!isBrowser || isApplyingRemote) return;
        const localState = readLocalStateSafe();
        const sig = normalizeForSignature(localState);
        if (sig === lastKnownSig) {
            return;
        }
        lastKnownSig = sig;
        setDirtyLocal(true);
        scheduleDebouncedPush();
    }

    function handleCloudSnapshot(docSnap) {
        const firstPass = !initialCloudLoaded;
        initialCloudLoaded = true;

        if (!docSnap || !docSnap.exists()) {
            emitStatus({ cloudBytes: 0, cloudUpdatedAt: null });
            if (!readEnabledPref()) {
                emitStatus({ state: 'paused' });
                return;
            }
            const localState = readLocalStateSafe();
            if (!isEffectivelyEmptyState(localState)) {
                flushPush(false);
            } else {
                emitStatus({ state: 'synced', lastSyncedAt: Date.now() });
            }
            return;
        }

        const rawCloud = docSnap.data();
        const cloudBytes = computeByteSize(rawCloud);
        const cloudUpdatedAt = rawCloud._timestamp || rawCloud.lastUpdated || null;
        const cloudRev = Number(rawCloud._rev) || 0;

        emitStatus({ cloudBytes, cloudUpdatedAt });

        if (rawCloud._source && rawCloud._source === getDeviceId()) {
            if (cloudRev > readLocalRev()) writeLocalRev(cloudRev);
            if (!isDirtyLocal()) {
                emitStatus({ state: readEnabledPref() ? 'synced' : 'paused', lastSyncedAt: Date.now() });
            }
            return;
        }

        if (!readEnabledPref()) {
            emitStatus({ state: 'paused' });
            return;
        }

        const localState = readLocalStateSafe();
        const action = decideSyncAction({
            localState: localState,
            cloudState: rawCloud,
            localRev: readLocalRev(),
            cloudRev: cloudRev,
            isDirty: isDirtyLocal(),
            isFirstLoad: firstPass
        });

        if (action === 'noop') {
            writeLocalRev(Math.max(readLocalRev(), cloudRev));
            setDirtyLocal(false);
            emitStatus({ state: 'synced', lastSyncedAt: Date.now(), authRequired: false, error: null });
        } else if (action === 'adopt-cloud') {
            const cleanCloud = sanitizeState(rawCloud);
            writeLocalStateRemote(cleanCloud);
            writeLocalRev(cloudRev);
            setDirtyLocal(false);
            deliverToPage(cleanCloud);
            emitStatus({ state: 'synced', lastSyncedAt: Date.now(), authRequired: false, error: null });
        } else if (action === 'merge-and-push') {
            createSafetyBackup('Pre-Live-Merge Backup', 'safety');
            const mergedObj = (root && root.FrogSyncMerge && typeof root.FrogSyncMerge.mergeStates === 'function')
                ? root.FrogSyncMerge.mergeStates(localState, rawCloud).merged
                : localState;
            const cleanMerged = sanitizeState(mergedObj);
            cleanMerged.lastUpdated = Date.now();
            writeLocalStateRemote(cleanMerged);
            deliverToPage(cleanMerged);
            pushStateToCloud(cleanMerged, Math.max(cloudRev, readLocalRev()) + 1).catch((err) => {
                emitStatus({ state: 'error', error: err && err.message ? err.message : 'Merge push failed' });
            });
        } else if (action === 'push-local') {
            flushPush(false);
        }
    }

    function initFirebaseListener() {
        if (!isBrowser || firebaseHooked || !window.fbDb) return;
        firebaseHooked = true;
        try {
            const stateRef = window.fbDoc(window.fbDb, 'appData', 'masterState');
            snapshotUnsub = window.fbOnSnapshot(stateRef, handleCloudSnapshot, (err) => {
                if (isPermissionDeniedError(err)) {
                    if (snapshotUnsub) {
                        try { snapshotUnsub(); } catch (e) {}
                        snapshotUnsub = null;
                    }
                    firebaseHooked = false;
                    emitStatus({
                        state: 'auth_required',
                        authRequired: true,
                        error: 'Sign in with Google required for private cloud sync'
                    });
                    return;
                }
                emitStatus({
                    state: (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'error',
                    error: err && err.message ? err.message : 'Cloud listener error'
                });
            });
        } catch (e) {
            firebaseHooked = false;
            emitStatus({ state: 'error', error: e.message || 'Listener init failed' });
        }
    }

    function initFirebaseAuth() {
        if (!isBrowser || authHooked || !window.fbAuth || typeof window.fbOnAuthStateChanged !== 'function') return;
        authHooked = true;
        if (typeof window.fbGetRedirectResult === 'function') {
            try { window.fbGetRedirectResult(window.fbAuth).catch(() => {}); } catch (e) {}
        }
        try {
            window.fbOnAuthStateChanged(window.fbAuth, (user) => {
                const cleanUser = user ? {
                    uid: user.uid,
                    email: user.email || '',
                    displayName: user.displayName || '',
                    photoURL: user.photoURL || ''
                } : null;
                const newUid = cleanUser ? cleanUser.uid : null;
                const uidChanged = newUid !== lastAuthUid;
                lastAuthUid = newUid;

                emitStatus({
                    authUser: cleanUser,
                    authReady: true,
                    authRequired: cleanUser ? false : statusObj.authRequired
                });
                try {
                    window.dispatchEvent(new CustomEvent('frog-auth-changed', { detail: cleanUser }));
                } catch (e) {}

                if (cleanUser && (uidChanged || !firebaseHooked || statusObj.state === 'auth_required')) {
                    if (snapshotUnsub) {
                        try { snapshotUnsub(); } catch (e) {}
                        snapshotUnsub = null;
                    }
                    firebaseHooked = false;
                    initialCloudLoaded = false;
                    emitStatus({ state: 'connecting', authRequired: false, error: null });
                    initFirebaseListener();
                } else if (!cleanUser && uidChanged && firebaseHooked) {
                    if (snapshotUnsub) {
                        try { snapshotUnsub(); } catch (e) {}
                        snapshotUnsub = null;
                    }
                    firebaseHooked = false;
                    initialCloudLoaded = false;
                    initFirebaseListener();
                }
            });
        } catch (e) {
            authHooked = false;
        }
    }

    async function signInWithGoogle() {
        if (!isBrowser || !window.fbAuth || !window.fbGoogleProvider || typeof window.fbSignInWithPopup !== 'function') {
            throw new Error('Firebase Auth is not ready yet.');
        }
        try {
            return await window.fbSignInWithPopup(window.fbAuth, window.fbGoogleProvider);
        } catch (err) {
            if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment') && typeof window.fbSignInWithRedirect === 'function') {
                return await window.fbSignInWithRedirect(window.fbAuth, window.fbGoogleProvider);
            }
            throw err;
        }
    }

    async function signOutCloud() {
        if (!isBrowser || !window.fbAuth || typeof window.fbSignOut !== 'function') {
            throw new Error('Firebase Auth is not ready yet.');
        }
        await window.fbSignOut(window.fbAuth);
    }

    function getAuthUser() {
        return statusObj.authUser;
    }

    // --- Cloud Save Slots API ---
    async function listCloudSlots() {
        if (!isBrowser || !window.fbDb) throw new Error('Firebase not ready');
        const idxRef = window.fbDoc(window.fbDb, 'appData', 'cloudSaveIndex');
        const snap = await window.fbGetDoc(idxRef);
        if (!snap.exists()) return [];
        const data = snap.data() || {};
        const slots = Array.isArray(data.slots) ? data.slots.slice() : [];
        slots.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
        return slots;
    }

    async function createCloudSlot(label) {
        if (!isBrowser || !window.fbDb) throw new Error('Firebase not ready');
        const localState = readLocalStateSafe();
        const id = 'slot-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        const now = Date.now();
        const niceTime = new Date(now).toLocaleString(undefined, {
            month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
        });
        const cleanLabel = String(label || '').trim() || ('Cloud Save — ' + niceTime);
        const slotDoc = {
            ...localState,
            _slotMeta: {
                id: id,
                label: cleanLabel,
                createdAt: now,
                source: getDeviceId()
            }
        };
        const bytes = computeByteSize(slotDoc);
        const slotRef = window.fbDoc(window.fbDb, 'appData', 'cloudSave_' + id);
        await window.fbSetDoc(slotRef, slotDoc);

        const existing = await listCloudSlots();
        const meta = {
            id: id,
            label: cleanLabel,
            createdAt: now,
            bytes: bytes,
            source: getDeviceId(),
            stats: computeStateStats(localState)
        };
        const updated = [meta, ...existing.filter((s) => s && s.id !== id)];
        const kept = updated.slice(0, MAX_CLOUD_SLOTS);
        const dropped = updated.slice(MAX_CLOUD_SLOTS);

        const idxRef = window.fbDoc(window.fbDb, 'appData', 'cloudSaveIndex');
        await window.fbSetDoc(idxRef, { slots: kept, updatedAt: now });

        if (typeof window.fbDeleteDoc === 'function') {
            for (let i = 0; i < dropped.length; i++) {
                try {
                    const oldRef = window.fbDoc(window.fbDb, 'appData', 'cloudSave_' + dropped[i].id);
                    await window.fbDeleteDoc(oldRef);
                } catch (e) {}
            }
        }
        return kept;
    }

    async function getCloudSlotData(slotId) {
        if (!isBrowser || !window.fbDb) throw new Error('Firebase not ready');
        const slotRef = window.fbDoc(window.fbDb, 'appData', 'cloudSave_' + slotId);
        const snap = await window.fbGetDoc(slotRef);
        if (!snap.exists()) throw new Error('Cloud save slot not found');
        return sanitizeState(snap.data());
    }

    async function restoreCloudSlot(slotId) {
        const slotState = await getCloudSlotData(slotId);
        createSafetyBackup('Pre-Cloud-Restore Backup', 'safety');
        slotState.lastUpdated = Date.now();
        writeLocalStateRemote(slotState);
        deliverToPage(slotState);
        await flushPush(true);
        return slotState;
    }

    async function deleteCloudSlot(slotId) {
        if (!isBrowser || !window.fbDb) throw new Error('Firebase not ready');
        const existing = await listCloudSlots();
        const remaining = existing.filter((s) => s && s.id !== slotId);
        const idxRef = window.fbDoc(window.fbDb, 'appData', 'cloudSaveIndex');
        await window.fbSetDoc(idxRef, { slots: remaining, updatedAt: Date.now() });
        if (typeof window.fbDeleteDoc === 'function') {
            try {
                const slotRef = window.fbDoc(window.fbDb, 'appData', 'cloudSave_' + slotId);
                await window.fbDeleteDoc(slotRef);
            } catch (e) {}
        }
        return remaining;
    }

    // --- Bootstrapping Storage Hook & Events ---
    if (isBrowser) {
        lastSyncedRev = readLocalRev();
        statusObj.lastSyncedRev = lastSyncedRev;
        statusObj.enabled = readEnabledPref();
        statusObj.dirty = isDirtyLocal();
        lastKnownSig = normalizeForSignature(readLocalStateSafe());

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            statusObj.state = 'offline';
        } else if (!statusObj.enabled) {
            statusObj.state = 'paused';
        }

        if (!window.__frogStorageHooked && typeof Storage !== 'undefined' && Storage.prototype) {
            window.__frogStorageHooked = true;
            const origSetItem = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key, value) {
                origSetItem.call(this, key, value);
                if (key === STATE_KEY && !isApplyingRemote && this === window.localStorage) {
                    notifyLocalSave();
                }
            };
        }

        window.addEventListener('firebase-ready', () => {
            initFirebaseAuth();
            initFirebaseListener();
        });
        if (window.fbAuth) initFirebaseAuth();
        if (window.fbDb) initFirebaseListener();

        window.addEventListener('online', () => {
            if (!readEnabledPref()) {
                emitStatus({ state: 'paused' });
                return;
            }
            if (isDirtyLocal() || pushTimer) {
                flushPush(false);
            } else {
                emitStatus({ state: initialCloudLoaded ? 'synced' : 'connecting' });
            }
        });

        window.addEventListener('offline', () => {
            emitStatus({ state: 'offline' });
        });

        document.addEventListener('visibilitychange', () => {
            if (!window.fbDb || !readEnabledPref()) return;
            if (isDirtyLocal()) {
                flushPush(false);
            }
        });
    }

    function registerPage(opts) {
        if (opts && typeof opts.onRemoteUpdate === 'function') {
            pageCallbacks.add(opts.onRemoteUpdate);
        }
        if (isBrowser && window.fbDb && !firebaseHooked) {
            initFirebaseListener();
        }
    }

    function setEnabled(val) {
        const next = Boolean(val);
        if (isBrowser) {
            try { localStorage.setItem(ENABLED_KEY, next ? '1' : '0'); } catch (e) {}
        }
        if (!next) {
            if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
            emitStatus({ enabled: false, state: 'paused' });
        } else {
            emitStatus({ enabled: true, state: (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'connecting' });
            if (isBrowser && window.fbDb) {
                if (!firebaseHooked) initFirebaseListener();
                else flushPush(false);
            }
        }
    }

    return {
        MAX_CLOUD_BYTES,
        MAX_CLOUD_SLOTS,
        sanitizeState,
        computeByteSize,
        formatBytes,
        normalizeForSignature,
        isEffectivelyEmptyState,
        decideSyncAction,
        computeStateStats,
        isPermissionDeniedError,
        registerPage,
        notifyLocalSave,
        syncNow: () => flushPush(false),
        pushImmediate: () => flushPush(true),
        signInWithGoogle,
        signOutCloud,
        getAuthUser,
        isEnabled: readEnabledPref,
        setEnabled,
        getStatus: () => ({ ...statusObj, enabled: readEnabledPref(), dirty: isDirtyLocal(), lastSyncedRev }),
        onStatusChange: (fn) => {
            if (typeof fn === 'function') {
                statusListeners.add(fn);
                try { fn({ ...statusObj }); } catch (e) {}
            }
            return () => statusListeners.delete(fn);
        },
        listCloudSlots,
        createCloudSlot,
        getCloudSlotData,
        restoreCloudSlot,
        deleteCloudSlot
    };
});
