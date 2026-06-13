// ============================
// CSES TRACKER v3.1 — Mittu Edition
// Dark mode: fully JS-driven dynamic <style> injection
// ============================
const path = window.location.pathname;

// ============================
// DYNAMIC THEME ENGINE
// Inject our CSS as a <style> tag so we can hot-swap dark vars
// without relying on content_script CSS cascade re-evaluation
// ============================

const LIGHT_VARS = `
--t-bg: #ffffff;
--t-surface: #f8fafc;
--t-surface2: #f1f5f9;
--t-border: #e2e8f0;
--t-border2: #cbd5e1;
--t-text: #0f172a;
--t-text2: #475569;
--t-text3: #94a3b8;
--t-heatmap-empty: #e2e8f0;
--t-card-shadow: 0 1px 3px rgba(0,0,0,.07), 0 4px 12px rgba(0,0,0,.05);
--t-card-hover: 0 6px 20px rgba(0,0,0,.10);
--t-accent: #3b82f6;
--t-accent2: #6366f1;
--t-green: #22c55e;
--t-amber: #f59e0b;
--t-hint-bg: #eff6ff;
--t-hint-border: #bfdbfe;
--t-hint-text: #1d4ed8;
--t-hint-code-bg: #dbeafe;
--t-hint-code-text: #1e40af;
`;

const DARK_VARS = `
--t-bg: #1a1f2e;
--t-surface: #252b3b;
--t-surface2: #2f3749;
--t-border: #3a4155;
--t-border2: #4a5268;
--t-text: #e8edf5;
--t-text2: #9ba8be;
--t-text3: #5e6b82;
--t-heatmap-empty: #2a3142;
--t-card-shadow: 0 1px 3px rgba(0,0,0,.4), 0 4px 12px rgba(0,0,0,.3);
--t-card-hover: 0 6px 20px rgba(0,0,0,.5);
--t-accent: #58a6ff;
--t-accent2: #818cf8;
--t-green: #4ade80;
--t-amber: #fbbf24;
--t-hint-bg: #1e2940;
--t-hint-border: #2d4a7a;
--t-hint-text: #8ba8d4;
--t-hint-code-bg: #111827;
--t-hint-code-text: #7dd3fc;
`;

// Inject our dynamic theme <style> tag — separate from the content_script CSS
// Must append to <html> at document_start since <head> doesn't exist yet
const _themeStyle = document.createElement('style');
_themeStyle.id = 'cses-tracker-theme';
(document.head || document.documentElement).appendChild(_themeStyle);

function setCSSVars(dark) {
    _themeStyle.textContent = `:root { ${dark ? DARK_VARS : LIGHT_VARS} }`;
}

// ============================
// CSES DARK MODE DETECTION
// Priority order:
//   1. localStorage — CSES saves preference here before DOM exists (fastest, no flash)
//   2. <html> / <body> class or data-theme attribute
//   3. Swapped dark.css stylesheet link
//   4. OS preference fallback
// ============================
function detectCsesDark() {
    // 1. localStorage — try every key CSES might use
    try {
        const ls = window.localStorage;
        const keys = ['theme', 'color-scheme', 'colorScheme', 'cses-theme', 'darkMode', 'dark_mode'];
        for (const k of keys) {
            const v = ls.getItem(k);
            if (v === 'dark' || v === '1' || v === 'true') return true;
            if (v === 'light' || v === '0' || v === 'false') return false;
        }
    } catch (_) {}

    // 2. <html> / <body> DOM signals
    const html = document.documentElement;
    const body = document.body;
    if (
        html.classList.contains('dark') ||
        html.getAttribute('data-theme') === 'dark' ||
        html.getAttribute('data-bs-theme') === 'dark' ||
        html.getAttribute('data-color-scheme') === 'dark' ||
        (body && body.classList.contains('dark')) ||
        (body && body.getAttribute('data-theme') === 'dark')
    ) return true;

    // 3. Stylesheet href swap — CSES loads /dark.css in dark mode
    if ([...document.querySelectorAll('link[rel="stylesheet"]')].some(l =>
        l.href && l.href.includes('dark')
    )) return true;

    // 4. OS preference fallback
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyTrackerTheme() {
    const dark = detectCsesDark();
    setCSSVars(dark);
    if (dark) {
        document.documentElement.setAttribute('data-cses-tracker', 'dark');
    } else {
        document.documentElement.removeAttribute('data-cses-tracker');
    }
}

// Apply immediately — at document_start this sets vars before any content renders
applyTrackerTheme();

// Re-apply once DOM is fully ready (catches any late theme script on the page)
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyTrackerTheme);
}

// Watch everything that CSES might touch when toggling dark mode
const _themeObserver = new MutationObserver(() => { applyTrackerTheme(); });
_themeObserver.observe(document.documentElement, {
    attributes: true,
    childList: true,  // catches class add/remove done as node replacement
    attributeFilter: ['class', 'data-theme', 'data-bs-theme', 'data-color-scheme', 'style']
});
// Watch <body> once it exists
function _observeBody() {
    if (document.body) {
        _themeObserver.observe(document.body, {
            attributes: true,
            attributeFilter: ['class', 'data-theme', 'style']
        });
    }
}
if (document.body) { _observeBody(); }
else { document.addEventListener('DOMContentLoaded', _observeBody); }

// Watch <head> for <link> stylesheet swaps (CSES dark.css)
function _observeHead() {
    if (document.head) {
        _themeObserver.observe(document.head, { childList: true, subtree: true, attributeFilter: ['href'] });
    }
}
if (document.head) { _observeHead(); }
else { document.addEventListener('DOMContentLoaded', _observeHead); }

// OS dark mode fallback
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTrackerTheme);

// ============================
// ROUTER
// ============================
if (path.includes('/task/')) {
    injectTaskPageUI();
} else if (path === '/problemset/' || path === '/problemset/list/') {
    injectListPageUI();
} else if (path.includes('/submit/')) {
    injectSubmitPageUI();
}

// ============================
// NORMALIZER
// ============================
function normalizeData(data) {
    if (!data || typeof data !== 'object') return { good: false, revisit: false, note: '' };
    return { good: !!data.good, revisit: !!data.revisit, note: data.note || '' };
}

// ============================
// SAVE
// ============================
function saveData(key, dataObj) {
    chrome.storage.local.set({ [key]: dataObj });
}

// ============================
// STREAK ENGINE
// ============================
function getTodayStr() { return new Date().toISOString().slice(0, 10); }
function getYesterdayStr() {
    const d = new Date(); d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
}

function updateStreak(callback) {
    chrome.storage.local.get(['streakData', 'solveHistory'], (res) => {
        const solveHistory = res.solveHistory || {};
        const today = getTodayStr();
        const yesterday = getYesterdayStr();
        let sd = res.streakData || { current: 0, longest: 0, lastDay: null };
        const solvedToday = Object.values(solveHistory).filter(d => d === today).length;
        if (solvedToday > 0) {
            if (sd.lastDay === today) {
                // already counted
            } else if (sd.lastDay === yesterday) {
                sd.current += 1;
                sd.lastDay = today;
            } else {
                sd.current = 1;
                sd.lastDay = today;
            }
        }
        sd.longest = Math.max(sd.longest, sd.current);
        chrome.storage.local.set({ streakData: sd });
        callback(sd, solvedToday, solveHistory);
    });
}

function buildHeatmap(solveHistory) {
    const today = new Date();
    const days = [];
    for (let i = 89; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        days.push(d.toISOString().slice(0, 10));
    }
    const counts = {};
    Object.values(solveHistory).forEach(date => {
        counts[date] = (counts[date] || 0) + 1;
    });
    return days.map(date => {
        const n = counts[date] || 0;
        let intensity = 0;
        if (n >= 1) intensity = 1;
        if (n >= 3) intensity = 2;
        if (n >= 6) intensity = 3;
        if (n >= 10) intensity = 4;
        return { date, n, intensity };
    });
}

// ============================
// DAILY GOAL ENGINE
// ============================
function getDailyGoal(callback) {
    chrome.storage.local.get(['dailyGoal'], (res) => callback(res.dailyGoal || 3));
}
function setDailyGoal(n) {
    chrome.storage.local.set({ dailyGoal: n });
}

// ============================
// TASK PAGE
// ============================
function injectTaskPageUI() {
    const taskId = window.location.pathname.split('/').filter(Boolean).pop();
    const titleElement = document.querySelector('.title-block h1');
    if (!titleElement) return;

    const container = document.createElement('div');
    container.className = 'cses-tracker-container';
    container.innerHTML = `
    <div class="cses-action-bar">
    <button class="cses-btn good">⭐ Important</button>
    <button class="cses-btn revisit">🔄 Revisit</button>
    <button class="cses-btn hint-btn">💡 Approach</button>
    </div>
    <div class="cses-note-card" id="main-note-card">
    <div class="cses-note-top">
    <span class="cses-note-icon">📝</span>
    <span class="cses-note-title">Personal Notes</span>
    <span class="cses-char-count">0 chars</span>
    </div>
    <textarea class="cses-note-input" placeholder="Write hints, observations, mistakes, optimizations..."></textarea>
    <div class="cses-note-footer"><span class="save-status">Saved automatically</span></div>
    </div>
    <div class="cses-note-card" id="approach-card" style="display:none;margin-top:10px;">
    <div class="cses-note-top">
    <span class="cses-note-icon">💡</span>
    <span class="cses-note-title">Approach / Algorithm</span>
    </div>
    <textarea class="cses-approach-input" placeholder="What's the key insight? Time complexity? Approach pattern (DP, greedy, graph...)"></textarea>
    <div class="cses-note-footer">Hidden until you need it</div>
    </div>
    `;

    titleElement.parentElement.insertBefore(container, titleElement.nextSibling);

    const goodBtn = container.querySelector('.good');
    const revisitBtn = container.querySelector('.revisit');
    const hintBtn = container.querySelector('.hint-btn');
    const textarea = container.querySelector('.cses-note-input');
    const approachArea = container.querySelector('.cses-approach-input');
    const approachCard = container.querySelector('#approach-card');
    const charCount = container.querySelector('.cses-char-count');
    const saveStatus = container.querySelector('.save-status');

    hintBtn.onclick = () => {
        const visible = approachCard.style.display !== 'none';
        approachCard.style.display = visible ? 'none' : 'block';
        hintBtn.classList.toggle('active', !visible);
    };

    chrome.storage.local.get([taskId], (res) => {
        let data = normalizeData(res[taskId]);
        data.approach = (res[taskId] && res[taskId].approach) || '';

        const sync = () => {
            goodBtn.classList.toggle('active', data.good);
            revisitBtn.classList.toggle('active', data.revisit);
            textarea.value = data.note;
            approachArea.value = data.approach;
            charCount.textContent = data.note.length + ' chars';
        };
        sync();

        goodBtn.onclick = () => { data.good = !data.good; saveData(taskId, data); sync(); };
        revisitBtn.onclick = () => { data.revisit = !data.revisit; saveData(taskId, data); sync(); };

        let t;
        const autoSave = () => {
            clearTimeout(t);
            saveStatus.textContent = 'Saving…';
            t = setTimeout(() => {
                data.note = textarea.value;
                data.approach = approachArea.value;
                saveData(taskId, data);
                saveStatus.textContent = '✓ Saved';
                setTimeout(() => saveStatus.textContent = 'Saved automatically', 1500);
            }, 400);
        };

        textarea.addEventListener('input', () => {
            charCount.textContent = textarea.value.length + ' chars';
            autoSave();
        });
        approachArea.addEventListener('input', autoSave);
    });
}

// ============================
// LIST PAGE
// ============================
function injectListPageUI() {
    chrome.storage.local.get(null, (allData) => {
        let totalTasks = 0, totalSolved = 0;
        const solveHistory = allData.solveHistory || {};
        const today = getTodayStr();

        const topicStats = [];
        const headings = document.querySelectorAll('.content h2');
        const topicMap = new Map();

        headings.forEach(h2 => {
            const ul = h2.nextElementSibling;
            if (!ul || !ul.classList.contains('task-list')) return;
            const tasks = ul.querySelectorAll('li.task');
            let topicTotal = tasks.length, topicSolved = 0;

            tasks.forEach(li => {
                const link = li.querySelector('a');
                const match = link.href.match(/\/task\/(\d+)/);
                if (!match) return;
                const taskId = match[1];
                const isSolved = li.querySelector('.full, .valid') !== null;

                if (isSolved && !solveHistory[taskId]) {
                    solveHistory[taskId] = today;
                    chrome.storage.local.set({ solveHistory });
                }

                if (isSolved) topicSolved++;

                let data = normalizeData(allData[taskId]);
                li.dataset.good = data.good;
                li.dataset.revisit = data.revisit;
                li.dataset.solved = isSolved;
                li.dataset.topic = h2.innerText;

                const action = document.createElement('span');
                action.className = 'cses-actions';

                const star = createTag('⭐', data.good, 'pill-good', () => {
                    data.good = !data.good; saveData(taskId, data);
                    star.classList.toggle('pill-good', data.good); applyFilters();
                });
                const revisit = createTag('🔄', data.revisit, 'pill-revisit', () => {
                    data.revisit = !data.revisit; saveData(taskId, data);
                    revisit.classList.toggle('pill-revisit', data.revisit); applyFilters();
                });
                const noteIndicator = document.createElement('span');
                noteIndicator.innerHTML = data.note ? '📌' : '';
                noteIndicator.className = 'note-dot';

                action.append(star, revisit, noteIndicator);
                link.parentNode.insertBefore(action, link.nextSibling);
                topicMap.set(h2.innerText, h2);
            });

            topicStats.push({ name: h2.innerText, solved: topicSolved, total: topicTotal });
            totalTasks += topicTotal;
            totalSolved += topicSolved;
        });

        updateStreak((sd, solvedTodayReal, sh) => {
            renderDashboard(totalSolved, totalTasks, solvedTodayReal, topicStats, topicMap, sd, sh);
        });

        addFilterBar();
    });
}

// ============================
// TAG CREATOR
// ============================
function createTag(icon, active, cls, onClick) {
    const el = document.createElement('span');
    el.className = `cses-pill ${active ? cls : ''}`;
    el.innerHTML = icon;
    el.onclick = (e) => { e.preventDefault(); e.stopPropagation(); onClick(); };
    return el;
}

// ============================
// FILTERS
// ============================
let currentFilter = 'all';

function addFilterBar() {
    const content = document.querySelector('.content');
    const bar = document.createElement('div');
    bar.className = 'cses-filter-bar';
    bar.innerHTML = `
    <button data-f="all" class="active">All</button>
    <button data-f="good">⭐ Important</button>
    <button data-f="revisit">🔄 Revisit</button>
    <button data-f="unsolved">🔥 Unsolved</button>
    <button data-f="solved">✅ Solved</button>
    `;
    bar.querySelectorAll('button').forEach(btn => {
        btn.onclick = () => {
            bar.querySelectorAll('button').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.f;
            applyFilters();
        };
    });
    content.insertBefore(bar, content.firstChild);
}

function applyFilters() {
    document.querySelectorAll('li.task').forEach(li => {
        const good = li.dataset.good === 'true';
        const revisit = li.dataset.revisit === 'true';
        const solved = li.dataset.solved === 'true';
        let show = true;
        if (currentFilter === 'good') show = good;
        if (currentFilter === 'revisit') show = revisit;
        if (currentFilter === 'unsolved') show = !solved;
        if (currentFilter === 'solved') show = solved;
        li.style.display = show ? '' : 'none';
    });
}

// ============================
// DASHBOARD
// ============================
function renderDashboard(totalSolved, totalTasks, solvedToday, topicStats, topicMap, streakData, solveHistory) {
    const content = document.querySelector('.content');
    const dash = document.createElement('div');
    dash.className = 'cses-dashboard';

    const percent = totalTasks ? Math.round((totalSolved / totalTasks) * 100) : 0;
    const heatmapData = buildHeatmap(solveHistory);

    const heatmapHTML = `
    <div class="heatmap-wrap">
    <div class="heatmap-title">Last 90 Days</div>
    <div class="heatmap-grid">
    ${heatmapData.map(d => `<div class="heatmap-cell i${d.intensity}" title="${d.date}: ${d.n} solved"></div>`).join('')}
    </div>
    <div class="heatmap-legend">
    <span>Less</span>
    <div class="heatmap-cell i0" style="width:12px;height:12px"></div>
    <div class="heatmap-cell i1" style="width:12px;height:12px"></div>
    <div class="heatmap-cell i2" style="width:12px;height:12px"></div>
    <div class="heatmap-cell i3" style="width:12px;height:12px"></div>
    <div class="heatmap-cell i4" style="width:12px;height:12px"></div>
    <span>More</span>
    </div>
    </div>`;

    dash.innerHTML = `
    <div class="dash-top-row">
    <div class="dash-stat main-stat">
    <div class="stat-label">Total Progress</div>
    <div class="dash-numbers">${totalSolved}<span class="dash-denom">/${totalTasks}</span></div>
    <div class="progress-bar-bg"><div class="progress-bar-fill" style="width:${percent}%"></div></div>
    <div class="stat-pct">${percent}% complete</div>
    </div>
    <div class="dash-stat">
    <div class="stat-label">Today</div>
    <div class="dash-numbers today-num">${solvedToday}</div>
    <div class="daily-goal-wrap">
    <div class="goal-row">
    <span class="goal-label">Daily goal: <strong id="goal-display">3</strong></span>
    <button class="goal-edit-btn" id="goal-edit-btn">✏️</button>
    </div>
    <div class="goal-bar-bg"><div class="goal-bar-fill" id="goal-bar-fill" style="width:0%"></div></div>
    </div>
    </div>
    <div class="dash-stat streak-stat">
    <div class="stat-label">Streak 🔥</div>
    <div class="dash-numbers">${streakData.current}<span class="streak-unit"> days</span></div>
    <div class="streak-best">Best: ${streakData.longest} days</div>
    </div>
    </div>
    ${heatmapHTML}
    <div class="topic-grid">
    ${topicStats.map(t => {
        const pct = t.total ? Math.round((t.solved / t.total) * 100) : 0;
        return `<div class="topic-card" data-topic="${t.name}">
        <div class="topic-top">
        <div class="topic-name">${t.name}</div>
        <div class="topic-badge">${pct}%</div>
        </div>
        <div class="topic-nums">${t.solved}/${t.total}</div>
        <div class="topic-bar"><div class="topic-fill" style="width:${pct}%"></div></div>
        </div>`;
    }).join('')}
    </div>
    `;

    content.insertBefore(dash, content.firstChild);

    getDailyGoal((goal) => {
        const display = dash.querySelector('#goal-display');
        const fill = dash.querySelector('#goal-bar-fill');
        display.textContent = goal;
        const pct = Math.min(100, Math.round((solvedToday / goal) * 100));
        fill.style.width = pct + '%';
        if (pct >= 100) fill.classList.add('goal-done');
    });

        const editBtn = dash.querySelector('#goal-edit-btn');
        editBtn.onclick = () => {
            const val = prompt('Set daily problem goal:', 3);
            if (val && !isNaN(val) && +val > 0) {
                setDailyGoal(+val);
                dash.querySelector('#goal-display').textContent = +val;
                const pct = Math.min(100, Math.round((solvedToday / +val) * 100));
                const fill = dash.querySelector('#goal-bar-fill');
                fill.style.width = pct + '%';
                fill.classList.toggle('goal-done', pct >= 100);
            }
        };

        enableTopicScroll();
}

function enableTopicScroll() {
    const cards = document.querySelectorAll('.topic-card');
    const headings = document.querySelectorAll('.content h2');

    cards.forEach(card => {
        card.onclick = () => {
            const name = card.dataset.topic;
            let target = null;
            headings.forEach(h => { if (h.innerText.trim() === name.trim()) target = h; });
            if (!target) return;
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            highlight(target);
        };
    });

    window.addEventListener('scroll', () => {
        let current = null;
        headings.forEach(h => { if (h.getBoundingClientRect().top < 120) current = h; });
        cards.forEach(c => c.classList.remove('active-topic'));
        if (current) {
            const match = [...cards].find(c => c.dataset.topic === current.innerText);
            if (match) match.classList.add('active-topic');
        }
    });
}

function highlight(el) {
    el.style.transition = 'background 0.3s';
    const dark = detectCsesDark();
    el.style.background = dark ? 'rgba(59,130,246,0.22)' : 'rgba(99,179,237,0.28)';
    setTimeout(() => el.style.background = '', 1200);
}

// ============================
// CODE EDITOR (SUBMIT PAGE)
// ============================
function injectSubmitPageUI() {
    const taskId = path.split('/').filter(Boolean).pop();
    const form = document.querySelector('form[enctype="multipart/form-data"]');
    if (!form) return;
    const fileInput = form.querySelector('input[type="file"]');
    const langSelect = form.querySelector('select[name="lang"]');
    if (!fileInput) return;

    const editorWrapper = document.createElement('div');
    editorWrapper.className = 'cses-code-editor-wrapper';
    editorWrapper.innerHTML = `
    <div class="cses-editor-header">
    <div class="editor-header-left">
    <span class="editor-dot red"></span>
    <span class="editor-dot yellow"></span>
    <span class="editor-dot green"></span>
    <span class="editor-filename" id="editor-filename">solution.cpp</span>
    </div>
    <div class="editor-header-right">
    <span class="editor-lang-badge" id="lang-badge">C++</span>
    <span class="cses-editor-hint">Auto-saves · Tab=indent · Ctrl+/ to comment</span>
    </div>
    </div>
    <div class="editor-line-wrap">
    <div class="editor-line-nums" id="line-nums">1</div>
    <textarea class="cses-code-area" spellcheck="false" placeholder="// Write your solution here..."></textarea>
    </div>
    <div class="editor-footer">
    <span class="editor-cursor-info" id="cursor-info">Ln 1, Col 1</span>
    <span class="editor-save-status" id="editor-save-status">✓ Ready</span>
    <span class="editor-char-count" id="editor-char-count">0 chars</span>
    </div>
    <div class="cses-lang-hint">
    <span class="cses-lang-hint-icon">⬆</span>
    Select your language above before submitting — the file will be named accordingly (e.g. <code>solution.cpp</code>, <code>solution.py</code>)
    </div>
    `;

    form.insertBefore(editorWrapper, fileInput.parentNode);
    const codeArea = editorWrapper.querySelector('.cses-code-area');
    const lineNums = editorWrapper.querySelector('#line-nums');
    const cursorInfo = editorWrapper.querySelector('#cursor-info');
    const saveStatus = editorWrapper.querySelector('#editor-save-status');
    const charCount = editorWrapper.querySelector('#editor-char-count');
    const langBadge = editorWrapper.querySelector('#lang-badge');
    const codeKey = `code_${taskId}`;

    const filenameEl = editorWrapper.querySelector('#editor-filename');
    const langHint = editorWrapper.querySelector('.cses-lang-hint code');

    if (langSelect) {
        const updateLang = () => {
            const text = langSelect.options[langSelect.selectedIndex]?.text || '';
            let label, ext;
            if (text.includes('C++') || text.includes('c++'))        { label = 'C++';    ext = '.cpp'; }
            else if (text.includes('Python') || text.includes('python')) { label = 'Python'; ext = '.py';  }
            else if (text.includes('Java') || text.includes('java'))     { label = 'Java';   ext = '.java';}
            else if (text.includes('Rust') || text.includes('rust'))     { label = 'Rust';   ext = '.rs';  }
            else                                                          { label = 'Code';   ext = '.txt'; }
            langBadge.textContent = label;
            if (filenameEl) filenameEl.textContent = 'solution' + ext;
            if (langHint) langHint.textContent = 'solution' + ext;
        };
            updateLang();
            langSelect.addEventListener('change', updateLang);
    }

    chrome.storage.local.get([codeKey], (res) => {
        if (res[codeKey]) { codeArea.value = res[codeKey]; updateLineNums(); }
    });

    function updateLineNums() {
        const lines = codeArea.value.split('\n').length;
        lineNums.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
    }

    function updateCursorInfo() {
        const pos = codeArea.selectionStart;
        const text = codeArea.value.substring(0, pos);
        const lines = text.split('\n');
        cursorInfo.textContent = `Ln ${lines.length}, Col ${lines[lines.length - 1].length + 1}`;
    }

    codeArea.addEventListener('keydown', function(e) {
        if (e.key === 'Tab') {
            e.preventDefault();
            const start = this.selectionStart, end = this.selectionEnd;
            this.value = this.value.substring(0, start) + '    ' + this.value.substring(end);
            this.selectionStart = this.selectionEnd = start + 4;
            this.dispatchEvent(new Event('input'));
        }
        if (e.ctrlKey && e.key === '/') {
            e.preventDefault();
            const start = this.selectionStart;
            const lineStart = this.value.lastIndexOf('\n', start - 1) + 1;
            const lineEnd = this.value.indexOf('\n', start);
            const line = this.value.substring(lineStart, lineEnd === -1 ? undefined : lineEnd);
            const trimmed = line.trimStart();
            let newLine;
            if (trimmed.startsWith('//')) {
                newLine = line.replace(/^(\s*)\/\/ ?/, '$1');
            } else {
                newLine = line.replace(/^(\s*)/, '$1// ');
            }
            const before = this.value.substring(0, lineStart);
            const after = lineEnd === -1 ? '' : this.value.substring(lineEnd);
            this.value = before + newLine + after;
            this.selectionStart = this.selectionEnd = start + (newLine.length - line.length);
            this.dispatchEvent(new Event('input'));
        }
    });

    codeArea.addEventListener('scroll', () => { lineNums.scrollTop = codeArea.scrollTop; });
    codeArea.addEventListener('click', updateCursorInfo);
    codeArea.addEventListener('keyup', updateCursorInfo);

    let t;
    codeArea.addEventListener('input', () => {
        updateLineNums();
        charCount.textContent = codeArea.value.length + ' chars';
        saveStatus.textContent = '● Saving…';
        clearTimeout(t);
        t = setTimeout(() => {
            saveData(codeKey, codeArea.value);
            saveStatus.textContent = '✓ Saved';
        }, 500);
    });

    form.addEventListener('submit', () => {
        if (codeArea.value.trim() !== '') {
            let ext = '.txt';
            if (langSelect) {
                const text = langSelect.options[langSelect.selectedIndex]?.text?.toLowerCase() || '';
                if (text.includes('c++')) ext = '.cpp';
                          else if (text.includes('python')) ext = '.py';
                          else if (text.includes('java')) ext = '.java';
                          else if (text.includes('rust')) ext = '.rs';
            }
            const file = new File([codeArea.value], 'solution' + ext, { type: 'text/plain' });
            const dt = new DataTransfer();
            dt.items.add(file);
            fileInput.files = dt.files;
        }
    });
}
