(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.FrogSyncMerge = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    const SYNC_META_KEYS = ['_source', '_timestamp', '_rev', '_slotMeta', '_remoteSignal', '_signalSource', '_signalTime'];

    function deepClone(obj) {
        if (obj === undefined || obj === null) return obj;
        return JSON.parse(JSON.stringify(obj));
    }

    function sanitizeState(obj) {
        const clean = deepClone(obj && typeof obj === 'object' ? obj : {});
        SYNC_META_KEYS.forEach(k => delete clean[k]);
        return clean;
    }

    function toArray(val) {
        if (Array.isArray(val)) return val.filter(item => item !== null && item !== undefined);
        if (val && typeof val === 'object') {
            return Object.values(val).filter(item => item !== null && item !== undefined);
        }
        return [];
    }

    function normText(str) {
        return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
    }

    function stripHtml(html) {
        return String(html || '')
            .replace(/<[^>]*>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .trim()
            .replace(/\s+/g, ' ');
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function nextUniqueId(existingIds, preferredId) {
        if (preferredId !== undefined && preferredId !== null && !existingIds.has(String(preferredId))) {
            existingIds.add(String(preferredId));
            return preferredId;
        }
        let candidate = Date.now() + Math.floor(Math.random() * 100000);
        while (existingIds.has(String(candidate))) {
            candidate += 1;
        }
        existingIds.add(String(candidate));
        return candidate;
    }

    function mergeHtmlNote(localHtml, incHtml) {
        const aRaw = String(localHtml || '');
        const bRaw = String(incHtml || '');
        const aPlain = stripHtml(aRaw);
        const bPlain = stripHtml(bRaw);
        if (!aPlain && !bPlain) return { value: '', merged: false };
        if (!aPlain) return { value: bRaw, merged: true };
        if (!bPlain) return { value: aRaw, merged: false };
        if (aPlain === bPlain) {
            return { value: aRaw.length >= bRaw.length ? aRaw : bRaw, merged: false };
        }
        if (aPlain.includes(bPlain)) return { value: aRaw, merged: false };
        if (bPlain.includes(aPlain)) return { value: bRaw, merged: true };
        return {
            value: `${aRaw}<br><hr style="border:0;border-top:1px dashed #3f3f46;margin:10px 0;"><div style="color:#a1a1aa;font-size:0.75rem;">[Merged Note]</div>${bRaw}`,
            merged: true
        };
    }

    function mergePlainNote(localNote, incNote) {
        const a = String(localNote || '').trim();
        const b = String(incNote || '').trim();
        if (!a && !b) return '';
        if (!a) return b;
        if (!b) return a;
        if (a.toLowerCase() === b.toLowerCase()) return a;
        if (a.toLowerCase().includes(b.toLowerCase())) return a;
        if (b.toLowerCase().includes(a.toLowerCase())) return b;
        return `${a} | ${b}`;
    }

    function getMileageSig(t) {
        return `${t.date || ''}|${normText(t.start)}|${normText(t.dest)}|${Math.round(Number(t.miles) || 0)}|${Math.round(Number(t.odoStart) || 0)}`;
    }

    function mergeStates(localRaw, incomingRaw) {
        const local = sanitizeState(localRaw);
        const inc = sanitizeState(incomingRaw);
        const merged = deepClone(local);

        const summary = {
            tasksAddedFromIncoming: 0,
            tasksKeptFromLocal: 0,
            tasksCompletedSynced: 0,
            taskDaysAffected: [],
            incomingTaskSamples: [],
            localOnlyTaskSamples: [],
            backlogAddedFromIncoming: 0,
            backlogKeptFromLocal: 0,
            goalsAddedFromIncoming: 0,
            goalsKeptFromLocal: 0,
            milestonesAddedFromIncoming: 0,
            habitsAddedFromIncoming: 0,
            habitLogsAddedFromIncoming: 0,
            habitLogsKeptFromLocal: 0,
            flashcardsAddedFromIncoming: 0,
            flashcardsKeptFromLocal: 0,
            studyDaysAdded: 0,
            mileageAddedFromIncoming: 0,
            mileageKeptFromLocal: 0,
            workoutsAddedFromIncoming: 0,
            workoutsKeptFromLocal: 0,
            templatesAddedFromIncoming: 0,
            climbingAddedFromIncoming: 0,
            climbingKeptFromLocal: 0,
            breathingAddedFromIncoming: 0,
            intervalPresetsAddedFromIncoming: 0,
            personalNotesAddedFromIncoming: 0,
            personalNotesKeptFromLocal: 0,
            cookbookAddedFromIncoming: 0,
            cookbookKeptFromLocal: 0,
            notesMerged: 0,
            totalIncomingChanges: 0,
            totalLocalPreserved: 0,
            hasAnyDifference: false
        };

        // 1. Daily Tasks (dailyData)
        const localDaily = (local.dailyData && typeof local.dailyData === 'object') ? local.dailyData : {};
        const incDaily = (inc.dailyData && typeof inc.dailyData === 'object') ? inc.dailyData : {};
        const allDates = Array.from(new Set([...Object.keys(localDaily), ...Object.keys(incDaily)])).sort().reverse();
        merged.dailyData = {};

        allDates.forEach(dateKey => {
            const lDay = localDaily[dateKey] || {};
            const iDay = incDaily[dateKey] || {};
            const lHabits = toArray(lDay.habits).filter(h => typeof h === 'object').map(deepClone);
            const iHabits = toArray(iDay.habits).filter(h => typeof h === 'object').map(deepClone);

            const mergedHabits = lHabits.map(h => ({ ...h }));
            const existingIds = new Set();
            const byId = new Map();
            const byTextQueues = new Map();
            const matchedLocalIndices = new Set();

            mergedHabits.forEach((h, idx) => {
                if (h.id !== undefined && h.id !== null) {
                    existingIds.add(String(h.id));
                    byId.set(String(h.id), idx);
                }
                const nt = normText(h.text);
                if (nt) {
                    if (!byTextQueues.has(nt)) byTextQueues.set(nt, []);
                    byTextQueues.get(nt).push(idx);
                }
            });

            let dayAdded = 0;

            iHabits.forEach(ih => {
                let matchIdx = -1;
                if (ih.id !== undefined && ih.id !== null && byId.has(String(ih.id))) {
                    matchIdx = byId.get(String(ih.id));
                } else {
                    const nt = normText(ih.text);
                    if (nt && byTextQueues.has(nt)) {
                        const queue = byTextQueues.get(nt);
                        const avail = queue.find(idx => !matchedLocalIndices.has(idx));
                        if (avail !== undefined) matchIdx = avail;
                    }
                }

                if (matchIdx !== -1) {
                    matchedLocalIndices.add(matchIdx);
                    const target = mergedHabits[matchIdx];
                    if (!target.done && ih.done) {
                        target.done = true;
                        summary.tasksCompletedSynced += 1;
                    }
                    if (!target.isFrog && ih.isFrog) {
                        target.isFrog = true;
                    }
                    if (target.col === undefined || target.col === null) {
                        target.col = ih.col !== undefined ? ih.col : 1;
                    }
                    if (!target.linkedHabitId && ih.linkedHabitId !== undefined && ih.linkedHabitId !== null && ih.linkedHabitId !== '') {
                        target.linkedHabitId = ih.linkedHabitId;
                        if (!target.linkedVariationId && ih.linkedVariationId) {
                            target.linkedVariationId = ih.linkedVariationId;
                        }
                    }
                    if (!target.routineId && ih.routineId) {
                        target.routineId = ih.routineId;
                    }
                } else {
                    const cloned = deepClone(ih);
                    cloned.id = nextUniqueId(existingIds, cloned.id);
                    if (cloned.col === undefined || cloned.col === null) cloned.col = 1;
                    cloned.done = Boolean(cloned.done);
                    cloned.isFrog = Boolean(cloned.isFrog);
                    mergedHabits.push(cloned);
                    dayAdded += 1;
                    summary.tasksAddedFromIncoming += 1;
                    summary.incomingTaskSamples.push({
                        date: dateKey,
                        text: String(cloned.text || '(Untitled task)'),
                        isFrog: Boolean(cloned.isFrog)
                    });
                }
            });

            mergedHabits.forEach((h, idx) => {
                if (idx < lHabits.length && !matchedLocalIndices.has(idx)) {
                    summary.tasksKeptFromLocal += 1;
                    summary.localOnlyTaskSamples.push({
                        date: dateKey,
                        text: String(h.text || '(Untitled task)'),
                        isFrog: Boolean(h.isFrog)
                    });
                }
            });

            if (dayAdded > 0) summary.taskDaysAffected.push(dateKey);

            const total = mergedHabits.length;
            const doneCount = mergedHabits.filter(h => h.done).length;
            const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;
            const isDayOff = Boolean(lDay.isDayOff || iDay.isDayOff);

            const dayObj = { habits: mergedHabits, percent };
            if (isDayOff) dayObj.isDayOff = true;
            merged.dailyData[dateKey] = dayObj;
        });

        // 2. Backlog
        const lBacklog = toArray(local.backlog).filter(b => typeof b === 'object').map(deepClone);
        const iBacklog = toArray(inc.backlog).filter(b => typeof b === 'object').map(deepClone);
        const mergedBacklog = lBacklog.map(b => ({ ...b }));
        const blIds = new Set(mergedBacklog.map(b => String(b.id)));
        const blTextSet = new Set(mergedBacklog.map(b => normText(b.text)).filter(Boolean));
        const incBlIds = new Set(iBacklog.map(b => String(b.id)));
        const incBlTexts = new Set(iBacklog.map(b => normText(b.text)).filter(Boolean));

        lBacklog.forEach(b => {
            const nt = normText(b.text);
            if (!incBlIds.has(String(b.id)) && (!nt || !incBlTexts.has(nt))) {
                summary.backlogKeptFromLocal += 1;
            }
        });

        iBacklog.forEach(ib => {
            const nt = normText(ib.text);
            const hasId = ib.id !== undefined && ib.id !== null && blIds.has(String(ib.id));
            const hasText = nt && blTextSet.has(nt);
            if (!hasId && !hasText) {
                const cloned = deepClone(ib);
                cloned.id = nextUniqueId(blIds, cloned.id);
                mergedBacklog.push(cloned);
                if (nt) blTextSet.add(nt);
                summary.backlogAddedFromIncoming += 1;
            }
        });
        merged.backlog = mergedBacklog;

        // 3. Long-Term Goals
        const lGoals = toArray(local.longTermGoals).filter(g => typeof g === 'object').map(deepClone);
        const iGoals = toArray(inc.longTermGoals).filter(g => typeof g === 'object').map(deepClone);
        const mergedGoals = lGoals.map(g => ({
            ...g,
            milestones: toArray(g.milestones).map(deepClone),
            routine: toArray(g.routine).map(String),
            datasets: toArray(g.datasets).map(deepClone),
            notes: g.notes || ''
        }));

        const goalIds = new Set();
        const goalById = new Map();
        const goalByText = new Map();
        const matchedGoalIndices = new Set();

        mergedGoals.forEach((g, idx) => {
            if (g.id !== undefined && g.id !== null) {
                goalIds.add(String(g.id));
                goalById.set(String(g.id), idx);
            }
            const nt = normText(g.text);
            if (nt && !goalByText.has(nt)) goalByText.set(nt, idx);
        });

        iGoals.forEach(ig => {
            let matchIdx = -1;
            if (ig.id !== undefined && ig.id !== null && goalById.has(String(ig.id))) {
                matchIdx = goalById.get(String(ig.id));
            } else {
                const nt = normText(ig.text);
                if (nt && goalByText.has(nt)) matchIdx = goalByText.get(nt);
            }

            if (matchIdx !== -1) {
                matchedGoalIndices.add(matchIdx);
                const target = mergedGoals[matchIdx];
                const isAchieved = Boolean(target.done || ig.done || target.status === 'achieved' || ig.status === 'achieved');
                target.done = isAchieved;
                if (isAchieved) {
                    target.status = 'achieved';
                    target.achievedAt = target.achievedAt || ig.achievedAt || Date.now();
                } else if (!target.status && ig.status) {
                    target.status = ig.status;
                }

                // Milestones
                const msIds = new Set(target.milestones.map(m => String(m.id)));
                const msById = new Map();
                const msByText = new Map();
                target.milestones.forEach((m, idx) => {
                    msById.set(String(m.id), idx);
                    const nt = normText(m.text);
                    if (nt && !msByText.has(nt)) msByText.set(nt, idx);
                });
                toArray(ig.milestones).forEach(im => {
                    let mIdx = -1;
                    if (im.id !== undefined && msById.has(String(im.id))) mIdx = msById.get(String(im.id));
                    else if (normText(im.text) && msByText.has(normText(im.text))) mIdx = msByText.get(normText(im.text));
                    if (mIdx !== -1) {
                        target.milestones[mIdx].done = Boolean(target.milestones[mIdx].done || im.done);
                    } else {
                        const clonedM = deepClone(im);
                        clonedM.id = nextUniqueId(msIds, clonedM.id);
                        target.milestones.push(clonedM);
                        summary.milestonesAddedFromIncoming += 1;
                    }
                });

                // Routine
                const rSet = new Set(target.routine.map(normText));
                toArray(ig.routine).forEach(rt => {
                    const nt = normText(rt);
                    if (nt && !rSet.has(nt)) {
                        target.routine.push(String(rt));
                        rSet.add(nt);
                    }
                });

                // Notes
                const noteRes = mergeHtmlNote(target.notes, ig.notes);
                target.notes = noteRes.value;
                if (noteRes.merged) summary.notesMerged += 1;

                // Datasets
                const dsByLabel = new Map();
                target.datasets.forEach((ds, idx) => dsByLabel.set(normText(ds.label), idx));
                toArray(ig.datasets).forEach(ids => {
                    const key = normText(ids.label);
                    if (dsByLabel.has(key)) {
                        const tDs = target.datasets[dsByLabel.get(key)];
                        if (!Array.isArray(tDs.data)) tDs.data = [];
                        const pIds = new Set(tDs.data.map(p => String(p.id)));
                        const pSigs = new Set(tDs.data.map(p => `${p.date}|${p.value}`));
                        toArray(ids.data).forEach(pt => {
                            const sig = `${pt.date}|${pt.value}`;
                            if (!pIds.has(String(pt.id)) && !pSigs.has(sig)) {
                                const clonedPt = deepClone(pt);
                                clonedPt.id = nextUniqueId(pIds, clonedPt.id);
                                tDs.data.push(clonedPt);
                                pSigs.add(sig);
                            }
                        });
                        tDs.data.sort((a, b) => new Date(a.date) - new Date(b.date));
                    } else {
                        target.datasets.push(deepClone(ids));
                    }
                });
            } else {
                const clonedG = deepClone(ig);
                clonedG.id = nextUniqueId(goalIds, clonedG.id);
                clonedG.milestones = toArray(clonedG.milestones);
                clonedG.routine = toArray(clonedG.routine);
                clonedG.datasets = toArray(clonedG.datasets);
                clonedG.notes = clonedG.notes || '';
                mergedGoals.push(clonedG);
                summary.goalsAddedFromIncoming += 1;
            }
        });

        lGoals.forEach((_, idx) => {
            if (!matchedGoalIndices.has(idx)) summary.goalsKeptFromLocal += 1;
        });
        merged.longTermGoals = mergedGoals;

        // 4. Month Notes & Study Notes
        ['monthNotes', 'studyNotes'].forEach(field => {
            const lMap = (local[field] && typeof local[field] === 'object') ? local[field] : {};
            const iMap = (inc[field] && typeof inc[field] === 'object') ? inc[field] : {};
            const out = {};
            const keys = new Set([...Object.keys(lMap), ...Object.keys(iMap)]);
            keys.forEach(k => {
                const res = mergeHtmlNote(lMap[k], iMap[k]);
                if (res.value) out[k] = res.value;
                if (res.merged) summary.notesMerged += 1;
            });
            merged[field] = out;
        });

        // 5. Life Habits (habits.html)
        const hasLocalHabits = Array.isArray(local.lifeHabits);
        const hasIncHabits = Array.isArray(inc.lifeHabits);
        if (hasLocalHabits || hasIncHabits) {
            const lLife = toArray(local.lifeHabits).filter(h => typeof h === 'object').map(deepClone);
            const iLife = toArray(inc.lifeHabits).filter(h => typeof h === 'object').map(deepClone);
            const mergedLife = lLife.map(h => ({ ...h }));
            const lhIds = new Set();
            const lhById = new Map();
            const lhByName = new Map();

            mergedLife.forEach((h, idx) => {
                if (h.id !== undefined && h.id !== null) {
                    lhIds.add(String(h.id));
                    lhById.set(String(h.id), idx);
                }
                const nm = normText(h.name);
                if (nm && !lhByName.has(nm)) lhByName.set(nm, idx);
            });

            iLife.forEach(ih => {
                let matchIdx = -1;
                if (ih.id !== undefined && ih.id !== null && lhById.has(String(ih.id))) {
                    matchIdx = lhById.get(String(ih.id));
                } else {
                    const nm = normText(ih.name);
                    if (nm && lhByName.has(nm)) matchIdx = lhByName.get(nm);
                }

                if (matchIdx !== -1) {
                    const target = mergedLife[matchIdx];
                    if (ih.createdAt && (!target.createdAt || ih.createdAt < target.createdAt)) {
                        target.createdAt = ih.createdAt;
                    }
                    // Merge variations
                    const tVars = toArray(target.variations).map(deepClone);
                    const vIds = new Set(tVars.map(v => String(v.id)));
                    const vNames = new Set(tVars.map(v => normText(v.name)));
                    toArray(ih.variations).forEach(iv => {
                        if (!vIds.has(String(iv.id)) && !vNames.has(normText(iv.name))) {
                            tVars.push(deepClone(iv));
                            vIds.add(String(iv.id));
                            vNames.add(normText(iv.name));
                        }
                    });
                    target.variations = tVars;

                    // Merge combos
                    target.combos = { ...(ih.combos || {}), ...(target.combos || {}) };

                    // Merge logs per date
                    const tLogs = (target.logs && typeof target.logs === 'object') ? deepClone(target.logs) : {};
                    const iLogs = (ih.logs && typeof ih.logs === 'object') ? ih.logs : {};
                    const allLogDates = new Set([...Object.keys(tLogs), ...Object.keys(iLogs)]);
                    allLogDates.forEach(dStr => {
                        const a = tLogs[dStr];
                        const b = iLogs[dStr];
                        if (!a && b) {
                            tLogs[dStr] = deepClone(b);
                            if (b.stamped || b.rest || b.note) summary.habitLogsAddedFromIncoming += 1;
                        } else if (a && !b) {
                            if (a.stamped || a.rest || a.note) summary.habitLogsKeptFromLocal += 1;
                        } else if (a && b) {
                            const stamped = Boolean(a.stamped || b.stamped);
                            const rest = stamped ? false : Boolean(a.rest || b.rest);
                            const aVars = Array.isArray(a.variationIds) ? a.variationIds : (a.variationId ? [a.variationId] : []);
                            const bVars = Array.isArray(b.variationIds) ? b.variationIds : (b.variationId ? [b.variationId] : []);
                            const variationIds = Array.from(new Set([...aVars, ...bVars].filter(Boolean)));
                            const note = mergePlainNote(a.note, b.note);
                            const changed = (!a.stamped && stamped) || (!a.rest && rest) || variationIds.length > aVars.length || note !== (a.note || '').trim();
                            if (changed) summary.habitLogsAddedFromIncoming += 1;
                            tLogs[dStr] = { ...a, stamped, rest, variationIds, note };
                        }
                    });
                    target.logs = tLogs;
                } else {
                    const clonedH = deepClone(ih);
                    clonedH.id = nextUniqueId(lhIds, clonedH.id);
                    mergedLife.push(clonedH);
                    summary.habitsAddedFromIncoming += 1;
                    const logCount = Object.values(clonedH.logs || {}).filter(l => l && (l.stamped || l.rest)).length;
                    summary.habitLogsAddedFromIncoming += logCount;
                }
            });
            merged.lifeHabits = mergedLife;
        }

        // 6. Flashcards, Study Days & New Tracker
        const lCards = toArray(local.flashcards).filter(c => typeof c === 'object').map(deepClone);
        const iCards = toArray(inc.flashcards).filter(c => typeof c === 'object').map(deepClone);
        const mergedCards = lCards.map(c => ({ ...c }));
        const fcIds = new Set();
        const fcById = new Map();
        const fcByKey = new Map();
        const matchedCardIndices = new Set();

        const cardSig = c => {
            const f = normText(c.front);
            const b = normText(c.back);
            return (f || b) ? `${f}||${b}` : '';
        };

        mergedCards.forEach((c, idx) => {
            if (c.id !== undefined && c.id !== null) {
                fcIds.add(String(c.id));
                fcById.set(String(c.id), idx);
            }
            const sig = cardSig(c);
            if (sig && !fcByKey.has(sig)) fcByKey.set(sig, idx);
        });

        iCards.forEach(ic => {
            let matchIdx = -1;
            if (ic.id !== undefined && ic.id !== null && fcById.has(String(ic.id))) {
                matchIdx = fcById.get(String(ic.id));
            } else {
                const sig = cardSig(ic);
                if (sig && fcByKey.has(sig)) matchIdx = fcByKey.get(sig);
            }

            if (matchIdx !== -1) {
                matchedCardIndices.add(matchIdx);
                const lc = mergedCards[matchIdx];
                const incWinsProgress =
                    (ic.status === 'burned' && lc.status !== 'burned') ||
                    ((ic.reviews || 0) > (lc.reviews || 0)) ||
                    ((ic.reviews || 0) === (lc.reviews || 0) && (ic.nextReview || 0) > (lc.nextReview || 0));

                const winner = incWinsProgress ? deepClone(ic) : deepClone(lc);
                const other = incWinsProgress ? lc : ic;
                if (!winner.frontImg && other.frontImg) winner.frontImg = other.frontImg;
                if (!winner.backImg && other.backImg) winner.backImg = other.backImg;
                if (!winner.hint && other.hint) winner.hint = other.hint;
                if (!winner.articleRef && other.articleRef) winner.articleRef = other.articleRef;
                if (!winner.laymanAnswer && other.laymanAnswer) {
                    winner.laymanAnswer = other.laymanAnswer;
                } else if (other.laymanAnswer && Number(other.updatedAt || 0) > Number(winner.updatedAt || 0)) {
                    winner.laymanAnswer = other.laymanAnswer;
                }
                if (!winner.category && other.category) {
                    winner.category = other.category;
                } else if (other.category && Number(other.updatedAt || 0) > Number(winner.updatedAt || 0)) {
                    winner.category = other.category;
                }
                const maxUpd = Math.max(Number(winner.updatedAt) || 0, Number(other.updatedAt) || 0);
                if (maxUpd > 0) winner.updatedAt = maxUpd;
                const maxBurnedAt = Math.max(Number(winner.burnedAt) || 0, Number(other.burnedAt) || 0);
                if (maxBurnedAt > 0) winner.burnedAt = maxBurnedAt;
                const maxBurnCount = Math.max(Number(winner.burnCount) || 0, Number(other.burnCount) || 0);
                if (maxBurnCount > 0) winner.burnCount = maxBurnCount;
                const altUnion = Array.from(new Set([...toArray(winner.altQuestions), ...toArray(other.altQuestions)]));
                if (altUnion.length > 0) winner.altQuestions = altUnion;
                mergedCards[matchIdx] = winner;
            } else {
                const clonedC = deepClone(ic);
                clonedC.id = nextUniqueId(fcIds, clonedC.id);
                mergedCards.push(clonedC);
                summary.flashcardsAddedFromIncoming += 1;
            }
        });

        lCards.forEach((_, idx) => {
            if (!matchedCardIndices.has(idx)) summary.flashcardsKeptFromLocal += 1;
        });
        merged.flashcards = mergedCards;

        const hasFcCategories = Array.isArray(local.fcCategories) || Array.isArray(inc.fcCategories);
        const catSeen = new Set();
        const mergedCats = [];
        [...toArray(local.fcCategories), ...toArray(inc.fcCategories)].forEach(rawCat => {
            const cName = String(rawCat || '').trim();
            const cKey = normText(cName);
            if (cKey && !catSeen.has(cKey)) {
                catSeen.add(cKey);
                mergedCats.push(cName);
            }
        });
        if (mergedCats.length > 0 || hasFcCategories) {
            merged.fcCategories = mergedCats;
        }

        const lCatLimits = (local.fcCategoryLimits && typeof local.fcCategoryLimits === 'object' && !Array.isArray(local.fcCategoryLimits)) ? local.fcCategoryLimits : null;
        const iCatLimits = (inc.fcCategoryLimits && typeof inc.fcCategoryLimits === 'object' && !Array.isArray(inc.fcCategoryLimits)) ? inc.fcCategoryLimits : null;
        if (lCatLimits || iCatLimits) {
            const mergedLimits = {};
            const allLimitKeys = new Set([
                ...(lCatLimits ? Object.keys(lCatLimits) : []),
                ...(iCatLimits ? Object.keys(iCatLimits) : [])
            ]);
            const incNewer = (Number(inc.lastUpdated) || 0) > (Number(local.lastUpdated) || 0);
            allLimitKeys.forEach(cat => {
                const lv = lCatLimits && lCatLimits[cat] !== undefined ? Number(lCatLimits[cat]) : NaN;
                const iv = iCatLimits && iCatLimits[cat] !== undefined ? Number(iCatLimits[cat]) : NaN;
                const lValid = Number.isFinite(lv) && lv >= 0;
                const iValid = Number.isFinite(iv) && iv >= 0;
                if (lValid && iValid) {
                    mergedLimits[cat] = Math.round(incNewer ? iv : lv);
                } else if (lValid) {
                    mergedLimits[cat] = Math.round(lv);
                } else if (iValid) {
                    mergedLimits[cat] = Math.round(iv);
                }
            });
            if (Object.keys(mergedLimits).length > 0 || local.fcCategoryLimits || inc.fcCategoryLimits) {
                merged.fcCategoryLimits = mergedLimits;
            }
        }

        const lCatSettings = (local.fcCategorySettings && typeof local.fcCategorySettings === 'object' && !Array.isArray(local.fcCategorySettings)) ? local.fcCategorySettings : null;
        const iCatSettings = (inc.fcCategorySettings && typeof inc.fcCategorySettings === 'object' && !Array.isArray(inc.fcCategorySettings)) ? inc.fcCategorySettings : null;
        if (lCatSettings || iCatSettings) {
            const mergedSettings = {};
            const allSettingKeys = new Set([
                ...(lCatSettings ? Object.keys(lCatSettings) : []),
                ...(iCatSettings ? Object.keys(iCatSettings) : [])
            ]);
            const incNewerSettings = (Number(inc.lastUpdated) || 0) > (Number(local.lastUpdated) || 0);
            allSettingKeys.forEach(cat => {
                const ls = lCatSettings && lCatSettings[cat] && typeof lCatSettings[cat] === 'object' ? lCatSettings[cat] : null;
                const is = iCatSettings && iCatSettings[cat] && typeof iCatSettings[cat] === 'object' ? iCatSettings[cat] : null;
                if (ls && is) {
                    mergedSettings[cat] = deepClone(incNewerSettings ? is : ls);
                } else if (ls) {
                    mergedSettings[cat] = deepClone(ls);
                } else if (is) {
                    mergedSettings[cat] = deepClone(is);
                }
            });
            if (Object.keys(mergedSettings).length > 0 || local.fcCategorySettings || inc.fcCategorySettings) {
                merged.fcCategorySettings = mergedSettings;
            }
        }

        const hasRemovedStarterCats = Array.isArray(local.fcRemovedStarterCats) || Array.isArray(inc.fcRemovedStarterCats);
        if (hasRemovedStarterCats) {
            const remSeen = new Set();
            const mergedRemoved = [];
            [...toArray(local.fcRemovedStarterCats), ...toArray(inc.fcRemovedStarterCats)].forEach(rawCat => {
                const cName = String(rawCat || '').trim();
                const cKey = normText(cName);
                if (cKey && !remSeen.has(cKey)) {
                    remSeen.add(cKey);
                    mergedRemoved.push(cName);
                }
            });
            merged.fcRemovedStarterCats = mergedRemoved;
        }

        const hasHiddenCats = Array.isArray(local.fcHiddenCategories) || Array.isArray(inc.fcHiddenCategories);
        if (hasHiddenCats) {
            const incNewerHidden = (Number(inc.lastUpdated) || 0) > (Number(local.lastUpdated) || 0);
            let chosenHidden = [];
            if (Array.isArray(local.fcHiddenCategories) && Array.isArray(inc.fcHiddenCategories)) {
                chosenHidden = incNewerHidden ? inc.fcHiddenCategories : local.fcHiddenCategories;
            } else {
                chosenHidden = Array.isArray(inc.fcHiddenCategories) ? inc.fcHiddenCategories : local.fcHiddenCategories;
            }
            const hidSeen = new Set();
            const mergedHidden = [];
            chosenHidden.forEach(rawCat => {
                const cName = String(rawCat || '').trim();
                const cKey = normText(cName);
                if (cKey && !hidSeen.has(cKey)) {
                    hidSeen.add(cKey);
                    mergedHidden.push(cKey === 'all' ? 'all' : cName);
                }
            });
            merged.fcHiddenCategories = mergedHidden;
        }

        if (typeof local.fcLastCategory === 'string' || typeof inc.fcLastCategory === 'string') {
            const incNewerLast = (Number(inc.lastUpdated) || 0) > (Number(local.lastUpdated) || 0);
            if (typeof local.fcLastCategory === 'string' && typeof inc.fcLastCategory === 'string') {
                merged.fcLastCategory = incNewerLast ? inc.fcLastCategory : local.fcLastCategory;
            } else {
                merged.fcLastCategory = typeof inc.fcLastCategory === 'string' ? inc.fcLastCategory : local.fcLastCategory;
            }
        }

        const lPrestige = (local.fcPrestige && typeof local.fcPrestige === 'object' && !Array.isArray(local.fcPrestige)) ? local.fcPrestige : null;
        const iPrestige = (inc.fcPrestige && typeof inc.fcPrestige === 'object' && !Array.isArray(inc.fcPrestige)) ? inc.fcPrestige : null;
        if (lPrestige || iPrestige) {
            const mergedPrestige = {};
            const pKeys = new Set([
                ...(lPrestige ? Object.keys(lPrestige) : []),
                ...(iPrestige ? Object.keys(iPrestige) : [])
            ]);
            pKeys.forEach(k => {
                mergedPrestige[k] = Math.max(Number(lPrestige && lPrestige[k]) || 0, Number(iPrestige && iPrestige[k]) || 0);
            });
            merged.fcPrestige = mergedPrestige;
        }
        const maxTotalBurns = Math.max(Number(local.fcTotalBurns) || 0, Number(inc.fcTotalBurns) || 0);
        if (maxTotalBurns > 0 || local.fcTotalBurns !== undefined || inc.fcTotalBurns !== undefined) {
            merged.fcTotalBurns = maxTotalBurns;
        }

        const lStudyDays = new Set(toArray(local.fcStudyDays).map(String));
        const iStudyDays = toArray(inc.fcStudyDays).map(String);
        iStudyDays.forEach(d => {
            if (!lStudyDays.has(d)) {
                lStudyDays.add(d);
                summary.studyDaysAdded += 1;
            }
        });
        merged.fcStudyDays = Array.from(lStudyDays).sort();

        const lTracker = (local.fcNewTracker && typeof local.fcNewTracker === 'object') ? local.fcNewTracker : {};
        const iTracker = (inc.fcNewTracker && typeof inc.fcNewTracker === 'object') ? inc.fcNewTracker : {};
        const mergedTracker = { ...lTracker };
        Object.keys(iTracker).forEach(k => {
            mergedTracker[k] = Math.max(Number(mergedTracker[k]) || 0, Number(iTracker[k]) || 0);
        });
        merged.fcNewTracker = mergedTracker;

        const lCatTracker = (local.fcNewTrackerByCat && typeof local.fcNewTrackerByCat === 'object' && !Array.isArray(local.fcNewTrackerByCat)) ? local.fcNewTrackerByCat : null;
        const iCatTracker = (inc.fcNewTrackerByCat && typeof inc.fcNewTrackerByCat === 'object' && !Array.isArray(inc.fcNewTrackerByCat)) ? inc.fcNewTrackerByCat : null;
        if (lCatTracker || iCatTracker) {
            const mergedCatTracker = {};
            const dateKeys = new Set([
                ...(lCatTracker ? Object.keys(lCatTracker) : []),
                ...(iCatTracker ? Object.keys(iCatTracker) : [])
            ]);
            dateKeys.forEach(dk => {
                const lDay = (lCatTracker && lCatTracker[dk] && typeof lCatTracker[dk] === 'object') ? lCatTracker[dk] : {};
                const iDay = (iCatTracker && iCatTracker[dk] && typeof iCatTracker[dk] === 'object') ? iCatTracker[dk] : {};
                const dayOut = {};
                const cats = new Set([...Object.keys(lDay), ...Object.keys(iDay)]);
                cats.forEach(cat => {
                    dayOut[cat] = Math.max(Number(lDay[cat]) || 0, Number(iDay[cat]) || 0);
                });
                mergedCatTracker[dk] = dayOut;
            });
            if (Object.keys(mergedCatTracker).length > 0 || local.fcNewTrackerByCat || inc.fcNewTrackerByCat) {
                merged.fcNewTrackerByCat = mergedCatTracker;
            }
        }

        // 7. Mileage & Favorites
        const lTrips = toArray(local.mileage).filter(t => typeof t === 'object').map(deepClone);
        const iTrips = toArray(inc.mileage).filter(t => typeof t === 'object').map(deepClone);
        const mergedTrips = lTrips.map(t => ({ ...t }));
        const lTripSigs = new Set(mergedTrips.map(getMileageSig));
        const iTripSigs = new Set(iTrips.map(getMileageSig));

        lTrips.forEach(t => {
            if (!iTripSigs.has(getMileageSig(t))) summary.mileageKeptFromLocal += 1;
        });
        iTrips.forEach(t => {
            const sig = getMileageSig(t);
            if (!lTripSigs.has(sig)) {
                mergedTrips.push(deepClone(t));
                lTripSigs.add(sig);
                summary.mileageAddedFromIncoming += 1;
            }
        });
        mergedTrips.sort((a, b) => {
            const dateDiff = new Date(b.date || 0) - new Date(a.date || 0);
            if (dateDiff !== 0) return dateDiff;
            return (Number(b.odoStart) || 0) - (Number(a.odoStart) || 0);
        });
        merged.mileage = mergedTrips;

        ['favStarts', 'favDests', 'favPurps'].forEach(field => {
            const seen = new Set();
            const combined = [];
            [...toArray(local[field]), ...toArray(inc[field])].forEach(val => {
                const s = String(val || '').trim();
                const key = normText(s);
                if (key && !seen.has(key)) {
                    seen.add(key);
                    combined.push(s);
                }
            });
            if (combined.length > 0 || local[field] || inc[field]) merged[field] = combined;
        });

        if (local.mileageDefaults || inc.mileageDefaults) {
            const ld = local.mileageDefaults || {};
            const id = inc.mileageDefaults || {};
            merged.mileageDefaults = {
                start: ld.start || id.start || '',
                dest: ld.dest || id.dest || '',
                purpose: ld.purpose || id.purpose || ''
            };
        }

        // 7b. Workouts, Templates, Saved Exercises & Climbing Maxes
        const lWorkouts = (local.workouts && typeof local.workouts === 'object') ? local.workouts : {};
        const iWorkouts = (inc.workouts && typeof inc.workouts === 'object') ? inc.workouts : {};
        const allWorkoutDates = Array.from(new Set([...Object.keys(lWorkouts), ...Object.keys(iWorkouts)])).sort().reverse();
        if (allWorkoutDates.length > 0 || local.workouts || inc.workouts) {
            const mergedWorkouts = {};
            allWorkoutDates.forEach(dateKey => {
                const lw = lWorkouts[dateKey];
                const iw = iWorkouts[dateKey];
                const lHas = lw && typeof lw === 'object' && (toArray(lw.exercises).length > 0 || (lw.name && lw.name.trim()) || (lw.notes && lw.notes.trim()));
                const iHas = iw && typeof iw === 'object' && (toArray(iw.exercises).length > 0 || (iw.name && iw.name.trim()) || (iw.notes && iw.notes.trim()));

                if (!lHas && iHas) {
                    mergedWorkouts[dateKey] = deepClone(iw);
                    summary.workoutsAddedFromIncoming += 1;
                } else if (lHas && !iHas) {
                    mergedWorkouts[dateKey] = deepClone(lw);
                    summary.workoutsKeptFromLocal += 1;
                } else if (lHas && iHas) {
                    const outDay = deepClone(lw);
                    if (!outDay.name && iw.name) outDay.name = iw.name;
                    outDay.notes = mergePlainNote(outDay.notes, iw.notes);
                    const outEx = toArray(outDay.exercises).filter(e => typeof e === 'object').map(deepClone);
                    const exIds = new Set(outEx.map(e => String(e.id)));
                    const exById = new Map();
                    const exByName = new Map();
                    outEx.forEach((e, idx) => {
                        if (e.id !== undefined && e.id !== null) exById.set(String(e.id), idx);
                        const nm = normText(e.name);
                        if (nm && !exByName.has(nm)) exByName.set(nm, idx);
                    });

                    let dayChanged = false;
                    toArray(iw.exercises).filter(e => typeof e === 'object').forEach(ie => {
                        let mIdx = -1;
                        if (ie.id !== undefined && ie.id !== null && exById.has(String(ie.id))) {
                            mIdx = exById.get(String(ie.id));
                        } else if (normText(ie.name) && exByName.has(normText(ie.name))) {
                            mIdx = exByName.get(normText(ie.name));
                        }
                        if (mIdx !== -1) {
                            const target = outEx[mIdx];
                            const tSets = toArray(target.sets).map(deepClone);
                            const iSets = toArray(ie.sets).map(deepClone);
                            const setIds = new Set(tSets.map(s => String(s.id)));
                            const tSigs = new Set(tSets.map(s => `${Number(s.weight) || 0}|${Number(s.reps) || 0}`));
                            iSets.forEach((is, sIdx) => {
                                const bySetIdIdx = (is.id !== undefined && is.id !== null)
                                    ? tSets.findIndex(ts => String(ts.id) === String(is.id))
                                    : -1;
                                if (bySetIdIdx !== -1) {
                                    if (!tSets[bySetIdIdx].done && is.done) {
                                        tSets[bySetIdIdx].done = true;
                                        dayChanged = true;
                                    }
                                } else if (sIdx < tSets.length && Number(tSets[sIdx].weight) === Number(is.weight) && Number(tSets[sIdx].reps) === Number(is.reps)) {
                                    if (!tSets[sIdx].done && is.done) {
                                        tSets[sIdx].done = true;
                                        dayChanged = true;
                                    }
                                } else {
                                    const sig = `${Number(is.weight) || 0}|${Number(is.reps) || 0}`;
                                    if (!tSigs.has(sig) || iSets.length > tSets.length) {
                                        const clonedSet = deepClone(is);
                                        clonedSet.id = nextUniqueId(setIds, clonedSet.id);
                                        tSets.push(clonedSet);
                                        tSigs.add(sig);
                                        dayChanged = true;
                                    }
                                }
                            });
                            target.sets = tSets;
                        } else {
                            const clonedEx = deepClone(ie);
                            clonedEx.id = nextUniqueId(exIds, clonedEx.id);
                            clonedEx.sets = toArray(clonedEx.sets);
                            outEx.push(clonedEx);
                            dayChanged = true;
                        }
                    });
                    if (dayChanged) summary.workoutsAddedFromIncoming += 1;
                    outDay.exercises = outEx;
                    mergedWorkouts[dateKey] = outDay;
                }
            });
            merged.workouts = mergedWorkouts;
        }

        const lTemplates = toArray(local.workoutTemplates).filter(t => typeof t === 'object').map(deepClone);
        const iTemplates = toArray(inc.workoutTemplates).filter(t => typeof t === 'object').map(deepClone);
        if (lTemplates.length > 0 || iTemplates.length > 0 || local.workoutTemplates || inc.workoutTemplates) {
            const outTpl = lTemplates.map(t => ({ ...t }));
            const tplIds = new Set(outTpl.map(t => String(t.id)));
            const tplNames = new Set(outTpl.map(t => normText(t.name)).filter(Boolean));
            iTemplates.forEach(it => {
                const nm = normText(it.name);
                if (!tplIds.has(String(it.id)) && (!nm || !tplNames.has(nm))) {
                    const cloned = deepClone(it);
                    cloned.id = nextUniqueId(tplIds, cloned.id);
                    outTpl.push(cloned);
                    if (nm) tplNames.add(nm);
                    summary.templatesAddedFromIncoming += 1;
                }
            });
            merged.workoutTemplates = outTpl;
        }

        const lSavedEx = toArray(local.savedExercises).filter(e => typeof e === 'object').map(deepClone);
        const iSavedEx = toArray(inc.savedExercises).filter(e => typeof e === 'object').map(deepClone);
        if (lSavedEx.length > 0 || iSavedEx.length > 0 || local.savedExercises || inc.savedExercises) {
            const outLib = lSavedEx.map(e => ({ ...e }));
            const libIds = new Set(outLib.map(e => String(e.id)));
            const libNames = new Set(outLib.map(e => normText(e.name)).filter(Boolean));
            iSavedEx.forEach(ie => {
                const nm = normText(ie.name);
                if (!libIds.has(String(ie.id)) && (!nm || !libNames.has(nm))) {
                    const cloned = deepClone(ie);
                    cloned.id = nextUniqueId(libIds, cloned.id);
                    outLib.push(cloned);
                    if (nm) libNames.add(nm);
                }
            });
            merged.savedExercises = outLib;
        }

        const lClimb = toArray(local.climbingMaxes).filter(c => typeof c === 'object').map(deepClone);
        const iClimb = toArray(inc.climbingMaxes).filter(c => typeof c === 'object').map(deepClone);
        if (lClimb.length > 0 || iClimb.length > 0 || local.climbingMaxes || inc.climbingMaxes) {
            const climbSig = c => `${c.date || ''}|${normText(c.type)}|${normText(c.hand || 'both')}|${Number(c.weight) || 0}|${normText(c.holdSec)}|${normText(c.note)}`;
            const outClimb = lClimb.map(c => ({ ...c }));
            const cIds = new Set(outClimb.map(c => String(c.id)));
            const lCSigs = new Set(outClimb.map(climbSig));
            const iCSigs = new Set(iClimb.map(climbSig));
            const iCIds = new Set(iClimb.map(c => String(c.id)));

            lClimb.forEach(c => {
                if (!iCIds.has(String(c.id)) && !iCSigs.has(climbSig(c))) {
                    summary.climbingKeptFromLocal += 1;
                }
            });
            iClimb.forEach(ic => {
                const sig = climbSig(ic);
                if (!cIds.has(String(ic.id)) && !lCSigs.has(sig)) {
                    const cloned = deepClone(ic);
                    cloned.id = nextUniqueId(cIds, cloned.id);
                    outClimb.push(cloned);
                    lCSigs.add(sig);
                    summary.climbingAddedFromIncoming += 1;
                }
            });
            outClimb.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
            merged.climbingMaxes = outClimb;
        }

        const lBreath = toArray(local.breathingSessions).filter(b => typeof b === 'object').map(deepClone);
        const iBreath = toArray(inc.breathingSessions).filter(b => typeof b === 'object').map(deepClone);
        if (lBreath.length > 0 || iBreath.length > 0 || local.breathingSessions || inc.breathingSessions) {
            const bSig = b => `${b.date || ''}|${b.timestamp || 0}|${Number(b.bestHoldSec) || 0}|${(b.holds || []).join(',')}`;
            const outBreath = lBreath.map(b => ({ ...b }));
            const bIds = new Set(outBreath.map(b => String(b.id)));
            const bSigs = new Set(outBreath.map(bSig));
            iBreath.forEach(ib => {
                const sig = bSig(ib);
                if (!bIds.has(String(ib.id)) && !bSigs.has(sig)) {
                    const cloned = deepClone(ib);
                    cloned.id = nextUniqueId(bIds, cloned.id);
                    outBreath.push(cloned);
                    bSigs.add(sig);
                    summary.breathingAddedFromIncoming += 1;
                }
            });
            outBreath.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            merged.breathingSessions = outBreath;
        }

        const lPresets = toArray(local.intervalPresets).filter(p => typeof p === 'object').map(deepClone);
        const iPresets = toArray(inc.intervalPresets).filter(p => typeof p === 'object').map(deepClone);
        if (lPresets.length > 0 || iPresets.length > 0 || local.intervalPresets || inc.intervalPresets) {
            const outPresets = lPresets.map(p => ({ ...p }));
            const pIds = new Set(outPresets.map(p => String(p.id)));
            const pNames = new Set(outPresets.map(p => normText(p.name)).filter(Boolean));
            iPresets.forEach(ip => {
                const nm = normText(ip.name);
                if (!pIds.has(String(ip.id)) && (!nm || !pNames.has(nm))) {
                    const cloned = deepClone(ip);
                    cloned.id = nextUniqueId(pIds, cloned.id);
                    outPresets.push(cloned);
                    if (nm) pNames.add(nm);
                    summary.intervalPresetsAddedFromIncoming += 1;
                }
            });
            merged.intervalPresets = outPresets;
        }

        // 7b. Notebook Personal Notes (personalNotes)
        const lNotes = toArray(local.personalNotes).filter(n => n && typeof n === 'object').map(deepClone);
        const iNotes = toArray(inc.personalNotes).filter(n => n && typeof n === 'object').map(deepClone);
        if (lNotes.length > 0 || iNotes.length > 0 || Array.isArray(local.personalNotes) || Array.isArray(inc.personalNotes)) {
            const outNotes = lNotes.map(n => ({ ...n }));
            const nIds = new Set();
            const nById = new Map();
            const matchedNoteIdx = new Set();

            outNotes.forEach((n, idx) => {
                if (n.id !== undefined && n.id !== null) {
                    nIds.add(String(n.id));
                    nById.set(String(n.id), idx);
                }
            });

            iNotes.forEach(inNote => {
                const keyId = (inNote.id !== undefined && inNote.id !== null) ? String(inNote.id) : '';
                if (keyId && nById.has(keyId)) {
                    const mIdx = nById.get(keyId);
                    matchedNoteIdx.add(mIdx);
                    const target = outNotes[mIdx];
                    const locTime = Number(target.updatedAt) || 0;
                    const incTime = Number(inNote.updatedAt) || 0;

                    if (stripHtml(target.content) === stripHtml(inNote.content)) {
                        if (incTime > locTime && inNote.content !== undefined) {
                            target.content = String(inNote.content || '');
                        }
                    } else {
                        const res = mergeHtmlNote(target.content, inNote.content);
                        target.content = res.value;
                        if (res.merged) summary.notesMerged += 1;
                    }

                    if (incTime > locTime) {
                        if (inNote.title !== undefined) target.title = String(inNote.title || '');
                        if (inNote.category !== undefined) target.category = String(inNote.category || 'General');
                        if (inNote.pinned !== undefined) target.pinned = Boolean(inNote.pinned);
                    } else {
                        if (!target.title && inNote.title) target.title = String(inNote.title);
                        if (!target.category && inNote.category) target.category = String(inNote.category);
                    }
                    target.updatedAt = Math.max(locTime, incTime);
                    target.createdAt = Math.min(Number(target.createdAt) || Date.now(), Number(inNote.createdAt) || Date.now());
                } else {
                    const cloned = deepClone(inNote);
                    cloned.id = nextUniqueId(nIds, cloned.id);
                    cloned.title = String(cloned.title || '');
                    cloned.content = String(cloned.content || '');
                    cloned.category = String(cloned.category || 'General');
                    cloned.pinned = Boolean(cloned.pinned);
                    cloned.createdAt = Number(cloned.createdAt) || Date.now();
                    cloned.updatedAt = Number(cloned.updatedAt) || cloned.createdAt;
                    outNotes.push(cloned);
                    summary.personalNotesAddedFromIncoming += 1;
                }
            });

            lNotes.forEach((_, idx) => {
                if (!matchedNoteIdx.has(idx)) summary.personalNotesKeptFromLocal += 1;
            });

            outNotes.sort((a, b) => {
                const pDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
                if (pDiff !== 0) return pDiff;
                return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
            });
            merged.personalNotes = outNotes;
        }

        const mergeNotesStringPrefList = (keyName) => {
            if (!Array.isArray(local[keyName]) && !Array.isArray(inc[keyName])) return;
            const incNewerPref = (Number(inc.lastUpdated) || 0) > (Number(local.lastUpdated) || 0);
            let chosen = [];
            if (Array.isArray(local[keyName]) && Array.isArray(inc[keyName])) {
                chosen = incNewerPref ? inc[keyName] : local[keyName];
            } else {
                chosen = Array.isArray(inc[keyName]) ? inc[keyName] : local[keyName];
            }
            const seen = new Set();
            const out = [];
            toArray(chosen).forEach(rawItem => {
                const val = String(rawItem || '').trim();
                const key = normText(val);
                if (key && !seen.has(key)) {
                    seen.add(key);
                    out.push(val);
                }
            });
            merged[keyName] = out;
        };
        mergeNotesStringPrefList('notesCalcCategories');
        mergeNotesStringPrefList('notesCalcCustomKeys');

        // 7c. Cookbook Recipes & Categories (cookbookRecipes, cookbookCategories)
        const lRecipes = toArray(local.cookbookRecipes).filter(r => r && typeof r === 'object').map(deepClone);
        const iRecipes = toArray(inc.cookbookRecipes).filter(r => r && typeof r === 'object').map(deepClone);
        if (lRecipes.length > 0 || iRecipes.length > 0 || Array.isArray(local.cookbookRecipes) || Array.isArray(inc.cookbookRecipes)) {
            const outRecipes = lRecipes.map(r => ({ ...r }));
            const rIds = new Set();
            const rById = new Map();
            const rByTitle = new Map();
            const matchedRecIdx = new Set();

            outRecipes.forEach((r, idx) => {
                if (r.id !== undefined && r.id !== null) {
                    rIds.add(String(r.id));
                    rById.set(String(r.id), idx);
                }
                const tk = normText(r.title);
                if (tk && !rByTitle.has(tk)) rByTitle.set(tk, idx);
            });

            iRecipes.forEach(inRec => {
                const keyId = (inRec.id !== undefined && inRec.id !== null) ? String(inRec.id) : '';
                const tk = normText(inRec.title);
                let mIdx = -1;
                if (keyId && rById.has(keyId)) mIdx = rById.get(keyId);
                else if (tk && rByTitle.has(tk)) mIdx = rByTitle.get(tk);

                if (mIdx !== -1) {
                    matchedRecIdx.add(mIdx);
                    const target = outRecipes[mIdx];
                    const locTime = Number(target.updatedAt) || 0;
                    const incTime = Number(inRec.updatedAt) || 0;
                    if (incTime > locTime) {
                        const keepId = target.id;
                        const keepCreated = Math.min(Number(target.createdAt) || Date.now(), Number(inRec.createdAt) || Date.now());
                        const mergedRec = deepClone(inRec);
                        mergedRec.id = keepId;
                        mergedRec.createdAt = keepCreated;
                        mergedRec.updatedAt = incTime;
                        if (!mergedRec.img && target.img) mergedRec.img = target.img;
                        if (!mergedRec.notes && target.notes) mergedRec.notes = String(target.notes);
                        outRecipes[mIdx] = mergedRec;
                    } else {
                        if (!target.img && inRec.img) target.img = inRec.img;
                        if (!target.notes && inRec.notes) target.notes = String(inRec.notes);
                        target.updatedAt = Math.max(locTime, incTime);
                        target.createdAt = Math.min(Number(target.createdAt) || Date.now(), Number(inRec.createdAt) || Date.now());
                    }
                } else {
                    const cloned = deepClone(inRec);
                    cloned.id = nextUniqueId(rIds, cloned.id);
                    cloned.title = String(cloned.title || 'Untitled Recipe');
                    cloned.category = String(cloned.category || 'Mains');
                    cloned.favorite = Boolean(cloned.favorite);
                    cloned.servings = Number(cloned.servings) > 0 ? Number(cloned.servings) : 2;
                    cloned.ingredients = Array.isArray(cloned.ingredients) ? cloned.ingredients : [];
                    cloned.steps = Array.isArray(cloned.steps) ? cloned.steps : [];
                    cloned.createdAt = Number(cloned.createdAt) || Date.now();
                    cloned.updatedAt = Number(cloned.updatedAt) || cloned.createdAt;
                    outRecipes.push(cloned);
                    summary.cookbookAddedFromIncoming += 1;
                }
            });

            lRecipes.forEach((_, idx) => {
                if (!matchedRecIdx.has(idx)) summary.cookbookKeptFromLocal += 1;
            });

            outRecipes.sort((a, b) => {
                const fDiff = (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0);
                if (fDiff !== 0) return fDiff;
                return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
            });
            merged.cookbookRecipes = outRecipes;
        }

        if (Array.isArray(local.cookbookRemovedCategories) || Array.isArray(inc.cookbookRemovedCategories)) {
            const incNewerCb = (Number(inc.lastUpdated) || 0) > (Number(local.lastUpdated) || 0);
            let chosenRemoved = [];
            if (Array.isArray(local.cookbookRemovedCategories) && Array.isArray(inc.cookbookRemovedCategories)) {
                chosenRemoved = incNewerCb ? inc.cookbookRemovedCategories : local.cookbookRemovedCategories;
            } else {
                chosenRemoved = Array.isArray(inc.cookbookRemovedCategories) ? inc.cookbookRemovedCategories : local.cookbookRemovedCategories;
            }
            const rSeen = new Set();
            const mergedCbRemoved = [];
            toArray(chosenRemoved).forEach(rawCat => {
                const name = String(rawCat || '').trim();
                const key = normText(name);
                if (key && !rSeen.has(key)) {
                    rSeen.add(key);
                    mergedCbRemoved.push(name);
                }
            });
            merged.cookbookRemovedCategories = mergedCbRemoved;
        }

        const removedCbSet = new Set((merged.cookbookRemovedCategories || []).map(c => normText(c)));
        if (Array.isArray(local.cookbookCategories) || Array.isArray(inc.cookbookCategories)) {
            const cSeen = new Set();
            const mergedCbCats = [];
            [...toArray(local.cookbookCategories), ...toArray(inc.cookbookCategories)].forEach(rawCat => {
                const name = String(rawCat || '').trim();
                const key = normText(name);
                if (key && !cSeen.has(key) && !removedCbSet.has(key)) {
                    cSeen.add(key);
                    mergedCbCats.push(name);
                }
            });
            merged.cookbookCategories = mergedCbCats;
        }

        const mergeCookbookStringPrefList = (keyName) => {
            if (!Array.isArray(local[keyName]) && !Array.isArray(inc[keyName])) return;
            const incNewerPref = (Number(inc.lastUpdated) || 0) > (Number(local.lastUpdated) || 0);
            let chosen = [];
            if (Array.isArray(local[keyName]) && Array.isArray(inc[keyName])) {
                chosen = incNewerPref ? inc[keyName] : local[keyName];
            } else {
                chosen = Array.isArray(inc[keyName]) ? inc[keyName] : local[keyName];
            }
            const seen = new Set();
            const out = [];
            toArray(chosen).forEach(rawCat => {
                const name = String(rawCat || '').trim();
                const key = normText(name);
                if (key && !seen.has(key) && !removedCbSet.has(key)) {
                    seen.add(key);
                    out.push(name);
                }
            });
            merged[keyName] = out;
        };
        mergeCookbookStringPrefList('cookbookCategoryOrder');
        mergeCookbookStringPrefList('cookbookHiddenCategories');

        // 8. Daily Routine, UI & Any Other Extra Keys
        const lRoutine = toArray(local.dailyRoutine);
        const iRoutine = toArray(inc.dailyRoutine);
        if (lRoutine.length > 0 || iRoutine.length > 0) {
            const rIndexByKey = new Map();
            const rOut = [];
            [...lRoutine, ...iRoutine].forEach(item => {
                const key = typeof item === 'object' ? normText(item.text || JSON.stringify(item)) : normText(item);
                if (!key) return;
                if (!rIndexByKey.has(key)) {
                    rIndexByKey.set(key, rOut.length);
                    rOut.push(deepClone(item));
                } else if (typeof item === 'object' && item !== null) {
                    const idx = rIndexByKey.get(key);
                    const existing = rOut[idx];
                    if (typeof existing === 'string') {
                        rOut[idx] = deepClone(item);
                    } else if (existing && typeof existing === 'object') {
                        if (!existing.linkedHabitId && item.linkedHabitId) existing.linkedHabitId = item.linkedHabitId;
                        if (!existing.linkedVariationId && item.linkedVariationId) existing.linkedVariationId = item.linkedVariationId;
                        if (existing.autoLoad === undefined && item.autoLoad !== undefined) existing.autoLoad = Boolean(item.autoLoad);
                        if ((!Array.isArray(existing.customDays) || existing.customDays.length === 0) && Array.isArray(item.customDays) && item.customDays.length > 0) {
                            existing.customDays = deepClone(item.customDays);
                            if (item.days === 'custom') existing.days = 'custom';
                        }
                    }
                }
            });
            merged.dailyRoutine = rOut;
        }

        const lUi = (local.ui && typeof local.ui === 'object' && !Array.isArray(local.ui)) ? local.ui : null;
        const iUi = (inc.ui && typeof inc.ui === 'object' && !Array.isArray(inc.ui)) ? inc.ui : null;
        const baseUi = deepClone(lUi || iUi || { goals: true, calendar: true });
        if (lUi && iUi) {
            const lUpdated = Number(local.lastUpdated) || 0;
            const iUpdated = Number(inc.lastUpdated) || 0;
            const incNewerUi = iUpdated > lUpdated;
            const equalUiTime = iUpdated === lUpdated;

            const lHasHidden = Array.isArray(lUi.hiddenNavTabs);
            const iHasHidden = Array.isArray(iUi.hiddenNavTabs);
            if (lHasHidden && iHasHidden) {
                baseUi.hiddenNavTabs = deepClone(incNewerUi ? iUi.hiddenNavTabs : lUi.hiddenNavTabs);
            } else if (iHasHidden) {
                baseUi.hiddenNavTabs = deepClone(iUi.hiddenNavTabs);
            } else if (lHasHidden) {
                baseUi.hiddenNavTabs = deepClone(lUi.hiddenNavTabs);
            }

            const playerChannels = ['stretch', 'meditate', 'chill'];
            const lPl = (lUi.playerPlaylists && typeof lUi.playerPlaylists === 'object') ? lUi.playerPlaylists : null;
            const iPl = (iUi.playerPlaylists && typeof iUi.playerPlaylists === 'object') ? iUi.playerPlaylists : null;
            const lPlTs = (lUi.playerPlaylistsTs && typeof lUi.playerPlaylistsTs === 'object') ? lUi.playerPlaylistsTs : {};
            const iPlTs = (iUi.playerPlaylistsTs && typeof iUi.playerPlaylistsTs === 'object') ? iUi.playerPlaylistsTs : {};
            if (lPl || iPl) {
                const mergedPl = {};
                const mergedPlTs = {};
                playerChannels.forEach(ch => {
                    const hasL = Boolean(lPl && typeof lPl[ch] === 'string');
                    const hasI = Boolean(iPl && typeof iPl[ch] === 'string');
                    const lTs = Number(lPlTs[ch]) || 0;
                    const iTs = Number(iPlTs[ch]) || 0;
                    if (hasL && hasI) {
                        const lv = lPl[ch].trim();
                        const iv = iPl[ch].trim();
                        if (lTs > 0 || iTs > 0) {
                            if (iTs > lTs) {
                                mergedPl[ch] = iv;
                                mergedPlTs[ch] = iTs;
                            } else if (lTs > iTs) {
                                mergedPl[ch] = lv;
                                mergedPlTs[ch] = lTs;
                            } else {
                                if (!lv && iv) mergedPl[ch] = iv;
                                else if (lv && !iv) mergedPl[ch] = lv;
                                else mergedPl[ch] = incNewerUi ? iv : lv;
                                mergedPlTs[ch] = lTs;
                            }
                        } else {
                            if (equalUiTime && !lv && iv) mergedPl[ch] = iv;
                            else if (equalUiTime && lv && !iv) mergedPl[ch] = lv;
                            else mergedPl[ch] = incNewerUi ? iv : lv;
                        }
                    } else if (hasI) {
                        mergedPl[ch] = iPl[ch].trim();
                        if (iTs > 0) mergedPlTs[ch] = iTs;
                    } else if (hasL) {
                        mergedPl[ch] = lPl[ch].trim();
                        if (lTs > 0) mergedPlTs[ch] = lTs;
                    }
                });
                baseUi.playerPlaylists = mergedPl;
                if (Object.keys(mergedPlTs).length > 0) baseUi.playerPlaylistsTs = mergedPlTs;
            }

            const lLbl = (lUi.playerLabels && typeof lUi.playerLabels === 'object') ? lUi.playerLabels : null;
            const iLbl = (iUi.playerLabels && typeof iUi.playerLabels === 'object') ? iUi.playerLabels : null;
            if (lLbl || iLbl) {
                const mergedLbl = {};
                playerChannels.forEach(ch => {
                    const lv = (lLbl && typeof lLbl[ch] === 'string') ? lLbl[ch].trim() : '';
                    const iv = (iLbl && typeof iLbl[ch] === 'string') ? iLbl[ch].trim() : '';
                    if (lv && iv) mergedLbl[ch] = incNewerUi ? iv : lv;
                    else if (iv) mergedLbl[ch] = iv;
                    else if (lv) mergedLbl[ch] = lv;
                });
                baseUi.playerLabels = mergedLbl;
            }

            const validPos = new Set(['above', 'below', 'hidden']);
            const lPos = typeof lUi.playerTitlePos === 'string' && validPos.has(lUi.playerTitlePos) ? lUi.playerTitlePos : '';
            const iPos = typeof iUi.playerTitlePos === 'string' && validPos.has(iUi.playerTitlePos) ? iUi.playerTitlePos : '';
            if (lPos && iPos) {
                baseUi.playerTitlePos = incNewerUi ? iPos : lPos;
            } else if (iPos) {
                baseUi.playerTitlePos = iPos;
            } else if (lPos) {
                baseUi.playerTitlePos = lPos;
            }

            const validChannels = new Set(playerChannels);
            const lBtnCh = typeof lUi.playerMusicBtnChannel === 'string' && validChannels.has(lUi.playerMusicBtnChannel) ? lUi.playerMusicBtnChannel : '';
            const iBtnCh = typeof iUi.playerMusicBtnChannel === 'string' && validChannels.has(iUi.playerMusicBtnChannel) ? iUi.playerMusicBtnChannel : '';
            if (lBtnCh && iBtnCh) {
                baseUi.playerMusicBtnChannel = incNewerUi ? iBtnCh : lBtnCh;
            } else if (iBtnCh) {
                baseUi.playerMusicBtnChannel = iBtnCh;
            } else if (lBtnCh) {
                baseUi.playerMusicBtnChannel = lBtnCh;
            }

            const lHasStartShuf = typeof lUi.playerStartShuffled === 'boolean';
            const iHasStartShuf = typeof iUi.playerStartShuffled === 'boolean';
            if (lHasStartShuf && iHasStartShuf) {
                baseUi.playerStartShuffled = incNewerUi ? iUi.playerStartShuffled : lUi.playerStartShuffled;
            } else if (iHasStartShuf) {
                baseUi.playerStartShuffled = iUi.playerStartShuffled;
            } else if (lHasStartShuf) {
                baseUi.playerStartShuffled = lUi.playerStartShuffled;
            }
        }
        merged.ui = baseUi;

        Object.keys(inc).forEach(k => {
            if (merged[k] === undefined && !SYNC_META_KEYS.includes(k)) {
                merged[k] = deepClone(inc[k]);
            }
        });

        if (local.intervalPresets || inc.intervalPresets || local.intervalTimersSeededV1 || inc.intervalTimersSeededV1) {
            // already handled intervalPresets above; preserve one-time seed flag across devices
        }
        if (local.intervalTimersSeededV1 || inc.intervalTimersSeededV1) {
            merged.intervalTimersSeededV1 = true;
        }

        merged.lastUpdated = Date.now();

        summary.totalIncomingChanges =
            summary.tasksAddedFromIncoming +
            summary.tasksCompletedSynced +
            summary.backlogAddedFromIncoming +
            summary.goalsAddedFromIncoming +
            summary.milestonesAddedFromIncoming +
            summary.habitsAddedFromIncoming +
            summary.habitLogsAddedFromIncoming +
            summary.flashcardsAddedFromIncoming +
            summary.studyDaysAdded +
            summary.mileageAddedFromIncoming +
            summary.workoutsAddedFromIncoming +
            summary.templatesAddedFromIncoming +
            summary.climbingAddedFromIncoming +
            summary.breathingAddedFromIncoming +
            summary.intervalPresetsAddedFromIncoming +
            summary.personalNotesAddedFromIncoming +
            summary.cookbookAddedFromIncoming +
            summary.notesMerged;

        summary.totalLocalPreserved =
            summary.tasksKeptFromLocal +
            summary.backlogKeptFromLocal +
            summary.goalsKeptFromLocal +
            summary.habitLogsKeptFromLocal +
            summary.flashcardsKeptFromLocal +
            summary.mileageKeptFromLocal +
            summary.workoutsKeptFromLocal +
            summary.climbingKeptFromLocal +
            summary.personalNotesKeptFromLocal +
            summary.cookbookKeptFromLocal;

        summary.hasAnyDifference = summary.totalIncomingChanges > 0 || summary.totalLocalPreserved > 0;

        return { merged, summary };
    }

    // --- Shared Preview Modal UI (Browser Only) ---
    let activeMergeContext = null;

    function formatShortTime(ts) {
        if (!ts) return 'Unknown';
        try {
            return new Date(ts).toLocaleString(undefined, {
                month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
            });
        } catch (e) {
            return 'Unknown';
        }
    }

    function ensureModalInjected() {
        if (typeof document === 'undefined') return null;
        if (!document.getElementById('frogMergeModalStyles')) {
            const style = document.createElement('style');
            style.id = 'frogMergeModalStyles';
            style.textContent = `
                #frogMergeModal {
                    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                    background: rgba(0, 0, 0, 0.86); display: none; align-items: center;
                    justify-content: center; z-index: 5500; padding: 16px; box-sizing: border-box;
                }
                .fm-box {
                    background: #18181b; border: 1px solid #27272a; border-radius: 18px;
                    padding: 26px 22px; width: 100%; max-width: 520px; max-height: 88vh;
                    overflow-y: auto; position: relative; color: #fafafa;
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.7);
                    display: flex; flex-direction: column; gap: 14px; text-align: left;
                }
                .fm-close {
                    position: absolute; top: 14px; right: 14px; background: transparent; border: none;
                    color: #a1a1aa; font-size: 1.25rem; font-weight: 700; cursor: pointer;
                    width: 44px; height: 44px; display: flex; align-items: center; justify-content: center;
                    border-radius: 10px; padding: 0;
                }
                .fm-close:hover { color: #ef4444; background: rgba(255,255,255,0.06); }
                .fm-title { font-size: 1.25rem; font-weight: 800; color: #c084fc; margin: 0; padding-right: 40px; }
                .fm-sub { font-size: 0.82rem; color: #a1a1aa; line-height: 1.45; margin: 0; }
                .fm-meta-row { display: flex; flex-wrap: wrap; gap: 8px; }
                .fm-pill {
                    font-size: 0.72rem; font-family: monospace; color: #d4d4d8; background: #111;
                    border: 1px solid #27272a; border-radius: 999px; padding: 4px 10px;
                }
                .fm-summary-card {
                    background: #111; border: 1px solid #27272a; border-radius: 12px;
                    padding: 14px; display: flex; flex-direction: column; gap: 8px; font-size: 0.85rem;
                }
                .fm-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
                .fm-row-lbl { color: #a1a1aa; font-weight: 600; }
                .fm-row-val { color: #fafafa; font-weight: 700; text-align: right; }
                .fm-green { color: #22c55e; }
                .fm-blue { color: #60a5fa; }
                .fm-yellow { color: #facc15; }
                .fm-samples {
                    background: #09090b; border: 1px solid #27272a; border-radius: 10px;
                    padding: 10px 12px; display: flex; flex-direction: column; gap: 6px;
                    max-height: 170px; overflow-y: auto;
                }
                .fm-samples-hdr {
                    font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.9px;
                    color: #a1a1aa; font-weight: 800;
                }
                .fm-sample-item { font-size: 0.78rem; color: #e4e4e7; display: flex; gap: 6px; align-items: baseline; }
                .fm-sample-date { font-family: monospace; font-size: 0.7rem; color: #71717a; flex-shrink: 0; }
                .fm-safety {
                    font-size: 0.76rem; color: #a1a1aa; background: rgba(250, 204, 21, 0.08);
                    border: 1px solid rgba(250, 204, 21, 0.28); border-radius: 10px; padding: 10px 12px;
                    line-height: 1.4;
                }
                .fm-actions { display: flex; flex-direction: column; gap: 10px; width: 100%; margin-top: 2px; }
                .fm-btn {
                    width: 100%; min-height: 46px; padding: 12px 16px; border-radius: 30px;
                    font-size: 0.76rem; font-weight: 800; text-transform: uppercase; letter-spacing: 1.4px;
                    cursor: pointer; transition: 0.2s; background: transparent;
                    border: 1px solid #3f3f46; color: #e4e4e7;
                }
                .fm-btn:hover:not(:disabled) { transform: translateY(-1px); }
                .fm-btn:disabled { opacity: 0.55; cursor: wait; }
                .fm-btn-primary {
                    background: rgba(34, 197, 94, 0.14); border-color: #22c55e; color: #22c55e;
                }
                .fm-btn-primary:hover:not(:disabled) { background: #22c55e; color: #000; }
                .fm-btn-secondary {
                    background: rgba(59, 130, 246, 0.12); border-color: #3b82f6; color: #60a5fa;
                }
                .fm-btn-secondary:hover:not(:disabled) { background: #3b82f6; color: #fff; }
                .fm-btn-warn {
                    background: rgba(250, 204, 21, 0.1); border-color: #facc15; color: #facc15;
                }
                .fm-btn-warn:hover:not(:disabled) { background: #facc15; color: #000; }
                .fm-btn-cancel:hover:not(:disabled) { background: #27272a; color: #fff; border-color: #71717a; }
            `;
            document.head.appendChild(style);
        }

        let modal = document.getElementById('frogMergeModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'frogMergeModal';
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.innerHTML = `<div class="fm-box" id="frogMergeModalBox"></div>`;
            modal.addEventListener('click', (e) => {
                if (e.target === modal) closeMergePreview();
            });
            document.body.appendChild(modal);

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal.style.display === 'flex') {
                    closeMergePreview();
                }
            });
        }
        return modal;
    }

    function closeMergePreview() {
        const modal = typeof document !== 'undefined' ? document.getElementById('frogMergeModal') : null;
        if (modal) modal.style.display = 'none';
        activeMergeContext = null;
    }

    function renderSamplesBlock(title, items, badgeClass) {
        if (!items || items.length === 0) return '';
        const shown = items.slice(0, 6);
        const extra = items.length - shown.length;
        return `
            <div class="fm-samples">
                <div class="fm-samples-hdr ${badgeClass}">${escapeHtml(title)}</div>
                ${shown.map(item => `
                    <div class="fm-sample-item">
                        <span class="fm-sample-date">${escapeHtml(item.date)}</span>
                        <span>${item.isFrog ? '🐸 ' : ''}${escapeHtml(item.text)}</span>
                    </div>
                `).join('')}
                ${extra > 0 ? `<div style="font-size:0.72rem; color:#71717a;">+${extra} more task${extra === 1 ? '' : 's'}</div>` : ''}
            </div>
        `;
    }

    function openMergePreview(opts) {
        const modal = ensureModalInjected();
        if (!modal) return;

        const {
            localState,
            incomingState,
            incomingLabel = 'Cloud Save',
            mode = 'cloud', // 'cloud' | 'json'
            localTimestamp = localState && localState.lastUpdated,
            incomingTimestamp = incomingState && (incomingState._timestamp || incomingState.lastUpdated),
            onApply
        } = opts;

        const { merged, summary } = mergeStates(localState, incomingState);
        const cleanIncoming = sanitizeState(incomingState);
        activeMergeContext = { merged, cleanIncoming, summary, onApply };

        const rows = [];
        if (summary.tasksAddedFromIncoming || summary.tasksKeptFromLocal || summary.tasksCompletedSynced) {
            const parts = [];
            if (summary.tasksAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.tasksAddedFromIncoming} from ${escapeHtml(incomingLabel)}</span>`);
            if (summary.tasksKeptFromLocal) parts.push(`<span class="fm-blue">${summary.tasksKeptFromLocal} kept from This Device</span>`);
            if (summary.tasksCompletedSynced) parts.push(`<span class="fm-yellow">${summary.tasksCompletedSynced} check-off${summary.tasksCompletedSynced === 1 ? '' : 's'} synced</span>`);
            rows.push({ label: 'Daily Tasks', html: parts.join(' · ') });
        }
        if (summary.backlogAddedFromIncoming || summary.backlogKeptFromLocal) {
            const parts = [];
            if (summary.backlogAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.backlogAddedFromIncoming} incoming</span>`);
            if (summary.backlogKeptFromLocal) parts.push(`<span class="fm-blue">${summary.backlogKeptFromLocal} local kept</span>`);
            rows.push({ label: 'Backlog', html: parts.join(' · ') });
        }
        if (summary.goalsAddedFromIncoming || summary.goalsKeptFromLocal || summary.milestonesAddedFromIncoming) {
            const parts = [];
            if (summary.goalsAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.goalsAddedFromIncoming} goal${summary.goalsAddedFromIncoming === 1 ? '' : 's'}</span>`);
            if (summary.milestonesAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.milestonesAddedFromIncoming} milestone${summary.milestonesAddedFromIncoming === 1 ? '' : 's'}</span>`);
            if (summary.goalsKeptFromLocal) parts.push(`<span class="fm-blue">${summary.goalsKeptFromLocal} local kept</span>`);
            rows.push({ label: 'Goals', html: parts.join(' · ') });
        }
        if (summary.habitsAddedFromIncoming || summary.habitLogsAddedFromIncoming || summary.habitLogsKeptFromLocal) {
            const parts = [];
            if (summary.habitsAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.habitsAddedFromIncoming} habit${summary.habitsAddedFromIncoming === 1 ? '' : 's'}</span>`);
            if (summary.habitLogsAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.habitLogsAddedFromIncoming} day log${summary.habitLogsAddedFromIncoming === 1 ? '' : 's'}</span>`);
            if (summary.habitLogsKeptFromLocal) parts.push(`<span class="fm-blue">${summary.habitLogsKeptFromLocal} local log${summary.habitLogsKeptFromLocal === 1 ? '' : 's'} kept</span>`);
            rows.push({ label: 'Habits', html: parts.join(' · ') });
        }
        if (summary.flashcardsAddedFromIncoming || summary.flashcardsKeptFromLocal || summary.studyDaysAdded) {
            const parts = [];
            if (summary.flashcardsAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.flashcardsAddedFromIncoming} card${summary.flashcardsAddedFromIncoming === 1 ? '' : 's'}</span>`);
            if (summary.studyDaysAdded) parts.push(`<span class="fm-green">+${summary.studyDaysAdded} study day${summary.studyDaysAdded === 1 ? '' : 's'}</span>`);
            if (summary.flashcardsKeptFromLocal) parts.push(`<span class="fm-blue">${summary.flashcardsKeptFromLocal} local kept</span>`);
            rows.push({ label: 'Flashcards', html: parts.join(' · ') });
        }
        if (summary.mileageAddedFromIncoming || summary.mileageKeptFromLocal) {
            const parts = [];
            if (summary.mileageAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.mileageAddedFromIncoming} trip${summary.mileageAddedFromIncoming === 1 ? '' : 's'}</span>`);
            if (summary.mileageKeptFromLocal) parts.push(`<span class="fm-blue">${summary.mileageKeptFromLocal} local kept</span>`);
            rows.push({ label: 'Mileage', html: parts.join(' · ') });
        }
        if (summary.workoutsAddedFromIncoming || summary.workoutsKeptFromLocal || summary.templatesAddedFromIncoming) {
            const parts = [];
            if (summary.workoutsAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.workoutsAddedFromIncoming} workout${summary.workoutsAddedFromIncoming === 1 ? '' : 's'}</span>`);
            if (summary.templatesAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.templatesAddedFromIncoming} template${summary.templatesAddedFromIncoming === 1 ? '' : 's'}</span>`);
            if (summary.workoutsKeptFromLocal) parts.push(`<span class="fm-blue">${summary.workoutsKeptFromLocal} local kept</span>`);
            rows.push({ label: 'Workouts', html: parts.join(' · ') });
        }
        if (summary.climbingAddedFromIncoming || summary.climbingKeptFromLocal) {
            const parts = [];
            if (summary.climbingAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.climbingAddedFromIncoming} max${summary.climbingAddedFromIncoming === 1 ? '' : 'es'}</span>`);
            if (summary.climbingKeptFromLocal) parts.push(`<span class="fm-blue">${summary.climbingKeptFromLocal} local kept</span>`);
            rows.push({ label: 'Climbing', html: parts.join(' · ') });
        }
        if (summary.breathingAddedFromIncoming) {
            rows.push({ label: 'Breathing', html: `<span class="fm-green">+${summary.breathingAddedFromIncoming} session${summary.breathingAddedFromIncoming === 1 ? '' : 's'}</span>` });
        }
        if (summary.intervalPresetsAddedFromIncoming) {
            rows.push({ label: 'Timers', html: `<span class="fm-green">+${summary.intervalPresetsAddedFromIncoming} preset${summary.intervalPresetsAddedFromIncoming === 1 ? '' : 's'}</span>` });
        }
        if (summary.personalNotesAddedFromIncoming || summary.personalNotesKeptFromLocal) {
            const parts = [];
            if (summary.personalNotesAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.personalNotesAddedFromIncoming} note${summary.personalNotesAddedFromIncoming === 1 ? '' : 's'}</span>`);
            if (summary.personalNotesKeptFromLocal) parts.push(`<span class="fm-blue">${summary.personalNotesKeptFromLocal} local kept</span>`);
            rows.push({ label: 'Personal Notes', html: parts.join(' · ') });
        }
        if (summary.cookbookAddedFromIncoming || summary.cookbookKeptFromLocal) {
            const parts = [];
            if (summary.cookbookAddedFromIncoming) parts.push(`<span class="fm-green">+${summary.cookbookAddedFromIncoming} recipe${summary.cookbookAddedFromIncoming === 1 ? '' : 's'}</span>`);
            if (summary.cookbookKeptFromLocal) parts.push(`<span class="fm-blue">${summary.cookbookKeptFromLocal} local kept</span>`);
            rows.push({ label: 'Cookbook', html: parts.join(' · ') });
        }
        if (summary.notesMerged) {
            rows.push({ label: 'Notes', html: `<span class="fm-yellow">${summary.notesMerged} note${summary.notesMerged === 1 ? '' : 's'} combined</span>` });
        }

        const summaryHtml = rows.length > 0
            ? rows.map(r => `<div class="fm-row"><span class="fm-row-lbl">${escapeHtml(r.label)}</span><span class="fm-row-val">${r.html}</span></div>`).join('')
            : `<div style="color:#22c55e; font-weight:700; text-align:center; padding:6px 0;">✓ Already in sync — no new differences found!</div>`;

        const titleText = mode === 'json'
            ? `🔀 Import Save: ${incomingLabel}`
            : `🔀 Merge Preview (Cloud ↔ This Device)`;

        const subText = mode === 'json'
            ? 'Choose Merge to combine this backup file with your current data without losing anything, or Replace to overwrite your local save.'
            : 'Nothing is overwritten. Tasks and logs from both devices are kept and duplicates are skipped.';

        const buttonsHtml = mode === 'json'
            ? `
                <button type="button" class="fm-btn fm-btn-primary" data-fm-action="merge-local">Merge into Current Save</button>
                <button type="button" class="fm-btn fm-btn-warn" data-fm-action="replace-local">Replace Current Save</button>
                <button type="button" class="fm-btn fm-btn-cancel" data-fm-action="cancel">Cancel</button>
            `
            : `
                <button type="button" class="fm-btn fm-btn-primary" data-fm-action="merge-upload">Merge &amp; Upload to Cloud</button>
                <button type="button" class="fm-btn fm-btn-secondary" data-fm-action="merge-local">Merge Locally Only</button>
                <button type="button" class="fm-btn fm-btn-cancel" data-fm-action="cancel">Cancel</button>
            `;

        const box = document.getElementById('frogMergeModalBox');
        box.innerHTML = `
            <button type="button" class="fm-close" aria-label="Close merge preview" data-fm-action="cancel">✕</button>
            <h3 class="fm-title">${escapeHtml(titleText)}</h3>
            <p class="fm-sub">${escapeHtml(subText)}</p>
            <div class="fm-meta-row">
                <span class="fm-pill">This Device: ${escapeHtml(formatShortTime(localTimestamp))}</span>
                <span class="fm-pill">${escapeHtml(incomingLabel)}: ${escapeHtml(formatShortTime(incomingTimestamp))}</span>
            </div>
            <div class="fm-summary-card">${summaryHtml}</div>
            ${renderSamplesBlock(`Bringing in from ${incomingLabel}`, summary.incomingTaskSamples, 'fm-green')}
            ${renderSamplesBlock('Keeping from This Device', summary.localOnlyTaskSamples, 'fm-blue')}
            <div class="fm-safety">🛡️ A local safety snapshot is automatically saved in <strong>Data</strong> before applying changes.</div>
            <div class="fm-actions">${buttonsHtml}</div>
        `;

        box.querySelectorAll('[data-fm-action]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const action = btn.getAttribute('data-fm-action');
                if (action === 'cancel') {
                    closeMergePreview();
                    return;
                }
                if (!activeMergeContext || typeof activeMergeContext.onApply !== 'function') {
                    closeMergePreview();
                    return;
                }
                const allBtns = box.querySelectorAll('button');
                allBtns.forEach(b => { b.disabled = true; });
                const origLabel = btn.innerText;
                btn.innerText = action === 'merge-upload' ? 'Merging & Uploading...' : 'Applying...';
                try {
                    const ctx = activeMergeContext;
                    const chosenState = action === 'replace-local' ? ctx.cleanIncoming : ctx.merged;
                    await ctx.onApply(action, chosenState, ctx.summary);
                    closeMergePreview();
                } catch (err) {
                    allBtns.forEach(b => { b.disabled = false; });
                    btn.innerText = origLabel;
                }
            });
        });

        modal.style.display = 'flex';
    }

    return {
        SYNC_META_KEYS,
        sanitizeState,
        mergeStates,
        openMergePreview,
        closeMergePreview,
        escapeHtml
    };
});
