/* 数智课堂 · 大数据技术原理与应用学习平台 */
(function () {
  "use strict";

  const D = window.COURSE_DATA;
  const Q = window.QUESTION_BANK;
  const K = window.LEARNING_CONTENT;
  const U = window.UI;
  const { icon, escapeHtml: esc, markdownToHtml: md, ring, radar, weeklyBars, dayKey, shortDate, readTime } = U;
  const CH = D.CHAPTERS;
  const VIDEOS = D.VIDEOS;
  const STAGES = D.STAGES;
  const STORAGE_KEY = "bigdata-learning-os-v1";
  const NAV = [
    { id: "home", label: "学习总览", sub: "OVERVIEW", href: "#/home", icon: "home" },
    { id: "learn", label: "教材精读", sub: "TEXTBOOK", href: "#/learn", icon: "book-open" },
    { id: "videos", label: "AI 视频课", sub: "AI VIDEO", href: "#/videos", icon: "play-circle" },
    { id: "tutor", label: "AI 学习助教", sub: "COPILOT", href: "#/tutor", icon: "sparkles", badge: "AI" },
    { id: "practice", label: "习题训练", sub: "PRACTICE", href: "#/practice", icon: "list-checks" },
    { id: "assessment", label: "学情评估", sub: "INSIGHTS", href: "#/assessment", icon: "chart" },
    { id: "labs", label: "实验实践", sub: "LABS", href: "https://bigdata-course.surge.sh/#/labs", icon: "layers", external: true },
    { id: "resources", label: "学习资源", sub: "RESOURCES", href: "https://bigdata-course.surge.sh/#/resources", icon: "book-open", external: true }
  ];
  const PAGE_META = {
    home: ["OVERVIEW", "学习总览"],
    learn: ["TEXTBOOK", "教材精读"],
    videos: ["AI VIDEO", "AI 视频课"],
    tutor: ["COURSE COPILOT", "AI 学习助教"],
    practice: ["PRACTICE", "习题训练"],
    assessment: ["LEARNING INSIGHT", "学情评估"],
    resources: ["LAB & MORE", "实验与资源"]
  };
  const TYPE_LABEL = { single: "单选题", judge: "判断题", short: "简答题" };
  const TYPE_ICON = { chapter: "book-open", video: "play-circle", quiz: "list-checks", lab: "layers" };

  let state = loadState();
  let runtime = {
    route: parseRoute(), quiz: null, chatSending: false, pendingChat: null,
    learnStage: "all", modal: null, videoDirty: false, paletteEmpty: true, quizClock: null, lastRenderedAt: Date.now()
  };
  let lastFocusBeforeModal = null;

  function defaultState() {
    return {
      completed: [], lastChapter: 1, videoWatched: [], notes: {}, labDone: [],
      quiz: { questionStats: {}, wrongIds: [], sessions: [] },
      chat: { messages: [], context: "auto" },
      activity: {}, recent: [],
      settings: { name: "学习者", dailyGoal: 60, theme: "auto", ai: { endpoint: "", model: "", apiKey: "" } }
    };
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (raw && typeof raw === "object") {
        Object.assign(base, raw);
        base.quiz = Object.assign({ questionStats: {}, wrongIds: [], sessions: [] }, raw.quiz || {});
        base.chat = Object.assign({ messages: [], context: "auto" }, raw.chat || {});
        base.settings = Object.assign({ name: "学习者", dailyGoal: 60, theme: "auto", ai: { endpoint: "", model: "", apiKey: "" } }, raw.settings || {});
        if (!base.settings.ai || typeof base.settings.ai !== "object") base.settings.ai = { endpoint: "", model: "", apiKey: "" };
      }
    } catch (err) { /* 忽略损坏的本地数据 */ }
    if (!Array.isArray(base.completed)) base.completed = [];
    if (!Array.isArray(base.videoWatched)) base.videoWatched = [];
    if (!Array.isArray(base.labDone)) base.labDone = [];
    if (!Array.isArray(base.recent)) base.recent = [];
    if (!base.activity || typeof base.activity !== "object") base.activity = {};
    if (!base.notes || typeof base.notes !== "object") base.notes = {};
    if (!["auto", "light", "dark"].includes(base.settings.theme)) base.settings.theme = "auto";
    return base;
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (err) { /* 存储不可用时继续使用内存状态 */ }
  }

  function parseRoute() {
    const raw = (location.hash || "#/home").replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean);
    return { name: parts[0] || "home", param: parts[1] ? decodeURIComponent(parts[1]) : null };
  }

  function chapter(id) { return CH.find(function (c) { return c.id === Number(id); }); }
  function videoForChapter(id) {
    const idx = VIDEOS.findIndex(function (v) { return Number(String(v.ch).replace(/\D/g, "")) === Number(id); });
    return idx >= 0 ? { index: idx, video: VIDEOS[idx] } : null;
  }
  function normText(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/[\s，。？！、；：""''「」『』（）()《》〈〉【】\[\]\-—_/\\.,!?;:'"|]+/g, "");
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ---------------- 学习状态计算 ---------------- */

  function totalActivitySeconds() {
    return Object.keys(state.activity).reduce(function (sum, k) { return sum + (state.activity[k].seconds || 0); }, 0);
  }
  function getActivity() {
    const k = dayKey();
    if (!state.activity[k]) state.activity[k] = { seconds: 0, chapters: 0, videos: 0, questions: 0 };
    return state.activity[k];
  }
  function addActivity(patch, persist) {
    const a = getActivity();
    Object.keys(patch).forEach(function (k) { a[k] = Math.max(0, (a[k] || 0) + patch[k]); });
    if (persist !== false) saveState();
  }
  function dayWasActive(key) {
    const a = state.activity[key];
    return !!a && ((a.seconds || 0) > 0 || (a.chapters || 0) > 0 || (a.videos || 0) > 0 || (a.questions || 0) > 0);
  }
  function getStreak() {
    let count = 0;
    const d = new Date(); d.setHours(12, 0, 0, 0);
    if (!dayWasActive(dayKey(d))) d.setDate(d.getDate() - 1);
    while (dayWasActive(dayKey(d))) { count++; d.setDate(d.getDate() - 1); }
    return count;
  }
  function weeklyData() {
    const base = new Date(); base.setHours(12, 0, 0, 0);
    const labels = ["日", "一", "二", "三", "四", "五", "六"];
    const rows = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(base); d.setDate(base.getDate() - i);
      const a = state.activity[dayKey(d)];
      rows.push({ label: i === 0 ? "今天" : "周" + labels[d.getDay()], minutes: a ? Math.ceil((a.seconds || 0) / 60) : 0, isToday: i === 0, key: dayKey(d) });
    }
    return rows;
  }
  function chapterAccuracy(id) {
    let at = 0, right = 0;
    Q.filter(function (q) { return q.chapter === Number(id); }).forEach(function (q) {
      const s = state.quiz.questionStats[q.id];
      if (s) { at += s.attempts || 0; right += s.correct || 0; }
    });
    return at ? right / at : null;
  }
  function answerStats() {
    let attempts = 0, correct = 0, answeredQuestions = 0;
    Object.keys(state.quiz.questionStats).forEach(function (id) {
      const s = state.quiz.questionStats[id]; attempts += s.attempts || 0; correct += s.correct || 0; if ((s.attempts || 0) > 0) answeredQuestions++;
    });
    return { attempts, correct, answeredQuestions, accuracy: attempts ? correct / attempts : null };
  }
  function chapterMastery(id) {
    const read = state.completed.includes(Number(id));
    const acc = chapterAccuracy(id);
    return Math.round((read ? 0.6 : 0) + (acc !== null ? acc * 0.4 : 0) > 0 ? ((read ? 0.6 : 0) + (acc !== null ? acc * 0.4 : 0)) * 100 : 0);
  }
  function overallMastery() {
    return Math.round(CH.reduce(function (s, c) { return s + chapterMastery(c.id); }, 0) / CH.length);
  }
  function masteryLabel(score) {
    if (score >= 85) return "融会贯通";
    if (score >= 70) return "掌握良好";
    if (score >= 50) return "基础扎实";
    if (score >= 20) return "正在建立";
    return "尚未起步";
  }
  function nextChapterId() {
    const n = CH.find(function (c) { return !state.completed.includes(c.id); });
    return n ? n.id : state.lastChapter || 13;
  }
  function continueChapterId() {
    if (state.lastChapter && !state.completed.includes(Number(state.lastChapter))) return Number(state.lastChapter);
    return nextChapterId();
  }
  function stageFor(ch) { return STAGES.find(function (s) { return s.n === ch.stage; }) || { n: ch.stage }; }
  function stageChapterList(stage) { return CH.filter(function (c) { return c.stage === stage.n; }); }
  function stageMastery(stage) {
    const list = stageChapterList(stage);
    return list.length ? Math.round(list.reduce(function (s, c) { return s + chapterMastery(c.id); }, 0) / list.length) : 0;
  }
  function aiConfigured() {
    const ai = state.settings.ai || {};
    return !!(ai.endpoint && ai.model && ai.apiKey);
  }
  function themePreference() {
    const t = state.settings.theme;
    return t === "light" || t === "dark" ? t : "auto";
  }
  function autoThemeForHour(hour) {
    return hour >= 6 && hour < 18 ? "light" : "dark";
  }
  function resolveTheme() {
    const pref = themePreference();
    return pref === "auto" ? autoThemeForHour(new Date().getHours()) : pref;
  }
  function updateThemeControl() {
    const pref = themePreference();
    const actual = document.documentElement.dataset.theme || resolveTheme();
    const btn = document.getElementById("themeToggle");
    const label = document.getElementById("themeToggleText");
    if (label) label.textContent = pref === "auto" ? "自动" : (actual === "light" ? "浅色" : "深色");
    if (btn) {
      btn.setAttribute("aria-label", (pref === "auto" ? "自动模式·当前" + (actual === "light" ? "浅色" : "深色") : actual === "light" ? "浅色模式" : "深色模式") + "，点击切换");
      btn.title = pref === "auto" ? "跟随本机时间自动切换（06:00–18:00 浅色）· 点击手动切换" : "当前为" + (actual === "light" ? "浅色" : "深色") + "模式 · 点击切换";
      btn.setAttribute("aria-pressed", actual === "light" ? "true" : "false");
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = actual === "light" ? "#f3f7fd" : "#070a11";
  }
  function applyTheme() {
    const actual = resolveTheme();
    document.documentElement.dataset.theme = actual;
    document.documentElement.style.colorScheme = actual;
    updateThemeControl();
    return actual;
  }
  function setThemePreference(pref) {
    state.settings.theme = pref === "light" || pref === "dark" ? pref : "auto";
    saveState();
    applyTheme();
  }
  function toggleTheme() {
    const next = resolveTheme() === "light" ? "dark" : "light";
    setThemePreference(next);
    U.toast("已切换为" + (next === "light" ? "浅色" : "深色") + "模式。可在「学习设置」中恢复自动切换。");
  }
  function checkAutoTheme() {
    if (themePreference() !== "auto") return;
    const actual = autoThemeForHour(new Date().getHours());
    if (document.documentElement.dataset.theme !== actual) {
      applyTheme();
      U.toast("已按本机时间自动切换为" + (actual === "light" ? "浅色" : "深色") + "模式。", "info");
    }
  }
  function levelInfo() {
    const st = answerStats();
    const xp = state.completed.length * 100 + st.attempts * 10 + state.videoWatched.length * 30 + state.labDone.length * 25;
    const level = 1 + Math.floor(xp / 250);
    const names = ["数据探索者", "数据学徒", "架构实践者", "计算进阶者", "大数据领航员"];
    return { xp: xp, level: level, name: names[Math.min(names.length - 1, level - 1)] };
  }
  function pushRecent(type, ref, label) {
    state.recent.unshift({ type: type, ref: ref, label: label, ts: Date.now() });
    state.recent = state.recent.slice(0, 10);
  }
  function relativeTime(ts) {
    const diff = Date.now() - ts;
    if (diff < 60000) return "刚刚";
    if (diff < 3600000) return Math.floor(diff / 60000) + " 分钟前";
    if (diff < 86400000) return Math.floor(diff / 3600000) + " 小时前";
    return shortDate(ts);
  }
  function currentRecommendation() {
    const nc = CH.find(function (c) { return !state.completed.includes(c.id); });
    if (!nc) return { type: "assessment", title: "进入综合评估", desc: "13 章教材已全部读完。现在做一次随机测验，或查看学情报告，找到最后的薄弱点。" };
    return { type: "chapter", chapter: nc, title: "第 " + nc.id + " 章 · " + nc.title, desc: nc.brief };
  }

  /* ---------------- 侧栏、顶栏与框架 ---------------- */

  function renderNav() {
    const html = NAV.map(function (n) {
      return '<a class="nav-item" href="' + n.href + '" data-nav="' + n.id + '"' + (n.external ? ' target="_blank" rel="noopener"' : "") + '>' +
        '<span class="nav-icon">' + icon(n.icon) + '</span><span class="nav-copy"><b>' + n.label + '</b><small>' + n.sub + '</small></span>' +
        (n.badge ? '<em class="nav-badge">' + n.badge + '</em>' : "") + "</a>";
    }).join("");
    ["sideNav", "mobileNav"].forEach(function (id) { const el = document.getElementById(id); if (el) el.innerHTML = html; });
  }

  function updateSidebar() {
    const done = state.completed.length;
    const pct = Math.round(done / CH.length * 100);
    const weekMin = weeklyData().reduce(function (s, d) { return s + d.minutes; }, 0);
    const progressEl = document.getElementById("sideProgress");
    if (progressEl) progressEl.innerHTML =
        '<div class="side-progress-top"><span>课程进度</span><b>' + pct + '%</b></div>' +
        '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
        '<p><strong>' + done + '</strong> / ' + CH.length + ' 章已读 <span>·</span> 本周 ' + weekMin + ' 分钟</p>';
    const li = levelInfo();
    const initial = (state.settings.name || "学习者").trim().charAt(0).toUpperCase() || "学";
    document.getElementById("profileAvatar").textContent = initial;
    document.getElementById("profileName").textContent = state.settings.name || "学习者";
    document.getElementById("profileLevel").textContent = "Lv." + li.level + " · " + li.name;
    const xp = document.getElementById("profileXp"); if (xp) xp.textContent = li.xp + " XP";
  }

  function updateTopbar(route) {
    const meta = PAGE_META[route.name] || PAGE_META.home;
    const streakEl = document.getElementById("topStreakValue"); if (streakEl) streakEl.textContent = getStreak();
    document.querySelectorAll(".nav-item").forEach(function (a) {
      a.classList.toggle("is-active", a.dataset.nav === route.name);
    });
    document.title = meta[1] + " · 数智课堂";
  }

  function render(opts) {
    opts = opts || {};
    runtime.route = parseRoute();
    const route = runtime.route;
    applyTheme();
    document.body.dataset.route = route.name;
    if (route.name === "labs" || route.name === "resources") {
      location.replace("https://bigdata-course.surge.sh/#/" + route.name);
      return;
    }
    if (!PAGE_META[route.name] || (route.name === "practice" && route.param && route.param !== "session")) {
      location.hash = "#/home";
      return;
    }
    if (route.name === "practice" && route.param === "session" && !runtime.quiz) {
      location.hash = "#/practice";
      return;
    }
    if (route.name === "learn" && route.param && !chapter(route.param)) {
      location.hash = "#/learn";
      return;
    }
    if (route.name === "home" || route.name === "tutor" || (route.name === "practice" && route.param === "session")) {
      // 学习时长统一按可见页面计时，下面启动的全局计时器负责写入。
    }
    document.getElementById("sidebar").classList.remove("is-open");
    document.getElementById("sidebarBackdrop").classList.remove("is-open");
    document.body.classList.remove("nav-open");
    updateTopbar(route);
    updateSidebar();
    let html = "";
    try {
      if (route.name === "learn") html = route.param ? viewChapter(Number(route.param)) : viewLearnIndex();
      else if (route.name === "videos") html = viewVideos();
      else if (route.name === "tutor") html = viewTutor();
      else if (route.name === "practice" && route.param === "session") html = viewQuiz();
      else if (route.name === "practice") html = viewPractice();
      else if (route.name === "assessment") html = viewAssessment();
      else html = viewHome();
    } catch (err) {
      console.error(err);
      html = '<div class="error-state panel"><span class="eyebrow">SYSTEM ERROR</span><h2>这一页暂时没有加载出来</h2><p>' + esc(err && err.message ? err.message : "未知错误") + '</p><a class="btn btn-primary" href="#/home">回到学习总览 ' + icon("arrow") + "</a></div>";
    }
    document.getElementById("view").innerHTML = html;
    if (!opts.keepScroll) window.scrollTo(0, 0);
    afterRender(route);
  }

  function refreshKeepScroll() {
    const y = window.scrollY;
    render({ keepScroll: true });
    window.scrollTo(0, y);
  }

  function afterRender(route) {
    clearInterval(runtime.quizClock);
    runtime.quizClock = null;
    if (route.name === "practice" && route.param === "session" && runtime.quiz) {
      updateQuizTimer();
      if (!runtime.quiz.finished) runtime.quizClock = setInterval(updateQuizTimer, 1000);
    }
    if (route.name === "tutor") {
      renderChatThread(true);
      const pending = runtime.pendingChat;
      runtime.pendingChat = null;
      if (pending) setTimeout(function () { sendChat(pending.prompt, pending.chapterContext); }, 90);
      else setTimeout(function () { const el = document.getElementById("chatInput"); if (el) el.focus({ preventScroll: true }); }, 60);
    }
    if (route.name === "videos" && route.param) {
      const idx = Number(route.param) - 1;
      if (idx >= 0 && idx < VIDEOS.length) setTimeout(function () { openVideoModal(idx); }, 40);
    }
    if (route.name === "learn" && route.param) {
      const el = document.getElementById("chapterFilter");
      if (el) el.value = "";
    }
  }

  function init() {
    renderNav();
    bindEvents();
    applyTheme();
    render();
    setInterval(checkAutoTheme, 30000);
    window.addEventListener("focus", checkAutoTheme);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) checkAutoTheme(); });
    setInterval(function () {
      if (document.visibilityState === "visible") {
        const a = getActivity();
        a.seconds = (a.seconds || 0) + 30;
        saveState();
      }
    }, 30000);
  }

  /* ---------------- 总览 ---------------- */

  function greetingText() {
    const h = new Date().getHours();
    return h < 6 ? "夜深了" : h < 11 ? "上午好" : h < 14 ? "中午好" : h < 18 ? "下午好" : "晚上好";
  }

  function recentHref(r) {
    if (r.type === "chapter") return "#/learn/" + r.ref;
    if (r.type === "video") return "#/videos";
    if (r.type === "quiz") return "#/practice";
    if (r.type === "lab") return "https://bigdata-course.surge.sh/#/labs";
    return "#/home";
  }

  function viewHome() {
    const done = state.completed.length;
    const stats = answerStats();
    const mastery = overallMastery();
    const weekly = weeklyData();
    const minutesWeek = weekly.reduce(function (s, d) { return s + d.minutes; }, 0);
    const todayMin = Math.ceil((getActivity().seconds || 0) / 60);
    const goal = Math.max(10, Number(state.settings.dailyGoal) || 60);
    const goalPct = Math.min(100, Math.round(todayMin / goal * 100));
    const cont = continueChapterId();
    const current = chapter(cont);
    const currentVideo = videoForChapter(cont);
    const nextIncomplete = CH.find(function (c) { return !state.completed.includes(c.id); });
    const progressPct = Math.round(done / CH.length * 100);
    const streak = getStreak();
    const name = esc((state.settings.name || "学习者").trim() || "学习者");
    const currentDone = state.completed.includes(current.id);
    const startLabel = done === 0 && cont === 1 ? "开始第 1 章" : currentDone && done === CH.length ? "回顾第 " + cont + " 章" : "继续第 " + cont + " 章";
    const featuredIndex = VIDEOS.findIndex(function (_, i) { return !state.videoWatched.includes(i); });
    const fvi = featuredIndex >= 0 ? featuredIndex : 0;
    const fv = VIDEOS[fvi];
    const stateLine = done === 0
      ? "13 章学习地图已经展开。先读一章，再做 6 道题，就能得到你的第一份学情基线。"
      : done === CH.length
        ? "13 章教材已全部读完。现在用随机测验和学情评估，把知识变成稳定的得分能力。"
        : "已完成 " + done + " / 13 章。下一步不是赶进度，而是把第 " + cont + " 章读透、练会。";

    const stageHtml = STAGES.map(function (st, si) {
      const list = stageChapterList(st);
      const stDone = list.filter(function (c) { return state.completed.includes(c.id); }).length;
      const pct = list.length ? Math.round(stDone / list.length * 100) : 0;
      return '<div class="home-stage">' +
        '<div class="home-stage-head"><span class="home-stage-no">' + pad(si + 1) + '</span><div><b>' + esc(st.n) + '</b><small>' + stDone + ' / ' + list.length + ' 章已读</small></div><em>' + pct + '%</em></div>' +
        '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
        '<div class="home-stage-links">' + list.map(function (c) {
          const isDone = state.completed.includes(c.id);
          return '<a class="home-stage-link' + (isDone ? " is-done" : "") + '" href="#/learn/' + c.id + '"><i>' + icon(isDone ? "check" : "chevron-right") + '</i><span>' + esc(c.title) + '</span></a>';
        }).join("") + '</div></div>';
    }).join("");

    const recentHtml = state.recent.length
      ? state.recent.slice(0, 4).map(function (r) {
          const href = recentHref(r);
          return '<a class="recent-anchor" href="' + href + '"' + (/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : "") + '><span class="recent-icon">' + icon(TYPE_ICON[r.type] || "activity") + '</span><span class="recent-anchor-copy"><b>' + esc(r.label) + '</b><small>' + relativeTime(r.ts) + '</small></span>' + icon("chevron-right") + '</a>';
        }).join("")
      : '<a class="recent-empty" href="#/learn/1"><span class="recent-icon">' + icon("book-open") + '</span><span><b>从第 1 章开始</b><small>读完一节，这里就会留下你的学习轨迹。</small></span>' + icon("arrow") + '</a>';

    return '<div class="home-page">' +
      '<header class="home-head"><div class="home-head-copy"><span class="eyebrow"><i class="live-dot"></i> LEARNING WORKSPACE <span class="sep"></span> ' + esc(new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "short" })) + '</span><h1>' + greetingText() + '，' + name + '</h1><p>' + stateLine + '</p></div>' +
        '<div class="home-head-actions"><a class="btn btn-ghost" href="https://bigdata-course.surge.sh/#/labs" target="_blank" rel="noopener">' + icon("layers") + ' 实验实践</a><button type="button" class="btn btn-primary" data-ask="请根据我的学习进度和答题情况，为我制定一份今天的学习计划。">' + icon("sparkles") + ' AI 规划今天</button></div></header>' +

      '<div class="home-board">' +
        '<a class="home-card continue-card" href="#/learn/' + cont + '">' +
          '<div class="card-topline"><span><i class="card-live"></i> CONTINUE LEARNING</span><span>CHAPTER ' + pad(cont) + ' / 13</span></div>' +
          '<div class="continue-content"><div class="continue-copy">' +
            '<span class="continue-stage">' + esc(current.stage) + '</span><h2>' + esc(current.title) + '</h2><p>' + esc(current.brief) + '</p>' +
            '<div class="continue-facts"><span>' + icon("clock") + current.hours + ' 学时</span><span>' + icon("list-checks") + current.points.length + ' 个知识点</span>' + (currentVideo ? '<span>' + icon("play-circle") + '配套 AI 视频 ' + currentVideo.video.d + '</span>' : '<span>' + icon("book-open") + current.concepts.length + ' 个关键概念</span>') + '</div>' +
            '<div class="continue-bottom"><div class="continue-progress"><span>' + (currentDone ? "本章已学完" : "本章掌握度 " + chapterMastery(current.id) + "%") + '</span><div class="progress"><i style="width:' + chapterMastery(current.id) + '%"></i></div></div><span class="go-button">' + startLabel + ' ' + icon("arrow") + '</span></div>' +
          '</div><div class="continue-visual"><span class="continue-big-no">' + pad(cont) + '</span><span class="continue-float-label">NEXT CHAPTER</span></div></div>' +
        '</a>' +

        '<a class="home-card goal-card" href="#/assessment">' +
          '<div class="card-topline"><span>TODAY / GOAL</span><span class="card-arrow">' + icon("arrow-up-right") + '</span></div>' +
          '<div class="goal-ring">' + ring(goalPct, { size: 132, html: '<b>' + todayMin + '<small> / ' + goal + '</small></b><span>分钟</span>' }) + '</div>' +
          '<div class="goal-meta"><span>本周 <b>' + minutesWeek + '</b> 分钟</span><span>连续 <b>' + streak + '</b> 天</span></div>' +
          '<div class="goal-foot">' + (todayMin === 0 ? "今天还没开始，先读 10 分钟。" : todayMin >= goal ? "今日目标已达成，保持节奏。" : "再专注 " + (goal - todayMin) + " 分钟即可达标。") + '</div>' +
        '</a>' +

        '<a class="home-card tutor-card" href="#/tutor">' +
          '<div class="card-topline"><span>AI COPILOT</span><span class="tutor-online"><i></i>' + (aiConfigured() ? "模型增强" : "本地知识库") + '</span></div>' +
          '<div class="tutor-card-head"><span class="tutor-symbol">' + icon("sparkles") + '</span><div><h2>问小智</h2><p>概念 · 对比 · 出题 · 规划</p></div></div>' +
          '<div class="tutor-demo"><span class="tutor-demo-q">“HDFS 和 HBase 有什么区别？”</span><span class="tutor-demo-a">一个负责存文件，<br>一个负责查数据。</span></div>' +
          '<div class="tutor-foot"><span>13 章知识库已载入</span><span>开始提问 ' + icon("arrow") + '</span></div>' +
        '</a>' +

        '<a class="home-card module-card textbook-card" href="#/learn">' +
          '<div class="module-top"><span class="module-icon">' + icon("book-open") + '</span><span class="module-micro">TEXTBOOK / 13 CHAPTERS</span><span class="module-arrow">' + icon("arrow-up-right") + '</span></div>' +
          '<h2>教材精读</h2><p>逐章读透知识点、关键概念与适用边界。</p>' +
          '<div class="module-metric"><b>' + done + '</b><small>/ 13 章已读</small><span>' + progressPct + '%</span></div>' +
          '<div class="progress module-progress"><i style="width:' + progressPct + '%"></i></div>' +
        '</a>' +

        '<a class="home-card module-card video-module" href="#/videos">' +
          '<div class="module-video-cover"><img src="' + esc(fv.poster) + '" alt=""><span class="module-video-shade"></span><span class="module-video-play">' + icon("play") + '</span><span class="module-video-meta">' + esc(fv.ch) + ' · ' + esc(fv.d) + '</span></div>' +
          '<div class="module-video-copy"><div class="module-line"><h2>AI 视频课</h2><span class="module-arrow">' + icon("arrow-up-right") + '</span></div><p>用 6 支短片，把抽象流程看见。</p><span class="module-micro">' + state.videoWatched.length + ' / 6 已观看</span></div>' +
        '</a>' +

        '<a class="home-card module-card practice-module" href="#/practice">' +
          '<div class="module-top"><span class="module-icon module-icon-violet">' + icon("list-checks") + '</span><span class="module-micro">PRACTICE / 78 QUESTIONS</span><span class="module-arrow">' + icon("arrow-up-right") + '</span></div>' +
          '<h2>习题训练</h2><p>章节练习、随机测验与错题重练，把理解练成手感。</p>' +
          '<div class="module-metric"><b>' + (stats.accuracy === null ? "—" : Math.round(stats.accuracy * 100) + '<sup>%</sup>') + '</b><small>答题正确率</small><span>' + stats.answeredQuestions + ' / ' + Q.length + ' 题</span></div>' +
          '<div class="progress module-progress"><i style="width:' + (stats.answeredQuestions ? Math.round(stats.accuracy * 100) : 0) + '%"></i></div>' +
        '</a>' +

        '<a class="home-card module-card assess-module" href="#/assessment">' +
          '<div class="module-top"><span class="module-icon module-icon-cyan">' + icon("chart") + '</span><span class="module-micro">INSIGHTS / LIVE REPORT</span><span class="module-arrow">' + icon("arrow-up-right") + '</span></div>' +
          '<h2>学情评估</h2><p>从阅读、视频与答题中，看见自己的能力结构。</p>' +
          '<div class="module-metric"><b>' + mastery + '</b><small>综合掌握度</small><span>' + masteryLabel(mastery) + '</span></div>' +
          '<div class="progress module-progress"><i style="width:' + mastery + '%"></i></div>' +
        '</a>' +
      '</div>' +

      '<div class="home-lower">' +
        '<section class="home-path"><div class="home-section-head"><div><span class="eyebrow">LEARNING PATH</span><h2>四个阶段，13 章</h2></div><a class="text-link" href="#/learn">全部教材 ' + icon("arrow") + '</a></div><div class="home-path-grid">' + stageHtml + '</div></section>' +
        '<section class="home-recent"><div class="home-section-head"><div><span class="eyebrow">RECENT</span><h2>最近学习</h2></div><a class="text-link" href="#/assessment">学习报告 ' + icon("arrow-up-right") + '</a></div><div class="recent-anchor-list">' + recentHtml + '</div></section>' +
      '</div>' +
    '</div>';
  }

  /* ---------------- 教材 ---------------- */

  function chapterTypeLabel(ch) { return ch.stage; }

  function viewLearnIndex() {
    const done = state.completed.length;
    const cards = CH.map(function (c) {
      const m = chapterMastery(c.id);
      const isDone = state.completed.includes(c.id);
      const vid = videoForChapter(c.id);
      const hay = normText([c.title, c.en, c.brief, c.stage, c.points.map(function (p) { return p.join(" "); }).join(" "), c.concepts.map(function (p) { return p.join(" "); }).join(" ")].join(" "));
      return '<a class="chapter-card reveal" href="#/learn/' + c.id + '" data-stage="' + esc(c.stage) + '" data-search-hay="' + esc(hay) + '">' +
        '<div class="chapter-no">' + pad(c.id) + '<small>/ 13</small></div>' +
        '<div class="chapter-card-body">' +
          '<div class="chapter-card-head"><span class="eyebrow">' + esc(c.stage) + '</span>' + (isDone ? '<span class="state-done">' + icon("check") + '已读完</span>' : (vid ? '<span class="state-video">' + icon("play-circle") + '配视频</span>' : '<span class="state-muted">' + c.hours + ' 学时</span>')) + '</div>' +
          '<h3>' + esc(c.title) + '</h3><p class="chapter-en">' + esc(c.en) + '</p><p class="chapter-brief">' + esc(c.brief) + '</p>' +
          '<div class="chapter-tags">' + c.concepts.slice(0, 3).map(function (x) { return '<span>' + esc(x[0]) + '</span>'; }).join("") + '</div>' +
          '<div class="chapter-card-foot"><div class="chapter-foot-progress"><div class="progress"><i style="width:' + m + '%"></i></div><span>' + (m > 0 ? '掌握度 ' + m + '%' : '还未开始') + '</span></div><span class="round-arrow">' + icon("arrow") + '</span></div>' +
        '</div></a>';
    }).join("");

    const filters = [{ n: "全部", v: "all", count: CH.length }].concat(STAGES.map(function (s) { return { n: s.n, v: s.n, count: stageChapterList(s).length }; }));
    return '<div class="learn-page">' +
      '<header class="page-heading"><div><span class="eyebrow">TEXTBOOK READER <span class="sep"></span> 13 CHAPTERS</span><h1>教材精读</h1><p class="page-sub">沿着 13 章课程文本，把概念、机制与适用边界一次读清楚。读完后可以立刻看视频、问小智，或用 6 道题检验。</p></div>' +
        '<div class="page-heading-side"><div class="mini-stat"><span>已读</span><b>' + done + ' <small>/ 13</small></b></div><a class="btn btn-primary" href="#/learn/' + continueChapterId() + '">继续第 ' + continueChapterId() + ' 章 ' + icon("arrow") + '</a></div></header>' +
      '<div class="toolbar"><div class="filter-pills" role="tablist" aria-label="按阶段筛选">' + filters.map(function (f) {
        return '<button type="button" class="filter-pill' + (runtime.learnStage === f.v ? " is-active" : "") + '" data-filter-stage="' + esc(f.v) + '" role="tab" aria-selected="' + (runtime.learnStage === f.v) + '">' + esc(f.n) + ' <span>' + f.count + '</span></button>';
      }).join("") + '</div>' +
        '<label class="search-field">' + icon("search") + '<input id="learnSearch" type="search" placeholder="搜索章名或知识点…" autocomplete="off"></label></div>' +
      '<div id="chapterGrid" class="chapter-grid">' + cards + '</div>' +
      '<div id="learnEmpty" class="empty-state panel" hidden><span class="empty-icon">' + icon("search") + '</span><h3>没有找到匹配的章节</h3><p>换一个关键词，或者切换回「全部」看看。</p><button class="btn btn-ghost" type="button" data-clear-learn-filter>清除筛选</button></div>' +
      '<div class="learn-footnote">' + icon("info") + '<span>课程文本依据林子雨《大数据技术原理与应用（第 3 版）》整理，仅作学习化重组。</span></div>' +
    '</div>';
  }

  function filterLearnCards() {
    const grid = document.getElementById("chapterGrid");
    if (!grid) return;
    const q = normText((document.getElementById("learnSearch") || {}).value || "");
    let visible = 0;
    grid.querySelectorAll(".chapter-card").forEach(function (el) {
      const stageOk = runtime.learnStage === "all" || el.dataset.stage === runtime.learnStage;
      const searchOk = !q || el.dataset.searchHay.indexOf(q) >= 0;
      const show = stageOk && searchOk;
      el.hidden = !show;
      if (show) visible++;
    });
    const empty = document.getElementById("learnEmpty");
    if (empty) empty.hidden = visible > 0;
    grid.style.display = visible ? "" : "none";
  }

  function viewChapter(id) {
    const c = chapter(id);
    const isDone = state.completed.includes(c.id);
    const vid = videoForChapter(c.id);
    const acc = chapterAccuracy(c.id);
    state.lastChapter = c.id; saveState();
    const idx = c.id - 1;
    const prev = CH[idx - 1], next = CH[idx + 1];

    const rail = STAGES.map(function (st) {
      const list = stageChapterList(st);
      return '<div class="rail-group"><div class="rail-group-title"><span>' + esc(st.n) + '</span><i>' + list.length + '</i></div>' +
        list.map(function (x) {
          const done = state.completed.includes(x.id);
          return '<a class="rail-link' + (x.id === c.id ? " is-current" : "") + '" href="#/learn/' + x.id + '" data-rail-search="' + esc(normText(x.title + " " + x.en + " " + x.brief)) + '"><span class="rail-num">' + pad(x.id) + '</span><span class="rail-title">' + esc(x.title) + '</span>' + (done ? '<span class="rail-check">' + icon("check") + '</span>' : "") + '</a>';
        }).join("") + '</div>';
    }).join("");

    const points = c.points.map(function (p, i) {
      return '<article class="knowledge-item"><span class="knowledge-no">' + pad(i + 1) + '</span><div><h3>' + esc(p[0]) + '</h3><p>' + esc(p[1]) + '</p></div></article>';
    }).join("");

    const concepts = c.concepts.map(function (p) {
      return '<article class="concept-card"><div class="concept-top"><h3>' + esc(p[0]) + '</h3><button type="button" class="ask-chip" data-ask="' + esc("请结合第 " + c.id + " 章，解释「" + p[0] + "」这个概念，并给出一个例子。") + '" data-ask-chapter="' + c.id + '" title="向小智提问">' + icon("sparkles") + '问小智</button></div><p>' + esc(p[1]) + '</p></article>';
    }).join("");

    const videoHtml = vid
      ? '<div class="video-inline' + (state.videoWatched.includes(vid.index) ? " is-watched" : "") + '"><button type="button" class="video-inline-media" data-open-video="' + vid.index + '" aria-label="播放视频：' + esc(vid.video.t) + '"><img src="' + esc(D.VIDEOS[vid.index].poster) + '" alt=""><span class="big-play">' + icon("play") + '</span><span class="video-dur">' + esc(vid.video.d) + '</span>' + (state.videoWatched.includes(vid.index) ? '<span class="watched-badge">' + icon("check") + '已观看</span>' : "") + '</button><div class="video-inline-body"><span class="eyebrow">AI VIDEO LESSON</span><h3>' + esc(vid.video.t) + '</h3><p>' + esc(vid.video.desc) + '</p><div class="video-inline-foot"><span>' + icon("clock") + esc(vid.video.d) + '</span><button type="button" class="text-link" data-open-video="' + vid.index + '">播放视频 ' + icon("arrow") + '</button></div></div></div>'
      : '<div class="no-video"><span class="no-video-icon">' + icon("play-circle") + '</span><div><b>本章暂无配套 AI 视频</b><p>用「随堂自测」检验一下，或者直接问小智来梳理本章。</p></div><button type="button" class="btn btn-ghost btn-sm" data-start-chapter-quiz="' + c.id + '">开始自测</button></div>';

    const thinking = c.quiz.map(function (q, i) {
      return '<div class="thinking-item"><span>' + pad(i + 1) + '</span><p>' + esc(q) + '</p><button type="button" class="ask-chip" data-ask="' + esc("请帮我分析这道思考题：" + q) + '" data-ask-chapter="' + c.id + '">' + icon("sparkles") + '问小智</button></div>';
    }).join("");

    return '<div class="chapter-page">' +
      '<aside class="chapter-rail"><div class="rail-head"><div><span class="eyebrow">CHAPTER INDEX</span><a href="#/learn" class="rail-all">全部章节 ' + icon("arrow-up-right") + '</a></div><div class="rail-progress"><div class="progress"><i style="width:' + Math.round(state.completed.length / CH.length * 100) + '%"></i></div><span>' + state.completed.length + ' / 13 已读</span></div><label class="search-field small">' + icon("search") + '<input id="chapterFilter" type="search" placeholder="筛选章节…" autocomplete="off"></label></div><div id="railList">' + rail + '</div><div id="railEmpty" class="rail-empty" hidden>没有匹配的章节</div></aside>' +
      '<article class="reader">' +
        '<header class="reader-cover"><div class="cover-glow"></div><div class="reader-cover-top"><span class="eyebrow">CHAPTER ' + pad(c.id) + ' <span class="sep"></span> ' + esc(c.stage) + '</span><span class="cover-en">' + esc(c.en) + '</span></div>' +
          '<div class="cover-watermark">' + pad(c.id) + '</div>' +
          '<h1>' + esc(c.title) + '</h1><p class="cover-lede">' + esc(c.brief) + '</p>' +
          '<div class="cover-meta"><span class="meta-pill">' + icon("clock") + c.hours + ' 学时</span><span class="meta-pill">' + icon("list-checks") + c.points.length + ' 个知识点</span><span class="meta-pill">' + icon("sparkles") + c.concepts.length + ' 个关键概念</span>' + (vid ? '<span class="meta-pill">' + icon("play-circle") + 'AI 视频 ' + esc(vid.video.d) + '</span>' : "") + '</div>' +
          '<div class="cover-actions"><button type="button" class="btn ' + (isDone ? "btn-done" : "btn-primary") + '" data-toggle-chapter="' + c.id + '">' + icon(isDone ? "circle-check" : "circle-check") + (isDone ? "已学完 · 点击撤销" : "标记已学完") + '</button><button type="button" class="btn btn-ghost" data-start-chapter-quiz="' + c.id + '">' + icon("list-checks") + ' 随堂自测</button><button type="button" class="btn-quiet" data-ask="' + esc("请用通俗的话讲讲第 " + c.id + " 章「" + c.title + "」的重点。") + '" data-ask-chapter="' + c.id + '">' + icon("sparkles") + ' 问小智</button></div>' +
        '</header>' +

        '<section class="reader-section intro-section"><div class="section-kicker"><span>01</span> 本章导览</div><div class="guide-quote"><span class="quote-mark">“</span><p>' + esc(c.intro) + '</p></div><div class="objective-chips"><span>读完你应该能说清</span>' + c.points.slice(0, 4).map(function (p) { return '<b>' + esc(p[0]) + '</b>'; }).join("") + '</div></section>' +

        '<section class="reader-section"><div class="section-heading"><div><span class="section-kicker"><span>02</span> 核心知识</span><h2>把这一章，拆成 ' + c.points.length + ' 个理解单元</h2></div><span class="section-count">' + c.points.length + " / " + c.points.length + '</span></div><div class="knowledge-grid">' + points + '</div></section>' +

        '<section class="reader-section"><div class="section-heading"><div><span class="section-kicker"><span>03</span> 关键概念</span><h2>这些词，要能用自己的话解释</h2></div></div><div class="concept-grid">' + concepts + '</div></section>' +

        '<section class="reader-section"><div class="section-heading"><div><span class="section-kicker"><span>04</span> AI 视频课</span><h2>换个方式，把流程看一遍</h2></div></div>' + videoHtml + '</section>' +

        '<section class="reader-section"><div class="section-heading"><div><span class="section-kicker"><span>05</span> 随堂思考</span><h2>别急着看答案，先自己讲一遍</h2></div></div><div class="thinking-list">' + thinking + '</div></section>' +

        '<section class="reader-section notes-section"><div class="section-heading"><div><span class="section-kicker"><span>06</span> 学习笔记</span><h2>把今天的理解，留在这里</h2></div><span class="note-status" id="noteStatus">' + (state.notes[c.id] ? "已保存在本机" : "自动保存到本机") + '</span></div><textarea id="chapterNote" data-chapter-note="' + c.id + '" class="notes-area" rows="5" placeholder="比如：用一句话概括本章；哪个地方还没想明白；想再问小智的问题……">' + esc(state.notes[c.id] || "") + '</textarea><div class="notes-foot"><span>' + icon("shield") + '笔记只保存在当前浏览器</span><button type="button" class="text-link" data-ask="' + esc("我读完了第 " + c.id + " 章，请帮我检查下面这段笔记有没有理解偏差，并补充一个我没写到的要点：\n" + (state.notes[c.id] || "（还没有写笔记）")) + '" data-ask-chapter="' + c.id + '">' + icon("sparkles") + '请小智检查笔记</button></div></section>' +

        '<footer class="chapter-bottom"><div class="chapter-nav-btns">' + (prev ? '<a class="chapter-nav-link prev" href="#/learn/' + prev.id + '"><span>' + icon("arrow-left") + '上一章</span><b>' + esc(prev.title) + '</b></a>' : '<span></span>') + (next ? '<a class="chapter-nav-link next" href="#/learn/' + next.id + '"><span>下一章 ' + icon("arrow") + '</span><b>' + esc(next.title) + '</b></a>' : '<a class="chapter-nav-link next" href="#/assessment"><span>全部读完 ' + icon("arrow") + '</span><b>查看学情评估</b></a>') + '</div>' +
          '<div class="chapter-bottom-cta"><div><span class="eyebrow">QUICK CHECK</span><b>' + (acc === null ? "用 6 道题，检验这一章" : "当前正确率 " + Math.round(acc * 100) + "%") + '</b></div><button type="button" class="btn btn-primary" data-start-chapter-quiz="' + c.id + '">' + icon("list-checks") + (acc === null ? "开始随堂自测" : "再练一次") + '</button></div>' +
        '</footer>' +
      '</article>' +
      '<aside class="chapter-aside">' +
        '<div class="aside-card"><div class="aside-card-head"><span class="eyebrow">CHAPTER STATE</span><span class="aside-dot' + (isDone ? " is-done" : "") + '"></span></div>' +
          '<div class="aside-progress-row">' + ring(chapterMastery(c.id), { size: 88, html: '<b>' + chapterMastery(c.id) + '</b><span>掌握度</span>' }) + '<div><b>' + (isDone ? "本章已学完" : "正在学习") + '</b><p>' + state.completed.length + ' / 13 章已读<br>' + (acc === null ? '还没有答题记录' : '答题正确率 ' + Math.round(acc * 100) + '%') + '</p></div></div>' +
          '<button type="button" class="btn btn-primary btn-sm btn-block" data-start-chapter-quiz="' + c.id + '">' + icon("list-checks") + (acc === null ? "做 6 道题，检验这一章" : "再练一次") + '</button></div>' +
        '<div class="aside-card aside-links"><span class="eyebrow">QUICK ACTIONS</span>' +
          '<button type="button" class="aside-action" data-ask="' + esc("请用通俗的话讲讲第 " + c.id + " 章「" + c.title + "」的重点。") + '" data-ask-chapter="' + c.id + '"><span>让 AI 通俗讲这一章</span>' + icon("arrow-up-right") + '</button>' +
          (vid ? '<button type="button" class="aside-action" data-open-video="' + vid.index + '"><span>看视频 · ' + esc(vid.video.d) + '</span>' + icon("play-circle") + '</button>' : '<button type="button" class="aside-action" data-ask="' + esc("第 " + c.id + " 章没有配套视频，请帮我用三个要点梳理这一章。") + '" data-ask-chapter="' + c.id + '"><span>让 AI 梳理三个要点</span>' + icon("sparkles") + '</button>') +
          '<button type="button" class="aside-action" data-ask="' + esc("请帮我找出第 " + c.id + " 章「" + c.title + "」里最容易混淆的三个知识点，并说明区别。") + '" data-ask-chapter="' + c.id + '"><span>梳理本章易混点</span>' + icon("sparkles") + '</button>' +
          '<a class="aside-action" href="#/assessment"><span>这一章如何计入评估</span>' + icon("chart") + '</a>' +
        '</div>' +
        '<p class="aside-tip">' + icon("lightbulb") + ' 先读 → 再测 → 错题回看教材，是最稳的一轮学习。</p>' +
      '</aside></div>';
  }

  function filterRail() {
    const input = document.getElementById("chapterFilter");
    const q = normText(input ? input.value : "");
    let count = 0;
    document.querySelectorAll(".rail-link").forEach(function (a) {
      const show = !q || (a.dataset.railSearch || "").indexOf(q) >= 0;
      a.hidden = !show; if (show) count++;
    });
    document.querySelectorAll(".rail-group").forEach(function (g) {
      const any = Array.from(g.querySelectorAll(".rail-link")).some(function (a) { return !a.hidden; });
      g.hidden = !any;
    });
    const empty = document.getElementById("railEmpty"); if (empty) empty.hidden = count > 0;
  }

  function toggleChapter(id) {
    id = Number(id); const i = state.completed.indexOf(id);
    if (i >= 0) {
      state.completed.splice(i, 1);
      addActivity({ chapters: -1 }, false);
      pushRecent("chapter", id, "撤销第 " + id + " 章已读状态");
      saveState(); U.toast("已取消「" + chapter(id).title + "」的完成标记");
    } else {
      state.completed.push(id); state.completed.sort(function (a, b) { return a - b; });
      addActivity({ chapters: 1 }, false);
      pushRecent("chapter", id, "读完第 " + id + " 章「" + chapter(id).title + "」");
      saveState();
      if (state.completed.length === CH.length) U.toast("13 章全部读完，去学情评估看看你的掌握情况。", "success");
      else U.toast("第 " + id + " 章已标记为学完，趁热做一组自测吧。", "success");
    }
    refreshKeepScroll();
  }
  /* ---------------- AI 视频课 ---------------- */

  function videoCard(i, compact) {
    const v = VIDEOS[i];
    const watched = state.videoWatched.includes(i);
    const chNum = Number(String(v.ch).replace(/\D/g, ""));
    return '<button type="button" class="video-card' + (watched ? " is-watched" : "") + (compact ? " compact" : "") + '" data-open-video="' + i + '" data-video-card="' + i + '">' +
      '<span class="video-thumb"><img src="' + esc(v.poster) + '" alt="' + esc(v.t) + ' 视频封面" loading="lazy"><span class="video-shade"></span><span class="video-play">' + icon("play") + '</span><span class="video-chapter">' + esc(v.ch) + '</span><span class="video-duration">' + esc(v.d) + '</span>' + (watched ? '<span class="watched-badge">' + icon("check") + '已观看</span>' : "") + '</span>' +
      '<span class="video-info"><span class="video-kicker">AI EXPLAINER <i>/</i> ' + esc(v.d) + '</span><span class="video-title">' + esc(v.t) + '</span><span class="video-desc">' + esc(v.desc) + '</span><span class="video-link">' + (watched ? "再看一遍" : "播放视频") + ' ' + icon("arrow-up-right") + '</span></span>' +
      '</button><a class="video-chapter-link" href="#/learn/' + chNum + '">' + icon("book-open") + ' 第 ' + chNum + ' 章教材</a>';
  }

  function viewVideos() {
    const featuredIdx = VIDEOS.findIndex(function (_, i) { return !state.videoWatched.includes(i); });
    const fi = featuredIdx >= 0 ? featuredIdx : 0;
    const fv = VIDEOS[fi];
    const fch = Number(String(fv.ch).replace(/\D/g, ""));
    const featuredWatched = state.videoWatched.includes(fi);
    return '<div class="videos-page">' +
      '<header class="page-heading"><div><span class="eyebrow">AI VIDEO LIBRARY <span class="sep"></span> 6 SHORT LESSONS</span><h1>把难点，交给 3 分钟。</h1><p class="page-sub">六支 AI 讲解视频，按章节把抽象流程拆成可看见的步骤。先看一遍建立直觉，再回教材把术语和边界补齐。</p></div>' +
        '<div class="page-heading-side"><div class="mini-stat"><span>已观看</span><b>' + state.videoWatched.length + ' <small>/ 6</small></b></div><span class="head-note">' + icon("clock") + ' 总计约 16 分钟</span></div></header>' +
      '<section class="video-spotlight panel"><button type="button" class="spotlight-media" data-open-video="' + fi + '" aria-label="播放推荐视频：' + esc(fv.t) + '"><img src="' + esc(fv.poster) + '" alt="' + esc(fv.t) + ' 视频封面"><span class="spotlight-shade"></span><span class="big-play">' + icon("play") + '</span><span class="spotlight-label">RECOMMENDED <span>/</span> AI VIDEO</span><span class="video-duration">' + esc(fv.d) + '</span></button>' +
        '<div class="spotlight-body"><span class="eyebrow">本期推荐 <span class="sep"></span> ' + esc(fv.ch) + '</span><h2>' + esc(fv.t) + '</h2><p>' + esc(fv.desc) + '</p>' +
          '<div class="spotlight-meta"><span class="pill">' + (featuredWatched ? "已观看" : "3 分钟以内") + '</span><span class="pill">' + icon("play-circle") + ' 图文动画</span><span class="pill">' + icon("book-open") + ' 配套第 ' + fch + ' 章</span></div>' +
          '<div class="actions-row"><button type="button" class="btn btn-primary" data-open-video="' + fi + '">' + icon("play") + ' ' + (featuredWatched ? "再看一遍" : "播放视频") + '</button><a class="btn btn-ghost" href="#/learn/' + fch + '">阅读第 ' + fch + ' 章 ' + icon("arrow") + '</a></div>' +
        '</div></section>' +
      '<div class="section-row"><div><span class="eyebrow">ALL EPISODES</span><h2>全部视频</h2></div><span class="section-side">' + (state.videoWatched.length === VIDEOS.length ? "6 支全部看完" : "已看 " + state.videoWatched.length + " / 6 · 每支 2—4 分钟") + '</span></div>' +
      '<div class="video-grid">' + VIDEOS.map(function (_, i) { return '<div class="video-item">' + videoCard(i) + '</div>'; }).join("") + '</div>' +
      '<div class="source-note">' + icon("info") + '<span>视频资源来自 <a href="https://bigdata-course.surge.sh/#/videos" target="_blank" rel="noopener">课程视频页</a> 的 AI 视频库，已随本站本地化保存。</span></div>' +
    '</div>';
  }

  /* ---------------- AI 学习助教 ---------------- */

  function chatWelcome() {
    return '<div class="chat-welcome">' +
      '<div class="welcome-avatar">' + icon("sparkles") + '</div>' +
      '<span class="eyebrow">COURSE COPILOT <span class="sep"></span> READY</span>' +
      '<h2>今天，想把哪个难点<br>弄懂？</h2>' +
      '<p>我是小智。跟着这门课的 13 章教材、6 支视频和 78 道习题，我可以陪你讲概念、辨区别、出题，也会按你的进度安排下一步。</p>' +
      '<div class="capability-grid">' + K.capabilityCards.map(function (c) {
        return '<div class="capability-card"><span>' + icon(c.icon) + '</span><div><b>' + esc(c.title) + '</b><p>' + esc(c.desc) + '</p></div></div>';
      }).join("") + '</div>' +
      '<div class="welcome-prompts"><span class="eyebrow">TRY ASKING</span>' + K.quickPrompts.slice(0, 4).map(function (p) { return '<button type="button" class="prompt-pill" data-prompt="' + esc(p) + '">' + icon("arrow-up-right") + esc(p) + '</button>'; }).join("") + '</div>' +
      '<div class="kb-strip"><span>' + icon("shield") + ' 本地课程知识库 · 离线可用</span><span>13 章文本</span><span>6 支视频</span><span>78 道习题</span></div>' +
    '</div>';
  }

  function sourceButtons(sources) {
    if (!Array.isArray(sources) || !sources.length) return "";
    return '<div class="source-list"><span class="source-label">参考来源</span>' + sources.map(function (s) {
      if (s.type === "video") return '<button type="button" class="source-chip video-source" data-open-video="' + s.video + '">' + icon("play-circle") + '<span>' + esc(s.label) + '</span>' + icon("arrow-up-right") + '</button>';
      return '<a class="source-chip" href="#/learn/' + s.chapter + '">' + icon("book-open") + '<span>' + esc(s.label) + '</span>' + icon("arrow-up-right") + '</a>';
    }).join("") + '</div>';
  }

  function chatMessageHtml(m) {
    if (m.role === "user") {
      return '<div class="message message-user"><div class="msg-main"><div class="msg-meta"><span>你</span><small>' + (m.ts ? relativeTime(m.ts) : "刚刚") + '</small></div><div class="msg-body rich-text">' + md(m.content) + '</div></div><span class="user-avatar">' + esc((state.settings.name || "学").charAt(0).toUpperCase()) + '</span></div>';
    }
    return '<div class="message message-assistant"><span class="assistant-avatar">智</span><div class="msg-main"><div class="msg-meta"><b>小智</b><span>课程 AI 助教</span>' + (m.remote ? '<em class="remote-tag">模型增强</em>' : "") + '<small>' + (m.ts ? relativeTime(m.ts) : "刚刚") + '</small></div>' +
      (m.warning ? '<div class="msg-warning">' + icon("info") + '<span>' + esc(m.warning) + '</span></div>' : "") +
      '<div class="msg-body rich-text">' + md(m.content) + '</div>' + sourceButtons(m.sources) + '</div></div>';
  }

  function typingHtml() {
    return '<div class="message message-assistant message-typing" id="typingMessage"><span class="assistant-avatar">智</span><div class="msg-main"><div class="msg-meta"><b>小智</b><span>正在组织回答</span></div><div class="typing-dots"><i></i><i></i><i></i></div></div></div>';
  }

  function renderChatSuggestions() {
    const wrap = document.getElementById("chatSuggestions");
    if (!wrap) return;
    const msgs = state.chat.messages;
    const last = msgs.length && msgs[msgs.length - 1].role === "assistant" ? msgs[msgs.length - 1] : null;
    const list = last && Array.isArray(last.followups) ? last.followups.slice(0, 4) : [];
    if (!list.length) { wrap.hidden = true; wrap.innerHTML = ""; return; }
    wrap.hidden = false;
    wrap.innerHTML = '<span class="suggest-label">' + icon("corner-down-right") + ' 接着问</span>' + list.map(function (p) { return '<button type="button" class="suggest-chip" data-prompt="' + esc(p) + '">' + esc(p) + '</button>'; }).join("");
  }

  function renderChatThread(scrollBottom) {
    const box = document.getElementById("chatScroll");
    if (!box) return;
    if (!state.chat.messages.length) box.innerHTML = chatWelcome();
    else box.innerHTML = state.chat.messages.map(chatMessageHtml).join("");
    renderChatSuggestions();
    if (scrollBottom) requestAnimationFrame(function () { box.scrollTop = box.scrollHeight; });
  }

  function viewTutor() {
    const configured = aiConfigured();
    const context = state.chat.context === "auto" ? "auto" : String(state.chat.context);
    const suggestions = K.quickPrompts.map(function (p) { return '<button type="button" class="prompt-btn" data-prompt="' + esc(p) + '">' + icon("arrow-up-right") + '<span>' + esc(p) + '</span></button>'; }).join("");
    return '<div class="tutor-page"><h1 class="sr-only">AI 学习助教</h1>' +
      '<aside class="tutor-aside">' +
        '<div class="tutor-id"><span class="tutor-id-avatar">' + icon("sparkles") + '</span><div><span class="eyebrow">COURSE COPILOT</span><h2>小智 <i>/ 课程助教</i></h2></div></div>' +
        '<div class="tutor-status"><i class="live-dot"></i><span>' + (configured ? "本地知识库在线 · 已配置模型增强" : "本地知识引擎在线 · 离线可用") + '</span></div>' +
        '<div class="tutor-block"><label class="block-label" for="tutorContext">回答范围</label><select id="tutorContext" class="context-select"><option value="auto"' + (context === "auto" ? " selected" : "") + '>自动识别章节</option>' + CH.map(function (c) { return '<option value="' + c.id + '"' + (context === String(c.id) ? " selected" : "") + '>第 ' + c.id + ' 章 · ' + esc(c.title) + '</option>'; }).join("") + '</select><p class="block-hint">指定后，小智会优先围绕这一章回答。</p></div>' +
        '<div class="tutor-block tutor-prompts"><div class="block-label">试试这样问</div>' + suggestions + '</div>' +
        '<div class="kb-card"><div class="kb-card-head"><span>' + icon("layers") + ' 已载入课程知识</span><b>KB</b></div><div class="kb-stats"><div><b>13</b><span>章教材</span></div><div><b>6</b><span>支视频</span></div><div><b>78</b><span>道习题</span></div></div><p>回答会附上教材或视频来源，方便回到原文核对。</p></div>' +
        '<div class="tutor-aside-foot">' + icon("shield") + '<span>对话只保存在你的浏览器。<br>AI 回答仅供学习参考，请以教材为准。</span></div>' +
      '</aside>' +
      '<section class="chat-panel panel">' +
        '<header class="chat-head"><div><span class="eyebrow">LIVE SESSION</span><h2>课程问答</h2></div><div class="chat-head-actions"><span class="chat-model-badge' + (configured ? " is-remote" : "") + '"><i></i>' + (configured ? "模型增强" : "本地知识库") + '</span><button type="button" class="icon-btn" data-tutor-clear title="清空当前对话" aria-label="清空当前对话">' + icon("trash") + '</button><button type="button" class="icon-btn" data-settings-ai title="模型与偏好设置" aria-label="模型与偏好设置">' + icon("settings") + '</button></div></header>' +
        '<div id="chatScroll" class="chat-scroll" aria-live="polite"></div>' +
        '<div id="chatSuggestions" class="chat-suggestions" hidden></div>' +
        '<form id="chatForm" class="chat-composer"><textarea id="chatInput" class="chat-input" rows="1" maxlength="1500" placeholder="问一个课程问题，或让我出题、规划学习…" autocomplete="off"></textarea><div class="composer-bar"><span>' + icon("corner-down-left") + ' Enter 发送 <i>·</i> Shift + Enter 换行</span><button type="submit" class="send-btn" id="chatSend" aria-label="发送问题" disabled>' + icon("arrow") + '</button></div></form>' +
      '</section>' +
    '</div>';
  }

  async function sendChat(text, overrideContext) {
    text = String(text || "").trim();
    if (!text || runtime.chatSending) return;
    const route = parseRoute();
    if (route.name !== "tutor") {
      runtime.pendingChat = { prompt: text, chapterContext: overrideContext == null ? null : overrideContext };
      location.hash = "#/tutor";
      return;
    }
    const redirect = routeFromChat(text);
    if (redirect) {
      const input = document.getElementById("chatInput"); if (input) { input.value = ""; input.style.height = "auto"; }
      location.hash = redirect; return;
    }
    runtime.chatSending = true;
    const input = document.getElementById("chatInput");
    const sendBtn = document.getElementById("chatSend");
    if (input) { input.value = ""; input.style.height = "auto"; }
    if (sendBtn) sendBtn.disabled = true;
    const history = state.chat.messages.slice(-8).map(function (m) { return { role: m.role, content: m.content }; });
    state.chat.messages.push({ role: "user", content: text, ts: Date.now() });
    state.chat.messages = state.chat.messages.slice(-40);
    saveState();
    const chatBox = document.getElementById("chatScroll");
    if (chatBox) {
      chatBox.insertAdjacentHTML("beforeend", chatMessageHtml(state.chat.messages[state.chat.messages.length - 1]) + typingHtml());
      chatBox.scrollTop = chatBox.scrollHeight;
    }
    const suggestions = document.getElementById("chatSuggestions"); if (suggestions) suggestions.hidden = true;
    const ctx = overrideContext != null ? Number(overrideContext) : (state.chat.context === "auto" ? null : Number(state.chat.context));
    try {
      if (!aiConfigured()) await new Promise(function (resolve) { setTimeout(resolve, 360); });
      const res = await window.TutorEngine.answer(text, { state: state, chapterContext: ctx, history: history });
      state.chat.messages.push({ role: "assistant", content: res.text, sources: res.sources || [], followups: res.followups || [], warning: res.warning || "", remote: !!res.remote, ts: Date.now() });
      state.chat.messages = state.chat.messages.slice(-40);
      saveState();
      renderChatThread(true);
    } catch (err) {
      console.error(err);
      state.chat.messages.push({ role: "assistant", content: "这次回答没有成功生成。你可以换个问法再试一次，或先到教材里看看相关章节。", sources: [], followups: K.quickPrompts.slice(0, 3), ts: Date.now() });
      saveState();
      renderChatThread(true);
    } finally {
      runtime.chatSending = false;
      const inp = document.getElementById("chatInput");
      if (inp) { inp.focus({ preventScroll: true }); inp.style.height = "auto"; }
      updateSendState();
    }
  }

  function routeFromChat(text) {
    if (/^去?(习题训练|题库|做一套题|做整套练习)/.test(text) || /^去习题训练/.test(text)) return "#/practice";
    if (/^(我的)?学情评估/.test(text) || /^查看学情评估/.test(text)) return "#/assessment";
    const m = text.match(/^(?:带我开始|开始学习|开始)\s*第\s*(\d+)\s*章/);
    if (m && chapter(m[1])) return "#/learn/" + m[1];
    if (/^(?:去|打开|播放|观看).{0,6}视频/.test(text)) return "#/videos";
    return null;
  }

  function updateSendState() {
    const input = document.getElementById("chatInput");
    const btn = document.getElementById("chatSend");
    if (input && btn) btn.disabled = runtime.chatSending || !input.value.trim();
    if (input) {
      input.style.height = "auto";
      input.style.height = Math.min(132, input.scrollHeight) + "px";
    }
  }

  /* ---------------- 习题训练 ---------------- */

  function sampleRandomQuiz() {
    return shuffle(Q).slice(0, 10).map(function (q) { return q.id; });
  }

  function startQuiz(ids, opts) {
    const valid = ids.filter(function (id) { return Q.some(function (q) { return q.id === id; }); });
    if (!valid.length) { U.toast("这里还没有可以练习的题目"); return; }
    opts = opts || {};
    runtime.quiz = {
      mode: opts.mode || "practice", title: opts.title || "随堂练习", subtitle: opts.subtitle || "",
      questions: valid, index: 0, answers: {}, startedAt: Date.now(), finishedAt: null,
      finished: false, chapterId: opts.chapterId || null, source: opts.source || ""
    };
    if (location.hash === "#/practice/session") render(); else location.hash = "#/practice/session";
    window.scrollTo(0, 0);
  }

  function startChapterQuiz(id) {
    const c = chapter(id); if (!c) return;
    startQuiz(Q.filter(function (q) { return q.chapter === c.id; }).map(function (q) { return q.id; }), {
      mode: "practice", title: "第 " + c.id + " 章 · " + c.title, subtitle: "章节练习", chapterId: c.id, source: "chapter"
    });
  }
  function startRandomQuiz() {
    startQuiz(sampleRandomQuiz(), { mode: "exam", title: "随机测验 · 10 题", subtitle: "覆盖全部章节 · 限时挑战", source: "random" });
  }
  function startWrongQuiz() {
    if (!state.quiz.wrongIds.length) { U.toast("目前没有错题，先去做一组练习吧。"); return; }
    startQuiz(state.quiz.wrongIds.slice(), { mode: "practice", title: "错题重练 · " + state.quiz.wrongIds.length + " 题", subtitle: "把没吃透的题，再做一遍", source: "wrong" });
  }
  function startSingleQuestion(id) {
    const q = Q.find(function (x) { return x.id === id; }); if (!q) return;
    startQuiz([q.id], { mode: "practice", title: "单题练习 · 第 " + q.chapter + " 章", subtitle: TYPE_LABEL[q.type], chapterId: q.chapter, source: "single" });
  }

  function viewPractice() {
    const stats = answerStats();
    const wrong = state.quiz.wrongIds.length;
    const resume = runtime.quiz && !runtime.quiz.finished ? '<div class="resume-quiz"><span class="resume-icon">' + icon("timer") + '</span><div><b>还有一组练习没做完</b><span>' + esc(runtime.quiz.title) + ' · 第 ' + (runtime.quiz.index + 1) + ' / ' + runtime.quiz.questions.length + ' 题</span></div><button type="button" class="btn btn-primary btn-sm" data-resume-quiz>继续作答 ' + icon("arrow") + '</button></div>' : "";
    const chapterCards = CH.map(function (c) {
      const acc = chapterAccuracy(c.id);
      const done = state.completed.includes(c.id);
      return '<button type="button" class="practice-chapter' + (done ? " is-read" : "") + '" data-start-chapter-quiz="' + c.id + '"><span class="practice-chapter-no">' + pad(c.id) + '</span><span class="practice-chapter-main"><b>' + esc(c.title) + '</b><span>' + esc(c.stage) + ' · 6 题</span></span><span class="practice-chapter-side">' + (acc === null ? '<em>未练习</em>' : '<em class="' + (acc >= 0.8 ? "good" : acc >= 0.6 ? "mid" : "low") + '">' + Math.round(acc * 100) + '%</em><small>正确率</small>') + '</span><span class="round-arrow">' + icon("arrow") + '</span></button>';
    }).join("");
    const sessions = state.quiz.sessions.slice(0, 5).map(function (s) {
      return '<div class="session-item"><span class="session-score' + (s.score >= 80 ? " good" : s.score >= 60 ? " mid" : " low") + '">' + s.score + '</span><div><b>' + esc(s.title) + '</b><span>' + shortDate(s.ts) + ' · ' + s.correct + ' / ' + s.total + ' 正确</span></div></div>';
    }).join("");
    return '<div class="practice-page">' +
      '<header class="page-heading"><div><span class="eyebrow">PRACTICE ARENA <span class="sep"></span> 78 QUESTIONS</span><h1>把知识，练成手感。</h1><p class="page-sub">每章 6 道题，涵盖选择、判断与简答。练习模式即时给解析，随机测验模拟真实考试，错题会自动收进你的错题本。</p></div><div class="page-heading-side"><div class="mini-stat"><span>平均正确率</span><b>' + (stats.accuracy === null ? "—" : Math.round(stats.accuracy * 100) + '<small>%</small>') + '</b></div><span class="head-note">' + icon("target") + ' 已练 ' + stats.answeredQuestions + ' / ' + Q.length + ' 题</span></div></header>' +
      resume +
      '<div class="practice-layout">' +
        '<div class="practice-main">' +
          '<div class="mode-grid"><article class="mode-card mode-random"><div class="mode-top"><span class="mode-icon">' + icon("timer") + '</span><span class="pill">EXAM MODE</span></div><h2>随机测验</h2><p>从 78 道题中随机抽取 10 题。不即时显示答案，交卷后统一评分并逐题解析。</p><div class="mode-foot"><span><b>10</b> 题 · <b>约 8</b> 分钟</span><button type="button" class="btn btn-primary btn-sm" data-start-random-quiz>开始测验 ' + icon("arrow") + '</button></div></article>' +
            '<article class="mode-card mode-wrong"><div class="mode-top"><span class="mode-icon">' + icon("refresh") + '</span><span class="pill">REVIEW</span></div><h2>错题重练</h2><p>只练你曾经答错的题。答对后会自动移出错题本，让每一次订正都有反馈。</p><div class="mode-foot"><span><b>' + wrong + '</b> 道待巩固</span><button type="button" class="btn btn-ghost btn-sm" data-start-wrong-quiz' + (wrong ? "" : " disabled") + '>重练错题 ' + icon("arrow") + '</button></div></article></div>' +
          '<div class="section-row"><div><span class="eyebrow">BY CHAPTER</span><h2>按章节练习</h2></div><span class="section-side">点击任意章节开始 · 共 6 题</span></div>' +
          '<div class="practice-chapter-grid">' + chapterCards + '</div>' +
        '</div>' +
        '<aside class="practice-aside">' +
          '<section class="panel recent-panel"><div class="panel-head"><div><span class="eyebrow">RECENT</span><h2>最近练习</h2></div></div>' + (sessions ? '<div class="session-list">' + sessions + '</div>' : '<div class="tiny-empty">' + icon("activity") + '<span>做完第一组题后，练习记录会出现在这里。</span></div>') + '</section>' +
          '<section class="panel tip-panel"><span class="tip-icon">' + icon("lightbulb") + '</span><span class="eyebrow">HOW TO REVIEW</span><h3>错题，比新题更值钱</h3><p>先别看解析，重新选择一次并说出理由。只有能解释「为什么错」，才值得移出错题本。</p><a class="text-link" href="#/tutor" data-prompt="请告诉我，错题应该怎么复盘更有效？">问小智 ' + icon("arrow-up-right") + '</a></section>' +
          '<div class="practice-saved">' + icon("shield") + ' 练习记录与错题本保存在本机浏览器</div>' +
        '</aside>' +
      '</div></div>';
  }

  function currentQuestion() {
    if (!runtime.quiz) return null;
    return Q.find(function (q) { return q.id === runtime.quiz.questions[runtime.quiz.index]; });
  }

  function currentAnswer(q) {
    if (!runtime.quiz.answers[q.id]) runtime.quiz.answers[q.id] = { value: null };
    return runtime.quiz.answers[q.id];
  }

  function gradeShort(q, text) {
    const n = normText(text);
    const groups = q.keywords || [];
    const hits = groups.map(function (g) { return g.some(function (k) { return n.indexOf(normText(k)) >= 0; }); });
    const count = hits.filter(Boolean).length;
    const coverage = groups.length ? count / groups.length : 0;
    return { correct: n.length >= 12 && coverage >= 0.5, coverage: Math.round(coverage * 100), hits: hits, hitCount: count, total: groups.length };
  }

  function resultSummaryFor(q, answer) {
    const h = state.quiz.questionStats[q.id];
    return h && h.lastCorrect ? "已掌握" : "待巩固";
  }

  function viewQuiz() {
    const quiz = runtime.quiz;
    if (!quiz) return "";
    if (quiz.finished) return viewQuizResult(quiz);
    const q = currentQuestion();
    const ans = currentAnswer(q);
    const submitted = quiz.mode === "practice" && !!ans.submitted;
    const total = quiz.questions.length;
    const last = quiz.index === total - 1;
    const hasValue = q.type === "short" ? String(ans.value || "").trim().length > 0 : Number.isInteger(ans.value);
    const letters = ["A", "B", "C", "D", "E", "F"];
    const isPractice = quiz.mode === "practice";

    let answerArea = "";
    if (q.type === "short") {
      answerArea = '<textarea id="shortAnswer" class="short-answer" rows="6" maxlength="1200" placeholder="写出你的关键要点，不必逐字照搬教材……"' + (submitted ? " disabled" : "") + '>' + esc(ans.value || "") + '</textarea><div class="short-hint">' + icon("lightbulb") + ' 系统会按参考答案中的关键词做辅助评分，最终以你对要点的理解为准。</div>';
    } else {
      answerArea = '<div class="option-list">' + q.options.map(function (opt, i) {
        let cls = "";
        if (ans.value === i) cls += " is-selected";
        if (submitted && ans.result) {
          if (i === q.answer) cls += " is-correct";
          else if (ans.value === i) cls += " is-wrong";
        }
        return '<button type="button" class="option-btn' + cls + '" data-quiz-option="' + i + '"' + (submitted ? " disabled" : "") + '><span class="opt-letter">' + letters[i] + '</span><span class="opt-text">' + esc(opt) + '</span><span class="opt-mark">' + (submitted && ans.result ? (i === q.answer ? icon("check") : (ans.value === i ? icon("x") : "")) : "") + '</span></button>';
      }).join("") + '</div>';
    }

    let feedback = "";
    if (submitted && ans.result) {
      const shortResult = q.type === "short" ? ans.result : null;
      feedback = '<div class="answer-feedback ' + (ans.result.correct ? "is-correct" : "is-wrong") + '"><div class="feedback-title"><span class="feedback-icon">' + icon(ans.result.correct ? "circle-check" : "info") + '</span><b>' + (ans.result.correct ? "回答正确" : "这次没答对，正好补上一个漏洞") + '</b>' + (shortResult ? '<span class="coverage-pill">关键要点 ' + shortResult.hitCount + ' / ' + shortResult.total + '</span>' : "") + '</div>';
      if (q.type === "short") {
        feedback += '<div class="reference-box"><span class="ref-label">参考答案</span><p>' + esc(q.reference) + '</p><div class="keyword-list">' + q.keywords.map(function (g, i) { return '<span class="keyword ' + (shortResult.hits[i] ? "is-hit" : "is-miss") + '">' + (shortResult.hits[i] ? icon("check") : "·") + ' ' + esc(g[0]) + '</span>'; }).join("") + '</div></div>';
      } else {
        feedback += '<p class="feedback-explain"><b>正确答案：' + letters[q.answer] + '.</b> ' + esc(q.analysis) + '</p>';
      }
      if (q.type === "short") feedback += '<p class="feedback-explain">' + esc(q.analysis) + '</p>';
      feedback += '</div>';
    }

    let primary = "";
    if (isPractice) {
      primary = submitted
        ? '<button type="button" class="btn btn-primary" data-quiz-next>' + (last ? "查看本次结果" : "下一题") + ' ' + icon("arrow") + '</button>'
        : '<button type="button" class="btn btn-primary" data-quiz-submit' + (hasValue ? "" : " disabled") + '>提交答案 ' + icon("check") + '</button>';
    } else {
      primary = '<button type="button" class="btn btn-primary" data-quiz-submit' + (hasValue ? "" : " disabled") + '>' + (last ? "完成并交卷" : "保存并下一题") + ' ' + icon("arrow") + '</button>';
    }

    const sheet = quiz.questions.map(function (id, i) {
      const qq = Q.find(function (x) { return x.id === id; });
      const aa = quiz.answers[id];
      let cls = "";
      if (i === quiz.index) cls += " is-current";
      if (i < quiz.index || (isPractice && aa && aa.submitted)) {
        if (isPractice && aa && aa.submitted) cls += aa.result && aa.result.correct ? " is-correct" : " is-wrong";
        else if (isPractice) cls += " is-skipped";
        else cls += " is-answered";
      }
      return '<button type="button" class="sheet-dot' + cls + '" data-quiz-jump="' + i + '" aria-label="前往第 ' + (i + 1) + ' 题">' + (i + 1) + '</button>';
    }).join("");

    return '<div class="quiz-page">' +
      '<div class="quiz-topline"><button type="button" class="quiet-link" data-quiz-exit>' + icon("arrow-left") + ' 退出练习</button><span class="quiz-mode"><i></i>' + (isPractice ? "练习模式 · 即时解析" : "测验模式 · 交卷后统一评分") + '</span><span class="quiz-timer">' + icon("clock") + '<span id="quizTimer">' + formatClock(Date.now() - quiz.startedAt) + '</span></span></div>' +
      '<header class="quiz-header"><div><span class="eyebrow">' + (isPractice ? "PRACTICE SESSION" : "TIMED QUIZ") + ' <span class="sep"></span> ' + esc(quiz.subtitle || "") + '</span><h1>' + esc(quiz.title) + '</h1></div><span class="quiz-count"><b>' + pad(quiz.index + 1) + '</b><small>/ ' + total + '</small></span></header>' +
      '<div class="quiz-progress"><div class="progress"><i style="width:' + Math.round((quiz.index + (submitted ? 1 : 0)) / total * 100) + '%"></i></div><span>' + (submitted ? "本题已作答" : (isPractice ? "选择或写出你的答案" : "暂不显示答案，交卷后统一解析")) + '</span></div>' +
      '<div class="quiz-layout">' +
        '<section class="question-card panel">' +
          '<div class="question-meta"><span class="type-badge">' + TYPE_LABEL[q.type] + '</span><span class="level-badge">' + q.level + '</span><span class="question-chapter">第 ' + q.chapter + ' 章 · ' + esc(chapter(q.chapter).title) + '</span></div>' +
          '<h2 class="question-stem">' + esc(q.stem) + '</h2>' + answerArea + feedback +
          '<div class="question-actions"><span class="question-tip">' + icon("lightbulb") + (isPractice ? "不会可以先写思路，再看解析。" : "全部作答后交卷，会给出逐题解析。") + '</span>' + primary + '</div>' +
        '</section>' +
        '<aside class="quiz-side panel"><span class="eyebrow">ANSWER SHEET</span><h3>答题卡</h3><div class="sheet-grid">' + sheet + '</div><div class="sheet-legend"><span><i class="dot current"></i>当前</span><span><i class="dot correct"></i>正确</span><span><i class="dot wrong"></i>错误</span></div>' +
          '<div class="quiz-side-note">' + (isPractice ? icon("info") + '<span>每道题提交后会立刻得到反馈，并计入你的学情评估与错题本。</span>' : icon("timer") + '<span>测验过程中不显示答案。遇到不确定的题，先选最有把握的，交卷后再重点复盘。</span>') + '</div>' +
          '<button type="button" class="text-link quiz-exit-link" data-quiz-exit>暂时离开，稍后回来</button>' +
        '</aside>' +
      '</div></div>';
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return (h ? pad(h) + ":" : "") + pad(m) + ":" + pad(s);
  }

  function updateQuizTimer() {
    const el = document.getElementById("quizTimer");
    if (!el || !runtime.quiz) return;
    const end = runtime.quiz.finished ? runtime.quiz.finishedAt : Date.now();
    el.textContent = formatClock(end - runtime.quiz.startedAt);
  }

  function selectQuizOption(i) {
    const q = currentQuestion(); if (!q) return;
    const ans = currentAnswer(q);
    if (runtime.quiz.mode === "practice" && ans.submitted) return;
    ans.value = i;
    runtime.quiz.answers[q.id] = ans;
    refreshKeepScroll();
  }

  function submitQuizAnswer() {
    const quiz = runtime.quiz, q = currentQuestion(); if (!quiz || !q) return;
    const ans = currentAnswer(q);
    const hasValue = q.type === "short" ? String(ans.value || "").trim().length > 0 : Number.isInteger(ans.value);
    if (!hasValue) { U.toast("先写下或选出一个答案，再提交。", "danger"); return; }
    if (quiz.mode === "practice") {
      const result = q.type === "short" ? gradeShort(q, ans.value) : { correct: ans.value === q.answer };
      ans.submitted = true; ans.result = result;
      recordAnswer(q.id, result.correct);
      saveState(); refreshKeepScroll();
      setTimeout(function () { const fb = document.querySelector(".answer-feedback"); if (fb && fb.getBoundingClientRect().top > window.innerHeight - 120) fb.scrollIntoView({ behavior: "smooth", block: "center" }); }, 50);
    } else {
      if (quiz.index >= quiz.questions.length - 1) finishQuiz();
      else { quiz.index++; render(); window.scrollTo(0, 0); }
    }
  }

  function nextQuizQuestion() {
    const quiz = runtime.quiz; if (!quiz) return;
    if (quiz.index >= quiz.questions.length - 1) finishQuiz();
    else { quiz.index++; render(); window.scrollTo(0, 0); }
  }

  function jumpToQuizIndex(index) {
    if (!runtime.quiz) return;
    const n = Number(index);
    if (!Number.isInteger(n) || n < 0 || n >= runtime.quiz.questions.length) return;
    runtime.quiz.index = n;
    render();
    window.scrollTo(0, 0);
  }

  function recordAnswer(qid, correct) {
    const s = state.quiz.questionStats[qid] || { attempts: 0, correct: 0 };
    s.attempts++; if (correct) s.correct++; s.lastCorrect = !!correct; s.lastAt = Date.now();
    state.quiz.questionStats[qid] = s;
    if (correct) state.quiz.wrongIds = state.quiz.wrongIds.filter(function (id) { return id !== qid; });
    else if (!state.quiz.wrongIds.includes(qid)) state.quiz.wrongIds.push(qid);
    addActivity({ questions: 1 }, false);
  }

  function finishQuiz() {
    const quiz = runtime.quiz; if (!quiz || quiz.finished) return;
    if (quiz.mode === "exam") {
      quiz.questions.forEach(function (id) {
        const q = Q.find(function (x) { return x.id === id; });
        const ans = quiz.answers[id] || { value: null };
        let result;
        if (q.type === "short") result = gradeShort(q, ans.value || "");
        else result = { correct: ans.value === q.answer };
        ans.submitted = true; ans.result = result; quiz.answers[id] = ans;
        recordAnswer(id, result.correct);
      });
    }
    quiz.finished = true; quiz.finishedAt = Date.now();
    const correct = quiz.questions.filter(function (id) { const a = quiz.answers[id]; return a && a.result && a.result.correct; }).length;
    const score = Math.round(correct / quiz.questions.length * 100);
    state.quiz.sessions.unshift({ id: "s" + Date.now(), ts: Date.now(), mode: quiz.mode, title: quiz.title, total: quiz.questions.length, correct: correct, score: score, duration: Math.round((quiz.finishedAt - quiz.startedAt) / 1000), questionIds: quiz.questions.slice(), chapterId: quiz.chapterId });
    state.quiz.sessions = state.quiz.sessions.slice(0, 30);
    pushRecent("quiz", quiz.title, (quiz.mode === "exam" ? "完成测验「" : "完成练习「") + quiz.title + "」· " + score + " 分");
    saveState();
    render(); window.scrollTo(0, 0);
    setTimeout(function () { U.toast(score >= 80 ? "做得不错，正确率 " + score + "%。" : "本次正确率 " + score + "%，把错题再看一遍。", score >= 80 ? "success" : "info"); }, 180);
  }

  function resultCopy(score) {
    if (score >= 90) return { title: "这一章，已经学透了。", desc: "概念、关键流程与边界都抓住了。可以挑战随机测验，看看跨章节的迁移能力。" };
    if (score >= 75) return { title: "主线清晰，再补几个细节。", desc: "大部分知识点已经连成线。把错题解析里的关键词补进笔记，掌握会更稳。" };
    if (score >= 60) return { title: "基础已立住，错题值得再看一遍。", desc: "先把本次错题所对应的教材段落回读一遍，再做一次错题重练。" };
    return { title: "别急着赶进度，先把错题吃透。", desc: "回到教材看关键概念和流程，用自己的话复述后，再来一次。一次弄懂比刷十道更有用。" };
  }

  function viewQuizResult(quiz) {
    const letters = ["A", "B", "C", "D", "E", "F"];
    const total = quiz.questions.length;
    const correct = quiz.questions.filter(function (id) { const a = quiz.answers[id]; return a && a.result && a.result.correct; }).length;
    const score = Math.round(correct / total * 100);
    const copy = resultCopy(score);
    const elapsed = Math.max(1, Math.round((quiz.finishedAt - quiz.startedAt) / 1000));
    const chapterIds = Array.from(new Set(quiz.questions.map(function (id) { return Q.find(function (q) { return q.id === id; }).chapter; })));
    const breakdown = chapterIds.map(function (id) {
      const ids = quiz.questions.filter(function (qid) { return Q.find(function (q) { return q.id === qid; }).chapter === id; });
      const ok = ids.filter(function (qid) { const a = quiz.answers[qid]; return a && a.result && a.result.correct; }).length;
      return { id: id, ok: ok, total: ids.length };
    });
    const review = quiz.questions.map(function (id, i) {
      const q = Q.find(function (x) { return x.id === id; });
      const a = quiz.answers[id] || { value: null, result: { correct: false } };
      const ok = a.result && a.result.correct;
      let answerText = "";
      if (q.type === "short") answerText = '<div class="review-answer"><b>你的作答</b><p>' + esc(a.value || "未作答") + '</p></div><div class="review-answer"><b>参考答案</b><p>' + esc(q.reference) + '</p></div>' + (a.result && a.result.hits ? '<div class="keyword-list">' + q.keywords.map(function (g, k) { return '<span class="keyword ' + (a.result.hits[k] ? "is-hit" : "is-miss") + '">' + (a.result.hits[k] ? icon("check") : "·") + ' ' + esc(g[0]) + '</span>'; }).join("") + '</div>' : "");
      else answerText = '<div class="review-answer"><b>你的答案</b><p class="' + (ok ? "correct-text" : "wrong-text") + '">' + (Number.isInteger(a.value) ? letters[a.value] + ". " + esc(q.options[a.value]) : "未作答") + '</p></div><div class="review-answer"><b>正确答案</b><p class="correct-text">' + letters[q.answer] + ". " + esc(q.options[q.answer]) + '</p></div>';
      return '<details class="review-item' + (ok ? "" : " is-wrong") + '"' + (ok ? "" : " open") + '><summary><span class="review-no">' + pad(i + 1) + '</span><span class="review-summary-text">' + esc(q.stem) + '</span><span class="review-status ' + (ok ? "ok" : "bad") + '">' + icon(ok ? "check" : "x") + (ok ? "正确" : "错误") + '</span><span class="review-caret">' + icon("chevron-down") + '</span></summary><div class="review-body"><p class="review-full-q">' + esc(q.stem) + '</p>' + (q.type !== "short" ? '<div class="review-options">' + q.options.map(function (o, k) { return '<span class="' + (k === q.answer ? "correct-opt" : (a.value === k ? "wrong-opt" : "")) + '">' + letters[k] + ". " + esc(o) + '</span>'; }).join("") + '</div>' : "") + answerText + '<div class="review-analysis"><b>解析</b><p>' + esc(q.analysis) + '</p></div></div></details>';
    }).join("");
    return '<div class="result-page">' +
      '<div class="result-topline"><button type="button" class="quiet-link" data-quiz-back>' + icon("arrow-left") + ' 返回习题训练</button><span class="result-kicker">' + (quiz.mode === "exam" ? "QUIZ REPORT" : "PRACTICE REPORT") + '</span></div>' +
      '<section class="result-hero panel"><div class="result-score">' + ring(score, { size: 188, html: '<b>' + score + '<small> / 100</small></b><span>本次得分</span>' }) + '</div><div class="result-copy"><span class="eyebrow">' + esc(quiz.title) + '</span><h1>' + copy.title + '</h1><p>' + copy.desc + '</p><div class="result-actions"><button type="button" class="btn btn-primary" data-quiz-restart>' + icon("refresh") + ' 再练一次</button><button type="button" class="btn btn-ghost" data-quiz-wrong>' + icon("refresh") + ' 重练本次错题</button><a class="btn btn-ghost" href="#/practice">返回题库 ' + icon("arrow") + '</a></div></div></section>' +
      '<div class="result-summary-grid"><div class="summary-box"><span>答对</span><b>' + correct + '<small> / ' + total + ' 题</small></b></div><div class="summary-box"><span>用时</span><b>' + formatClock(elapsed * 1000) + '</b></div><div class="summary-box"><span>正确率</span><b>' + score + '<small>%</small></b></div>' + (breakdown.length > 1 ? '<div class="summary-box summary-wide"><span>章节表现</span><div class="breakdown-mini">' + breakdown.map(function (b) { return '<span><b>第 ' + b.id + ' 章</b><i>' + b.ok + ' / ' + b.total + '</i></span>'; }).join("") + '</div></div>' : '<div class="summary-box"><span>错题</span><b>' + (total - correct) + '<small> 道</small></b></div>') + '</div>' +
      '<div class="section-row result-review-head"><div><span class="eyebrow">REVIEW EVERY QUESTION</span><h2>逐题解析</h2></div><span class="section-side">' + (total - correct ? "错题已默认展开" : "全部答对，仍可展开复盘") + '</span></div>' +
      '<div class="review-list">' + review + '</div>' +
      '<div class="result-foot"><button type="button" class="btn btn-primary" data-quiz-back>返回习题训练 ' + icon("arrow") + '</button><a class="btn btn-ghost" href="#/assessment">去学情评估看变化 ' + icon("arrow-up-right") + '</a></div>' +
    '</div>';
  }

  /* ---------------- 学情评估 ---------------- */

  function assessmentAdvice() {
    const st = answerStats();
    const list = [];
    if (!state.completed.length && st.attempts === 0) {
      return [
        { tone: "lime", icon: "book-open", title: "先完成第 1 章精读", desc: "建立 4V、计算模式与技术链条的坐标系，预计 12 分钟。", href: "#/learn/1", cta: "开始第 1 章" },
        { tone: "cyan", icon: "play-circle", title: "看一支 3 分钟视频", desc: "用视觉记忆把抽象流程串起来，再回到教材复述。", href: "#/videos", cta: "打开 AI 视频" },
        { tone: "violet", icon: "list-checks", title: "做 6 道题建立基线", desc: "只有开始作答，学情评估才能给出真正个性化的建议。", href: "#/learn/1", action: "quiz", id: 1, cta: "开始随堂自测" }
      ];
    }
    const weak = CH.map(function (c) { return { c: c, acc: chapterAccuracy(c.id) }; }).filter(function (x) { return x.acc !== null && x.acc < 0.7; }).sort(function (a, b) { return a.acc - b.acc; });
    if (weak.length) list.push({ tone: "amber", icon: "target", title: "优先补强第 " + weak[0].c.id + " 章", desc: "当前正确率 " + Math.round(weak[0].acc * 100) + "%。回读「" + weak[0].c.points[0][0] + "」，再做一次错题重练。", href: "#/learn/" + weak[0].c.id, cta: "回看教材" });
    const nc = CH.find(function (c) { return !state.completed.includes(c.id); });
    if (nc) list.push({ tone: "lime", icon: "book-open", title: "继续第 " + nc.id + " 章「" + nc.title + "」", desc: "先把知识地图铺完整，再去追求单点满分。本章还有 " + Q.filter(function (q) { return q.chapter === nc.id; }).length + " 道题等待检验。", href: "#/learn/" + nc.id, cta: "进入本章" });
    else list.push({ tone: "lime", icon: "timer", title: "做一组随机测验", desc: "教材已全部读完。随机 10 题可以检验跨章节迁移能力，也能暴露记忆盲区。", href: "#/practice", cta: "去习题训练" });
    const unreadVideo = VIDEOS.findIndex(function (_, i) { return !state.videoWatched.includes(i); });
    if (unreadVideo >= 0) {
      const v = VIDEOS[unreadVideo], chn = Number(String(v.ch).replace(/\D/g, ""));
      list.push({ tone: "cyan", icon: "play-circle", title: "补看一支 AI 视频", desc: "第 " + chn + " 章的「" + v.t + "」还没看，花 " + v.d + " 换个角度理解。", href: "#/videos", cta: "去视频课" });
    }
    return list.slice(0, 3);
  }

  function viewAssessment() {
    const score = overallMastery();
    const stats = answerStats();
    const totalMinutes = Math.round(totalActivitySeconds() / 60);
    const minsWeek = weeklyData().reduce(function (s, d) { return s + d.minutes; }, 0);
    const stageRows = STAGES.map(function (st, i) {
      const list = stageChapterList(st);
      const val = stageMastery(st);
      const read = list.filter(function (c) { return state.completed.includes(c.id); }).length;
      return '<div class="stage-row"><div class="stage-row-head"><span class="stage-index">' + pad(i + 1) + '</span><div><b>' + esc(st.n) + '</b><span>' + list.length + ' 章 · 已读 ' + read + ' / ' + list.length + '</span></div><strong>' + val + '%</strong></div><div class="progress"><i style="width:' + val + '%"></i></div><div class="stage-chapter-dots">' + list.map(function (c) { return '<a href="#/learn/' + c.id + '" class="stage-dot' + (state.completed.includes(c.id) ? " done" : "") + '">' + pad(c.id) + ' ' + esc(c.title) + '</a>'; }).join("") + '</div></div>';
    }).join("");

    const radarValues = STAGES.map(function (st) { return stageMastery(st); });
    radarValues.push(stats.accuracy === null ? 0 : Math.round(stats.accuracy * 100));
    const radarLabels = STAGES.map(function (st) { return st.n; }).concat(["习题准确率"]);
    const tableRows = CH.map(function (c) {
      const acc = chapterAccuracy(c.id);
      const m = chapterMastery(c.id);
      return '<tr><td><a href="#/learn/' + c.id + '" class="table-chapter"><span>' + pad(c.id) + '</span>' + esc(c.title) + '</a></td><td>' + (state.completed.includes(c.id) ? '<span class="table-state ok">' + icon("check") + '已读</span>' : '<span class="table-state">未读</span>') + '</td><td>' + (acc === null ? '<span class="muted">—</span>' : '<span class="' + (acc >= 0.8 ? "correct-text" : acc >= 0.6 ? "mid-text" : "wrong-text") + '">' + Math.round(acc * 100) + '%</span>') + '</td><td><div class="table-mastery"><div class="progress"><i style="width:' + m + '%"></i></div><span>' + m + '%</span></div></td></tr>';
    }).join("");

    const advice = assessmentAdvice();
    const adviceHtml = advice.map(function (a) {
      const action = a.action === "quiz" ? ' data-start-chapter-quiz="' + a.id + '"' : "";
      const tag = a.href ? "a" : "button";
      return '<div class="advice-item"><span class="advice-icon tone-' + a.tone + '">' + icon(a.icon) + '</span><div class="advice-copy"><h3>' + esc(a.title) + '</h3><p>' + esc(a.desc) + '</p></div><' + tag + (a.href ? ' href="' + a.href + '"' : ' type="button"') + action + ' class="advice-link">' + esc(a.cta) + ' ' + icon("arrow") + '</' + tag + '></div>';
    }).join("");

    const recentSessions = state.quiz.sessions.slice(0, 4).map(function (s) {
      return '<div class="session-item"><span class="session-score ' + (s.score >= 80 ? "good" : s.score >= 60 ? "mid" : "low") + '">' + s.score + '</span><div><b>' + esc(s.title) + '</b><span>' + shortDate(s.ts) + ' · 正确 ' + s.correct + ' / ' + s.total + '</span></div></div>';
    }).join("");
    const empty = !state.completed.length && stats.attempts === 0 && !state.videoWatched.length;
    const emptyBanner = empty ? '<div class="report-empty"><span class="report-empty-icon">' + icon("target") + '</span><div><b>评估基线尚未建立</b><p>读完第 1 章并完成一组 6 题练习后，报告会更有参考价值。现在的零值只代表「还没有开始」。</p></div><a class="btn btn-primary btn-sm" href="#/learn/1">从第 1 章开始 ' + icon("arrow") + '</a></div>' : "";

    return '<div class="assessment-page">' +
      '<header class="page-heading"><div><span class="eyebrow">LEARNING INSIGHT <span class="sep"></span> YOUR REPORT</span><h1>学情评估</h1><p class="page-sub">把阅读、视频与答题放在同一张图里。这里不只看分数，更看你在四个能力阶段上的掌握结构。</p></div><div class="page-heading-side"><button type="button" class="btn btn-primary" data-ask="请根据我的学习进度和答题情况，分析我的薄弱点，并生成一份下一步学习计划。">' + icon("sparkles") + ' 让 AI 解读我的学情</button><span class="head-note">' + icon("shield") + ' 数据仅保存在本机浏览器</span></div></header>' +
      emptyBanner +
      '<div class="assessment-top">' +
        '<section class="panel score-panel"><div class="score-main">' + ring(score, { size: 190, html: '<b>' + score + '<small>%</small></b><span>综合掌握度</span>' }) + '<div class="score-copy"><span class="eyebrow">MASTERY SCORE</span><h2>' + masteryLabel(score) + '</h2><p>' + (empty ? "完成第一段学习后，这里会开始反映你的真实掌握情况。" : "由 13 章教材阅读与答题表现综合计算，每章满分 100，阅读占 60%、答题占 40%。") + '</p></div></div>' +
          '<div class="score-mini-grid"><div class="mini-stat"><span>已读章节</span><b>' + state.completed.length + ' <small>/ 13</small></b></div><div class="mini-stat"><span>答题正确率</span><b>' + (stats.accuracy === null ? "—" : Math.round(stats.accuracy * 100) + '<small>%</small>') + '</b></div><div class="mini-stat"><span>已看视频</span><b>' + state.videoWatched.length + ' <small>/ 6</small></b></div><div class="mini-stat"><span>累计学习</span><b>' + totalMinutes + ' <small>分钟</small></b></div></div>' +
        '</section>' +
        '<section class="panel radar-panel"><div class="panel-head"><div><span class="eyebrow">ABILITY MAP</span><h2>能力雷达</h2></div><span class="pill">' + (stats.attempts ? "基于 " + stats.attempts + " 次作答" : "等待作答数据") + '</span></div>' + radar(radarValues, radarLabels) + '<div class="radar-foot"><span><i class="legend-dot"></i>阶段掌握度均值</span><span><i class="legend-ring"></i>满分边界</span></div></section>' +
      '</div>' +
      '<div class="assessment-grid">' +
        '<section class="panel stage-panel"><div class="panel-head"><div><span class="eyebrow">STAGE PROGRESS</span><h2>四个阶段，走到哪了</h2></div><span class="pill">总进度 ' + Math.round(state.completed.length / CH.length * 100) + '%</span></div><div class="stage-list">' + stageRows + '</div></section>' +
        '<section class="panel weekly-panel"><div class="panel-head"><div><span class="eyebrow">STUDY RHYTHM</span><h2>本周学习节奏</h2></div><span class="pill">' + minsWeek + ' 分钟</span></div>' + weeklyBars(weeklyData()) + '<div class="rhythm-foot"><div><span>今日</span><b>' + Math.ceil((getActivity().seconds || 0) / 60) + ' 分钟</b></div><div><span>每日目标</span><b>' + state.settings.dailyGoal + ' 分钟</b></div><div><span>连续学习</span><b>' + getStreak() + ' 天</b></div></div></section>' +
      '</div>' +
      '<div class="assessment-grid lower-assessment">' +
        '<section class="panel mastery-panel"><div class="panel-head"><div><span class="eyebrow">CHAPTER MASTERY</span><h2>13 章掌握明细</h2></div><span class="section-side">点击章节可回看</span></div><div class="mastery-table-wrap"><table class="mastery-table"><thead><tr><th>章节</th><th>教材</th><th>答题</th><th>掌握度</th></tr></thead><tbody>' + tableRows + '</tbody></table></div></section>' +
        '<aside class="assessment-side"><section class="panel advice-panel"><div class="panel-head"><div><span class="eyebrow">NEXT BEST ACTION</span><h2>下一步，做这些</h2></div></div><div class="advice-list">' + adviceHtml + '</div></section><section class="panel recent-panel"><div class="panel-head"><div><span class="eyebrow">RECENT PRACTICE</span><h2>最近练习</h2></div></div>' + (recentSessions ? '<div class="session-list">' + recentSessions + '</div>' : '<div class="tiny-empty">' + icon("activity") + '<span>还没有练习记录。</span></div>') + '</section></aside>' +
      '</div>' +
      '<div class="source-note assessment-note">' + icon("info") + '<span>评估口径：章节掌握度 = 已读 60% + 该章习题正确率 40%；能力雷达取阶段内章节均值，第五维为总答题正确率。数据会随着你的学习实时更新。</span></div>' +
    '</div>';
  }

  /* ---------------- 实验与资源 ---------------- */

  function viewResources() {
    const labs = D.LABS.map(function (lab, i) {
      const done = state.labDone.includes(i);
      return '<article class="lab-card panel' + (done ? " is-done" : "") + '"><div class="lab-head"><span class="lab-index">LAB ' + pad(i + 1) + '</span><span class="lab-time">' + icon("clock") + ' ' + esc(lab.time) + '</span></div><h3>' + esc(lab.t) + '</h3><p>' + esc(lab.d) + '</p><div class="lab-tags">' + lab.tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join("") + '</div><div class="lab-foot"><span class="lab-state">' + (done ? icon("circle-check") + '已完成' : icon("target") + '待实践') + '</span><button type="button" class="btn btn-ghost btn-sm' + (done ? " is-complete" : "") + '" data-toggle-lab="' + i + '">' + icon(done ? "check" : "plus") + (done ? " 已完成" : " 标记完成") + '</button></div></article>';
    }).join("");
    const resources = D.RESOURCES.map(function (r, i) {
      return '<a class="resource-item" href="https://bigdata-course.surge.sh/#/resources" target="_blank" rel="noopener" aria-label="查看 ' + esc(r.t) + '"><span class="resource-index">' + pad(i + 1) + '</span><div class="resource-body"><div class="resource-head"><h3>' + esc(r.t) + '</h3><span class="pill">' + esc(r.meta) + '</span></div><p>' + esc(r.d) + '</p><div class="resource-note">' + icon("info") + '<span>' + esc(r.note) + '</span></div></div><span class="resource-link">' + icon("arrow-up-right") + '</span></a>';
    }).join("");
    return '<div class="resources-page">' +
      '<header class="page-heading"><div><span class="eyebrow">LAB &amp; MORE <span class="sep"></span> LEARN BY DOING</span><h1>把原理，落到机器上。</h1><p class="page-sub">五个实验把 HDFS、MapReduce、Hive、Spark 与可视化串成一条实践链。再配合讲义、数据集与命令速查，把「听懂」变成「做出来」。</p></div><div class="page-heading-side"><div class="mini-stat"><span>实验完成</span><b>' + state.labDone.length + ' <small>/ 5</small></b></div><a class="btn btn-ghost" href="https://bigdata-course.surge.sh/#/labs" target="_blank" rel="noopener">打开实验页面 ' + icon("arrow-up-right") + '</a></div></header>' +
      '<div class="section-row"><div><span class="eyebrow">HANDS-ON LABS</span><h2>五个实验，一条实践线</h2></div><span class="section-side">建议按顺序完成 · 每完成一个就勾选</span></div>' +
      '<div class="labs-grid">' + labs + '</div>' +
      '<div class="section-row resource-heading"><div><span class="eyebrow">RESOURCE LIBRARY</span><h2>配套学习资源</h2></div><span class="section-side">课程资料索引 · 点击即可打开对应页面</span></div>' +
      '<div class="resource-list">' + resources + '</div>' +
      '<div class="source-note">' + icon("info") + '<span>实验、资源与视频由 <a href="https://bigdata-course.surge.sh/" target="_blank" rel="noopener">课程资源页</a> 提供；教材依据为林子雨《大数据技术原理与应用（第 3 版）》。</span></div>' +
    '</div>';
  }

  /* ---------------- 弹层：视频、设置、全局搜索 ---------------- */

  function openModal(html, opts) {
    opts = opts || {};
    if (runtime.modal) disposeModal();
    lastFocusBeforeModal = document.activeElement;
    const root = document.getElementById("modalRoot");
    root.innerHTML = '<div class="modal-layer" role="presentation"><div class="modal-panel ' + (opts.className || "") + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.label || "对话框") + '">' +
      (opts.noClose ? "" : '<button type="button" class="modal-close" data-modal-close aria-label="关闭">' + icon("x") + '</button>') + html + '</div></div>';
    root.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    runtime.modal = { kind: opts.kind || "generic" };
    requestAnimationFrame(function () { const layer = root.querySelector(".modal-layer"); if (layer) layer.classList.add("is-visible"); });
  }

  function disposeModal() {
    const root = document.getElementById("modalRoot");
    const video = root.querySelector("video");
    if (video) { try { video.pause(); } catch (err) { /* noop */ } }
    root.innerHTML = "";
    root.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    runtime.modal = null;
  }

  function closeModal(opts) {
    opts = opts || {};
    if (!runtime.modal) return;
    const wasKind = runtime.modal.kind;
    disposeModal();
    if (lastFocusBeforeModal && document.contains(lastFocusBeforeModal)) { try { lastFocusBeforeModal.focus({ preventScroll: true }); } catch (err) { /* noop */ } }
    const r = parseRoute();
    if (!opts.fromHash && r.name === "videos" && r.param) { location.hash = "#/videos"; return; }
    if ((opts.refresh || runtime.videoDirty) && wasKind !== "palette") { runtime.videoDirty = false; render({ keepScroll: true }); }
    else if (wasKind === "palette" && opts.refresh) render({ keepScroll: true });
  }

  function openVideoModal(index) {
    index = Number(index);
    const v = VIDEOS[index]; if (!v) return;
    const chn = Number(String(v.ch).replace(/\D/g, ""));
    const c = chapter(chn);
    const watched = state.videoWatched.includes(index);
    const html = '<div class="video-modal">' +
      '<div class="video-modal-media"><video id="modalVideo" controls playsinline preload="metadata" poster="' + esc(v.poster) + '"><source src="' + esc(v.src) + '" type="video/mp4"></video></div>' +
      '<aside class="video-modal-info"><span class="eyebrow">AI VIDEO <span class="sep"></span> ' + esc(v.ch) + ' <span class="sep"></span> ' + esc(v.d) + '</span><h2>' + esc(v.t) + '</h2><p class="video-modal-desc">' + esc(v.desc) + '</p>' +
        '<div class="video-modal-status" id="modalWatched">' + (watched ? icon("circle-check") + "已观看" : icon("circle-play") + "尚未观看") + '</div>' +
        (c ? '<div class="video-modal-points"><span class="eyebrow">WATCH FOR</span><ul>' + c.points.slice(0, 3).map(function (p) { return '<li><b>' + esc(p[0]) + '</b><span>' + esc(p[1]) + '</span></li>'; }).join("") + '</ul></div>' : "") +
        '<div class="video-modal-actions"><a class="btn btn-primary" href="#/learn/' + chn + '">' + icon("book-open") + ' 阅读第 ' + chn + ' 章</a><button type="button" class="btn btn-ghost" data-ask="' + esc("我刚看完「" + v.t + "」这支视频，请帮我用三句话总结它，并指出一个容易混淆的地方。") + '" data-ask-chapter="' + chn + '">' + icon("sparkles") + ' 问小智</button></div>' +
        '<div class="video-modal-foot">' + icon("info") + '<span>看完后会自动记录到学习档案。若你跳到了结尾，也会被识别为已观看。</span></div>' +
      '</aside></div>';
    openModal(html, { kind: "video", className: "video-modal-panel", label: "视频播放：" + v.t });
    const video = document.getElementById("modalVideo");
    if (video) {
      video.addEventListener("ended", function () { markVideoWatched(index); });
      video.play().catch(function () { /* 浏览器不允许自动播放时，用户可手动点击 */ });
    }
  }

  function markVideoWatched(index) {
    const v = VIDEOS[index]; if (!v) return;
    const first = !state.videoWatched.includes(index);
    if (first) {
      state.videoWatched.push(index);
      addActivity({ videos: 1 }, false);
      const chn = Number(String(v.ch).replace(/\D/g, ""));
      pushRecent("video", index, "看完 AI 视频「" + v.t + "」");
      saveState(); updateSidebar(); runtime.videoDirty = true;
      const badge = document.getElementById("modalWatched");
      if (badge) { badge.classList.add("is-watched"); badge.innerHTML = icon("circle-check") + "已观看"; }
      U.toast("已记录：" + (chn ? "第 " + chn + " 章" : "") + " AI 视频看完。", "success");
    }
  }

  function openSettings(focusAi) {
    const ai = state.settings.ai || {};
    const goal = Number(state.settings.dailyGoal) || 60;
    const goalOptions = [30, 60, 90, 120].map(function (g) { return '<option value="' + g + '"' + (goal === g ? " selected" : "") + '>' + g + ' 分钟 / 天</option>'; }).join("");
    const themeNow = themePreference();
    const themeOptions = [["auto", "自动 · 跟随系统时间"], ["light", "浅色 · 蓝白"], ["dark", "深色 · 蓝黑"]].map(function (t) { return '<option value="' + t[0] + '"' + (themeNow === t[0] ? " selected" : "") + '>' + t[1] + '</option>'; }).join("");
    const html = '<form id="settingsForm" class="settings-form" autocomplete="off">' +
      '<div class="settings-head"><span class="eyebrow">PREFERENCES</span><h2>学习设置</h2><p>调整你的学习节奏与助教模式。设置只保存在当前浏览器。</p></div>' +
      '<div class="settings-grid"><div class="settings-col">' +
        '<section class="settings-section"><h3>' + icon("graduation-cap") + ' 学习档案</h3><label class="field"><span>怎么称呼你？</span><input id="settingName" type="text" maxlength="16" value="' + esc(state.settings.name || "学习者") + '" placeholder="学习者"></label><label class="field"><span>外观主题</span><select id="settingTheme">' + themeOptions + '</select></label><p class="field-hint">自动模式跟随本机系统时间：06:00–18:00 浅色，18:00–次日 06:00 深色。</p><label class="field"><span>每日学习目标</span><select id="settingGoal">' + goalOptions + '</select></label><p class="field-hint">目标会显示在总览页的「今日专注」里，用来提示当天的节奏。</p></section>' +
        '<section class="settings-section"><h3>' + icon("sparkles") + ' AI 模型增强 <em>可选</em></h3><p class="settings-desc">默认使用内置的本地课程知识引擎，离线也能回答。填入任意 OpenAI 兼容的接口后，回答会交给你的模型生成；调用失败时会自动回退到本地知识库。</p>' +
          '<div class="ai-status-line' + (aiConfigured() ? " is-on" : "") + '"><i></i>' + (aiConfigured() ? "已配置模型增强 · " + esc(ai.model) : "当前使用本地知识引擎") + '</div>' +
          '<label class="field"><span>接口地址</span><input id="settingEndpoint" type="url" value="' + esc(ai.endpoint || "") + '" placeholder="https://api.deepseek.com/v1"></label>' +
          '<div class="field-row"><label class="field"><span>模型名称</span><input id="settingModel" type="text" value="' + esc(ai.model || "") + '" placeholder="deepseek-chat"></label><label class="field"><span>API Key</span><input id="settingKey" type="password" value="' + esc(ai.apiKey || "") + '" placeholder="sk-..." autocomplete="new-password"></label></div>' +
          '<p class="field-hint warning">密钥只写入本机 localStorage，不会上传到本站服务器；请勿在公用电脑保存。</p><button type="button" class="text-link" data-clear-ai>清空模型配置</button></section>' +
      '</div><div class="settings-col">' +
        '<section class="settings-section data-section"><h3>' + icon("shield") + ' 我的数据</h3><p class="settings-desc">学习进度、练习、对话与笔记全部保存在浏览器的 localStorage 中。换设备或清理浏览器数据后不会自动同步。</p><div class="data-actions"><button type="button" class="btn btn-ghost" data-export-data>' + icon("download") + ' 导出学习数据</button><button type="button" class="btn btn-danger-ghost" data-reset-data>' + icon("trash") + ' 清空全部数据</button></div><p class="field-hint">导出文件不会包含 API Key。</p></section>' +
        '<section class="settings-section about-section"><h3>' + icon("info") + ' 关于本平台</h3><p class="settings-desc">「数智课堂」是一个围绕《大数据技术原理与应用》课程构建的学习平台。13 章文本、6 支 AI 视频与课程资料由课程资源页提供；78 道习题与学情评估为本平台补充。</p><p class="field-hint">教材依据：林子雨《大数据技术原理与应用（第 3 版）》</p></section>' +
      '</div></div>' +
      '<div class="settings-footer"><button type="button" class="btn btn-ghost" data-modal-close>取消</button><button type="submit" class="btn btn-primary">保存设置 ' + icon("check") + '</button></div></form>';
    openModal(html, { kind: "settings", className: "settings-modal-panel", label: "学习设置" });
    setTimeout(function () { const id = focusAi ? "settingEndpoint" : "settingName"; const el = document.getElementById(id); if (el) { el.focus(); if (focusAi) el.scrollIntoView({ block: "center" }); } }, 80);
  }

  function saveSettingsFromForm() {
    const name = (document.getElementById("settingName").value || "").trim().slice(0, 16) || "学习者";
    const goal = Number(document.getElementById("settingGoal").value) || 60;
    const theme = document.getElementById("settingTheme").value;
    const endpoint = (document.getElementById("settingEndpoint").value || "").trim();
    const model = (document.getElementById("settingModel").value || "").trim();
    const key = (document.getElementById("settingKey").value || "").trim();
    if ((endpoint || model || key) && !(endpoint && model && key)) { U.toast("模型增强需要同时填写接口地址、模型名称和 API Key。", "danger"); return; }
    if (endpoint && !/^https?:\/\//i.test(endpoint)) { U.toast("接口地址需要以 http:// 或 https:// 开头。", "danger"); return; }
    state.settings.name = name; state.settings.dailyGoal = goal; state.settings.theme = theme === "light" || theme === "dark" ? theme : "auto";
    state.settings.ai = { endpoint: endpoint, model: model, apiKey: key };
    saveState(); applyTheme(); updateSidebar(); closeModal({ refresh: true });
    U.toast("设置已保存。", "success");
  }

  function resetAllData() {
    if (!window.confirm("确定清空全部学习数据吗？这会删除已读章节、练习记录、错题、笔记与对话，且无法恢复。")) return;
    localStorage.removeItem(STORAGE_KEY);
    state = defaultState();
    runtime.quiz = null; runtime.chatSending = false; runtime.pendingChat = null; runtime.learnStage = "all";
    disposeModal();
    if (location.hash === "#/home") render(); else location.hash = "#/home";
    U.toast("学习数据已清空。", "success");
  }

  function exportData() {
    const copy = JSON.parse(JSON.stringify(state));
    if (copy.settings && copy.settings.ai) copy.settings.ai.apiKey = "";
    const payload = { exportedAt: new Date().toISOString(), platform: "数智课堂 · 大数据技术原理与应用", version: 1, data: copy };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "数智课堂-学习档案-" + dayKey() + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 500);
    U.toast("学习档案已导出（不含 API Key）。", "success");
  }

  function quickSearchItems() {
    return [
      { kind: "link", group: "快速前往", title: "教材精读", meta: "13 章课程文本", href: "#/learn", icon: "book-open" },
      { kind: "link", group: "快速前往", title: "AI 视频课", meta: "6 支章节讲解视频", href: "#/videos", icon: "play-circle" },
      { kind: "link", group: "快速前往", title: "AI 学习助教", meta: "问概念、要计划、随堂出题", href: "#/tutor", icon: "sparkles" },
      { kind: "link", group: "快速前往", title: "习题训练", meta: "78 道题 · 错题本", href: "#/practice", icon: "list-checks" },
      { kind: "link", group: "快速前往", title: "学情评估", meta: "看掌握度与能力雷达", href: "#/assessment", icon: "chart" }
    ];
  }

  function searchContent(raw) {
    const q = normText(raw); if (!q) return [];
    const items = [];
    CH.forEach(function (c) {
      const titleHay = normText(c.title + " " + c.en);
      const bodyHay = normText([c.brief, c.stage, c.points.map(function (p) { return p.join(" "); }).join(" "), c.concepts.map(function (p) { return p.join(" "); }).join(" ")].join(" "));
      if (titleHay.indexOf(q) >= 0) items.push({ kind: "link", group: "教材章节", title: c.title, meta: "第 " + c.id + " 章 · " + c.en, href: "#/learn/" + c.id, icon: "book-open", score: 100 });
      else if (bodyHay.indexOf(q) >= 0) items.push({ kind: "link", group: "教材章节", title: c.title, meta: "第 " + c.id + " 章 · 命中章节内容", href: "#/learn/" + c.id, icon: "book-open", score: 70 });
      (c.concepts || []).forEach(function (p) {
        if (normText(p[0] + " " + p[1]).indexOf(q) >= 0) items.push({ kind: "link", group: "关键概念", title: p[0], meta: "第 " + c.id + " 章 · " + c.title, href: "#/learn/" + c.id, icon: "sparkles", score: 90 });
      });
    });
    VIDEOS.forEach(function (v, i) {
      if (normText(v.t + " " + v.desc + " " + v.ch).indexOf(q) >= 0) items.push({ kind: "video", group: "AI 视频", title: v.t, meta: v.ch + " · " + v.d + " · " + v.desc, video: i, icon: "play-circle", score: 85 });
    });
    Q.forEach(function (qitem) {
      if (normText(qitem.stem + " " + (qitem.options || []).join(" ") + " " + (qitem.reference || "")).indexOf(q) >= 0) items.push({ kind: "question", group: "课程习题", title: qitem.stem, meta: "第 " + qitem.chapter + " 章 · " + TYPE_LABEL[qitem.type] + " · " + qitem.level, question: qitem.id, icon: "list-checks", score: 65 });
    });
    return items.sort(function (a, b) { return b.score - a.score; }).slice(0, 16);
  }

  function paletteItemHtml(it) {
    const inner = '<span class="palette-item-icon">' + icon(it.icon) + '</span><span class="palette-item-body"><b>' + esc(it.title) + '</b><small>' + esc(it.meta) + '</small></span><span class="palette-item-arrow">' + icon("arrow-up-right") + '</span>';
    if (it.kind === "link") return '<a class="palette-item" href="' + it.href + '">' + inner + '</a>';
    if (it.kind === "video") return '<button type="button" class="palette-item" data-open-video="' + it.video + '">' + inner + '</button>';
    return '<button type="button" class="palette-item" data-search-question="' + it.question + '">' + inner + '</button>';
  }

  function renderPaletteResults(raw) {
    const box = document.getElementById("paletteResults");
    if (!box) return;
    const query = String(raw || "").trim();
    const items = query ? searchContent(query) : quickSearchItems();
    if (!items.length) {
      box.innerHTML = '<div class="palette-empty"><span>' + icon("search") + '</span><b>没有找到「' + esc(query) + '」</b><p>试试一个章节名、关键概念或题型，例如「HDFS」「CAP」「Spark」。</p></div>';
      return;
    }
    const groups = [];
    items.forEach(function (it) { if (!groups.includes(it.group)) groups.push(it.group); });
    box.innerHTML = groups.map(function (g) {
      return '<div class="palette-group"><span class="palette-group-title">' + esc(g) + '</span>' + items.filter(function (it) { return it.group === g; }).map(paletteItemHtml).join("") + '</div>';
    }).join("");
    if (!query) box.insertAdjacentHTML("beforeend", '<div class="palette-suggest"><span class="palette-group-title">热门搜索</span><div>' + ["HDFS", "CAP", "Spark", "Shuffle", "可视化"].map(function (x) { return '<button type="button" data-palette-fill="' + x + '">' + x + '</button>'; }).join("") + '</div></div>');
  }

  function openPalette() {
    const html = '<div class="palette-wrap"><div class="palette-input-wrap">' + icon("search") + '<input id="paletteInput" type="search" placeholder="搜索章节、概念、视频或题目…" autocomplete="off" spellcheck="false"><button type="button" class="palette-esc" data-modal-close aria-label="关闭搜索">ESC</button></div><div id="paletteResults" class="palette-results"></div><div class="palette-footer"><span><kbd>↑</kbd><kbd>↓</kbd> 浏览 <kbd>Enter</kbd> 打开</span><span>覆盖 13 章教材 · 6 支视频 · 78 道习题</span></div></div>';
    openModal(html, { kind: "palette", className: "palette-panel", label: "搜索课程内容", noClose: true });
    renderPaletteResults("");
    setTimeout(function () { const input = document.getElementById("paletteInput"); if (input) input.focus(); }, 30);
  }

  /* ---------------- 全局事件 ---------------- */

  function closestEl(target, selector) {
    return target && target.closest ? target.closest(selector) : null;
  }

  function toggleSidebar(open) {
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebarBackdrop");
    const shouldOpen = typeof open === "boolean" ? open : !sidebar.classList.contains("is-open");
    sidebar.classList.toggle("is-open", shouldOpen);
    backdrop.classList.toggle("is-open", shouldOpen);
    document.body.classList.toggle("nav-open", shouldOpen);
  }

  function bindEvents() {
    document.getElementById("menuToggle").addEventListener("click", function () { toggleSidebar(); });
    document.getElementById("sidebarBackdrop").addEventListener("click", function () { toggleSidebar(false); });

    document.addEventListener("click", function (ev) {
      const el = ev.target instanceof Element ? ev.target : null; if (!el) return;
      if (el.id === "searchTrigger" || el.closest("#searchTrigger")) { ev.preventDefault(); openPalette(); return; }
      if (el.id === "themeToggle" || el.closest("#themeToggle")) { ev.preventDefault(); toggleTheme(); return; }
      if (el.classList.contains("modal-layer")) { closeModal({ refresh: runtime.videoDirty }); return; }
      const modalClose = closestEl(el, "[data-modal-close]"); if (modalClose) { ev.preventDefault(); closeModal({ refresh: runtime.videoDirty }); return; }
      const modalLink = closestEl(el, ".modal-layer a[href^='#/']");
      if (modalLink) { ev.preventDefault(); const href = modalLink.getAttribute("href"); disposeModal(); if (location.hash === href) render(); else location.hash = href; return; }
      const closeSidebar = closestEl(el, "[data-close-sidebar]"); if (closeSidebar) { toggleSidebar(false); return; }

      const openVideo = closestEl(el, "[data-open-video]"); if (openVideo) { ev.preventDefault(); openVideoModal(Number(openVideo.dataset.openVideo)); return; }
      const openSettingsBtn = closestEl(el, "[data-settings-ai]"); if (openSettingsBtn) { openSettings(true); return; }
      const openSet = closestEl(el, "[data-open-settings]"); if (openSet) { openSettings(false); return; }

      const ask = closestEl(el, "[data-ask]");
      if (ask) {
        ev.preventDefault();
        const promptText = ask.dataset.ask || "";
        const ctx = ask.dataset.askChapter ? Number(ask.dataset.askChapter) : null;
        if (runtime.modal) disposeModal();
        if (parseRoute().name === "tutor") sendChat(promptText, ctx);
        else { runtime.pendingChat = { prompt: promptText, chapterContext: ctx }; location.hash = "#/tutor"; }
        return;
      }
      const promptBtn = closestEl(el, "[data-prompt]");
      if (promptBtn) {
        ev.preventDefault();
        const promptText = promptBtn.dataset.prompt || "";
        if (parseRoute().name === "tutor") sendChat(promptText);
        else { runtime.pendingChat = { prompt: promptText, chapterContext: null }; location.hash = "#/tutor"; }
        return;
      }

      const toggleChapterBtn = closestEl(el, "[data-toggle-chapter]"); if (toggleChapterBtn) { toggleChapter(Number(toggleChapterBtn.dataset.toggleChapter)); return; }
      const chapterQuiz = closestEl(el, "[data-start-chapter-quiz]"); if (chapterQuiz) { startChapterQuiz(Number(chapterQuiz.dataset.startChapterQuiz)); return; }
      if (closestEl(el, "[data-start-random-quiz]")) { startRandomQuiz(); return; }
      if (closestEl(el, "[data-start-wrong-quiz]")) { startWrongQuiz(); return; }
      if (closestEl(el, "[data-resume-quiz]")) { if (runtime.quiz && !runtime.quiz.finished) { if (location.hash === "#/practice/session") render(); else location.hash = "#/practice/session"; } return; }
      const filter = closestEl(el, "[data-filter-stage]"); if (filter) { runtime.learnStage = filter.dataset.filterStage; document.querySelectorAll("[data-filter-stage]").forEach(function (b) { b.classList.toggle("is-active", b === filter); b.setAttribute("aria-selected", b === filter); }); filterLearnCards(); return; }
      if (closestEl(el, "[data-clear-learn-filter]")) { runtime.learnStage = "all"; const si = document.getElementById("learnSearch"); if (si) si.value = ""; document.querySelectorAll("[data-filter-stage]").forEach(function (b) { const on = b.dataset.filterStage === "all"; b.classList.toggle("is-active", on); b.setAttribute("aria-selected", on); }); filterLearnCards(); return; }

      const quizJump = closestEl(el, "[data-quiz-jump]"); if (quizJump) { jumpToQuizIndex(quizJump.dataset.quizJump); return; }
      const quizOption = closestEl(el, "[data-quiz-option]"); if (quizOption) { if (!quizOption.disabled) selectQuizOption(Number(quizOption.dataset.quizOption)); return; }
      if (closestEl(el, "[data-quiz-submit]")) { if (!closestEl(el, "[data-quiz-submit]").disabled) submitQuizAnswer(); return; }
      if (closestEl(el, "[data-quiz-next]")) { nextQuizQuestion(); return; }
      const exitQuiz = closestEl(el, "[data-quiz-exit]"); if (exitQuiz) { exitCurrentQuiz(); return; }
      if (closestEl(el, "[data-quiz-restart]")) { restartCurrentQuiz(); return; }
      if (closestEl(el, "[data-quiz-back]")) { runtime.quiz = null; if (location.hash === "#/practice") render(); else location.hash = "#/practice"; return; }
      if (closestEl(el, "[data-quiz-wrong]")) { retryWrongFromCurrentQuiz(); return; }

      const labBtn = closestEl(el, "[data-toggle-lab]"); if (labBtn) { const i = Number(labBtn.dataset.toggleLab); const at = state.labDone.indexOf(i); if (at >= 0) state.labDone.splice(at, 1); else { state.labDone.push(i); pushRecent("lab", i, "完成实验「" + D.LABS[i].t + "」"); } saveState(); updateSidebar(); U.toast(at >= 0 ? "已取消该实验的完成标记。" : "实验已标记完成。", at >= 0 ? "info" : "success"); refreshKeepScroll(); return; }
      if (closestEl(el, "[data-tutor-clear]")) { if (window.confirm("确定清空当前对话吗？")) { state.chat.messages = []; saveState(); renderChatThread(true); const input = document.getElementById("chatInput"); if (input) input.focus(); U.toast("对话已清空。"); } return; }
      if (closestEl(el, "[data-export-data]")) { exportData(); return; }
      if (closestEl(el, "[data-reset-data]")) { resetAllData(); return; }
      if (closestEl(el, "[data-clear-ai]")) { ["settingEndpoint", "settingModel", "settingKey"].forEach(function (id) { const inp = document.getElementById(id); if (inp) inp.value = ""; }); U.toast("输入已清空，点击「保存设置」后生效。"); return; }
      const searchQuestion = closestEl(el, "[data-search-question]"); if (searchQuestion) { disposeModal(); startSingleQuestion(searchQuestion.dataset.searchQuestion); return; }
      const paletteFill = closestEl(el, "[data-palette-fill]"); if (paletteFill) { const pi = document.getElementById("paletteInput"); if (pi) { pi.value = paletteFill.dataset.paletteFill; pi.focus(); renderPaletteResults(pi.value); } return; }
    });

    document.addEventListener("input", function (ev) {
      const el = ev.target;
      if (el.id === "learnSearch") { filterLearnCards(); return; }
      if (el.id === "chapterFilter") { filterRail(); return; }
      if (el.id === "chapterNote") { const id = el.dataset.chapterNote; state.notes[id] = el.value; saveState(); const st = document.getElementById("noteStatus"); if (st) st.textContent = "已自动保存 · " + new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }); return; }
      if (el.id === "shortAnswer") { const q = currentQuestion(); if (q) { currentAnswer(q).value = el.value; const btn = document.querySelector("[data-quiz-submit]"); if (btn && !el.disabled) btn.disabled = !el.value.trim(); } return; }
      if (el.id === "chatInput") { updateSendState(); return; }
      if (el.id === "paletteInput") { renderPaletteResults(el.value); return; }
    });

    document.addEventListener("change", function (ev) {
      const el = ev.target;
      if (el.id === "tutorContext") {
        state.chat.context = el.value === "auto" ? "auto" : Number(el.value); saveState();
        const label = el.value === "auto" ? "自动识别章节" : "第 " + el.value + " 章「" + chapter(el.value).title + "」";
        U.toast("回答范围已切换为：" + label);
        const input = document.getElementById("chatInput"); if (input) input.focus();
      }
    });

    document.addEventListener("submit", function (ev) {
      if (ev.target.id === "chatForm") { ev.preventDefault(); const input = document.getElementById("chatInput"); if (input) sendChat(input.value); return; }
      if (ev.target.id === "settingsForm") { ev.preventDefault(); saveSettingsFromForm(); return; }
    });

    document.addEventListener("keydown", function (ev) {
      const el = ev.target;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") { ev.preventDefault(); if (runtime.modal && runtime.modal.kind !== "palette") disposeModal(); openPalette(); return; }
      if (ev.key === "Escape") {
        if (runtime.modal) { ev.preventDefault(); closeModal({ refresh: runtime.videoDirty }); return; }
        if (document.getElementById("sidebar").classList.contains("is-open")) toggleSidebar(false);
        return;
      }
      if (ev.key === "/" && !typing && !runtime.modal && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); openPalette(); return; }
      if (el && el.id === "chatInput" && ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); sendChat(el.value); return; }
      if (el && el.id === "paletteInput" && ev.key === "Enter") { ev.preventDefault(); const first = document.querySelector("#paletteResults .palette-item"); if (first) first.click(); return; }
      if (el && el.id === "paletteInput" && ev.key === "ArrowDown") { ev.preventDefault(); const first = document.querySelector("#paletteResults .palette-item"); if (first) first.focus(); return; }
    });

    window.addEventListener("hashchange", function () {
      if (runtime.modal) disposeModal();
      runtime.videoDirty = false;
      render();
    });
  }

  function exitCurrentQuiz() {
    if (!runtime.quiz) { location.hash = "#/practice"; return; }
    const answered = Object.keys(runtime.quiz.answers).some(function (id) { const a = runtime.quiz.answers[id]; return a && (a.submitted || (a.value !== null && a.value !== "")); });
    if (answered && !window.confirm("当前练习还没有完成，离开会保留在「待继续」中。确定暂时离开吗？")) return;
    location.hash = "#/practice";
  }
  function restartCurrentQuiz() {
    const old = runtime.quiz; if (!old) return;
    startQuiz(old.questions.slice(), { mode: old.mode, title: old.title, subtitle: old.subtitle, chapterId: old.chapterId, source: old.source });
  }
  function retryWrongFromCurrentQuiz() {
    const old = runtime.quiz; if (!old) return;
    const wrongIds = old.questions.filter(function (id) { const a = old.answers[id]; return a && a.result && !a.result.correct; });
    if (!wrongIds.length) { U.toast("这组题没有错题，换一组随机测验挑战一下。", "success"); return; }
    startQuiz(wrongIds, { mode: "practice", title: "本次错题 · " + wrongIds.length + " 题", subtitle: "只练刚刚做错的题", chapterId: old.chapterId, source: "wrong" });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
