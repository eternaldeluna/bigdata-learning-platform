/* 小智 · 课程智能体：本地知识引擎 + 可选 OpenAI 兼容模型增强 */
(function () {
  "use strict";

  const D = window.COURSE_DATA;
  const Q = window.QUESTION_BANK;
  const K = window.LEARNING_CONTENT;
  const CH = D.CHAPTERS;

  const ALIASES = {
    1: [["大数据", 5], ["4v", 8], ["信息化", 4], ["计算模式", 5], ["思维", 3], ["volume", 3]],
    2: [["hadoop", 7], ["生态", 2], ["yarn", 5], ["sqoop", 5], ["flume", 5], ["oozie", 4], ["zookeeper", 4]],
    3: [["hdfs", 8], ["namenode", 8], ["datanode", 8], ["secondarynamenode", 8], ["副本", 5], ["机架", 4], ["数据块", 5], ["block", 4]],
    4: [["hbase", 8], ["行键", 6], ["列族", 6], ["region", 5], ["lsm", 5], ["memstore", 5], ["hfile", 5]],
    5: [["nosql", 8], ["cap", 7], ["base", 3], ["mongodb", 6], ["redis", 6], ["neo4j", 6], ["文档数据库", 5], ["图数据库", 5]],
    6: [["云数据库", 8], ["rds", 4], ["polardb", 5], ["oceanbase", 5], ["ump", 6], ["多租户", 4], ["读写分离", 4]],
    7: [["mapreduce", 8], ["wordcount", 7], ["shuffle", 5], ["combiner", 6], ["partitioner", 6], ["数据本地性", 5]],
    8: [["hive", 8], ["metastore", 7], ["分区表", 5], ["分桶", 5], ["数据仓库", 5], ["hiveql", 7], ["内表", 3], ["外表", 3]],
    9: [["spark", 8], ["rdd", 7], ["dataframe", 7], ["dag", 5], ["宽依赖", 6], ["窄依赖", 6], ["executor", 5], ["stage", 5], ["血缘", 4]],
    10: [["流计算", 8], ["kafka", 6], ["flink", 8], ["storm", 6], ["水位线", 7], ["watermark", 6], ["背压", 5], ["事件时间", 6], ["exactly", 4]],
    11: [["图计算", 8], ["bsp", 7], ["pregel", 7], ["pagerank", 7], ["graphx", 6], ["graphframe", 6], ["超步", 6], ["超级节点", 5], ["幂律", 5]],
    12: [["可视化", 8], ["echarts", 5], ["tableau", 4], ["powerbi", 4], ["图表", 5], ["饼图", 5], ["折线图", 5], ["柱状图", 5], ["视觉", 4]],
    13: [["数据中台", 8], ["城市大脑", 8], ["数据要素", 6], ["隐私计算", 7], ["联邦学习", 6], ["产业", 4], ["行业", 3], ["应用与生态", 7]]
  };

  const COMPARISON_CHAPTERS = [
    [3, 4], [7, 9], [8, 7], [10, 7], [5, 5], [3, 3], [9, 9]
  ];

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[\s，。？！、；：""''「」『』（）()《》〈〉【】\[\]\-—_/\\.,!?;:'"|]+/g, "");
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function chapterById(id) {
    return CH.find(function (c) { return c.id === Number(id); });
  }

  function videoIndexForChapter(id) {
    return D.VIDEOS.findIndex(function (v) {
      return Number(String(v.ch).replace(/\D/g, "")) === Number(id);
    });
  }

  function chapterSource(id) {
    const c = chapterById(id);
    return c ? { type: "chapter", chapter: c.id, label: "第 " + c.id + " 章 · " + c.title } : null;
  }

  function videoSource(i) {
    const v = D.VIDEOS[i];
    return v ? { type: "video", video: i, label: "AI 视频 · " + v.t } : null;
  }

  function compactSources(list) {
    const seen = new Set();
    return list.filter(Boolean).filter(function (s) {
      const key = s.type + "-" + (s.chapter || s.video);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function chapterScore(ch, compact) {
    let score = 0;
    if (compact.includes(norm(ch.title))) score += 12;
    if (compact.includes(norm(ch.en))) score += 7;
    (ALIASES[ch.id] || []).forEach(function (pair) {
      if (compact.includes(norm(pair[0]))) score += pair[1];
    });
    (ch.concepts || []).forEach(function (c) {
      const name = norm(c[0]);
      if (name.length >= 3 && compact.includes(name)) score += 4;
    });
    (ch.points || []).forEach(function (p) {
      const t = norm(p[0]);
      if (t.length >= 4 && compact.includes(t)) score += 3;
    });
    return score;
  }

  function findChapter(question, preferred) {
    const compact = norm(question);
    const raw = String(question || "");
    const arabic = raw.match(/第\s*(\d{1,2})\s*章/) || raw.match(/chapter\s*(\d{1,2})/i);
    if (arabic && chapterById(arabic[1])) return chapterById(arabic[1]);
    const cnRef = raw.match(/第\s*([一二三四五六七八九十]{1,3})\s*章/);
    if (cnRef) {
      const digits = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
      let n = 0;
      if (cnRef[1].includes("十")) {
        const parts = cnRef[1].split("十");
        n = (parts[0] ? digits[parts[0]] || 0 : 1) * 10 + (parts[1] ? digits[parts[1]] || 0 : 0);
      } else n = digits[cnRef[1]] || 0;
      if (chapterById(n)) return chapterById(n);
    }
    let best = null;
    let bestScore = 0;
    CH.forEach(function (ch) {
      let s = chapterScore(ch, compact);
      if (preferred && Number(preferred) === ch.id) s += 5;
      if (s > bestScore) { best = ch; bestScore = s; }
    });
    if (!best && preferred) return chapterById(preferred) || null;
    return bestScore >= 2 ? best : (preferred ? chapterById(preferred) : null);
  }

  function findComparison(compact) {
    for (let i = 0; i < K.comparisons.length; i++) {
      const c = K.comparisons[i];
      const a = c.a.aliases.some(function (x) { return compact.includes(norm(x)); });
      const b = c.b.aliases.some(function (x) { return compact.includes(norm(x)); });
      if (a && b) return { data: c, index: i, aMatched: a, bMatched: b };
    }
    return null;
  }

  function findConcept(question, chapter) {
    const compact = norm(question);
    const source = String(question || "").toLowerCase();
    function containsPhrase(phrase) {
      if (!phrase) return false;
      if (/^[a-z0-9.+#-]+$/.test(phrase)) {
        let from = 0;
        while (from <= source.length) {
          const at = source.indexOf(phrase, from);
          if (at < 0) return false;
          const before = source.charAt(at - 1);
          const after = source.charAt(at + phrase.length);
          if (!(before && /[a-z0-9]/.test(before)) && !(after && /[a-z0-9]/.test(after))) return true;
          from = at + 1;
        }
        return false;
      }
      return compact.includes(phrase);
    }
    let candidates = [];
    CH.forEach(function (ch) {
      (ch.concepts || []).forEach(function (c) {
        const full = norm(c[0]);
        const short = norm(c[0].replace(/（[^）]*）/g, "").replace(/\([^)]*\)/g, ""));
        const aliases = [full, short, norm(c[0].replace(/[（(].*$/, ""))].filter(function (x) { return x.length >= 2; });
        aliases.forEach(function (a) {
          if (containsPhrase(a) && a.length >= 2) {
            candidates.push({ ch: ch.id, name: c[0], desc: c[1], score: a.length + (chapter && chapter.id === ch.id ? 5 : 0) });
          }
        });
      });
    });
    candidates.sort(function (a, b) { return b.score - a.score; });
    return candidates[0] || null;
  }

  function focusTokens(question) {
    const compact = norm(String(question || "").replace(/(请|帮我|讲解|解释|一下|是什么|什么是|怎么|如何|为什么|有哪些|哪些|的区别|区别|对比|介绍|梳理|总结|给我|生成|一份|一个|课程|教材|学习|掌握|理解|讲讲|说说)/g, " "));
    const tokens = new Set();
    (compact.match(/[a-z0-9]{2,}/g) || []).forEach(function (t) { tokens.add(t); });
    const chinese = compact.replace(/[a-z0-9]+/g, "");
    for (let i = 0; i < chinese.length - 1; i++) {
      const b = chinese.slice(i, i + 2);
      if (!/^(的|了|是|和|与|及|在|有|中|对|把|将|用|要|能|会|就|都|也|还|而|或)$/.test(b)) tokens.add(b);
    }
    return Array.from(tokens).slice(0, 28);
  }

  function matchedPoints(ch, question, limit) {
    const tokens = focusTokens(question);
    const rows = (ch.points || []).map(function (p, i) {
      const hay = norm(p[0] + p[1]);
      let s = 0;
      tokens.forEach(function (t) { if (hay.includes(t)) s += t.length >= 4 ? 2 : 1; });
      return { i: i, p: p, s: s };
    });
    rows.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
    const relevant = rows.filter(function (r) { return r.s >= 2; }).slice(0, limit || 4);
    return relevant.length ? relevant : rows.slice(0, limit || 4);
  }

  function firstStepText(ch) {
    const vid = videoIndexForChapter(ch.id);
    const steps = ["先读本章 " + ch.points.length + " 个核心知识点"];
    if (vid >= 0) steps.push("再看配套 AI 视频");
    steps.push("最后完成 " + Q.filter(function (q) { return q.chapter === ch.id; }).length + " 道随堂练习");
    return steps.join(" → ");
  }

  function chapterAnswer(ch, question) {
    const matched = matchedPoints(ch, question, 4);
    const vid = videoIndexForChapter(ch.id);
    const lines = [];
    lines.push("### 第 " + ch.id + " 章 · " + ch.title);
    lines.push("");
    lines.push("> " + ch.brief);
    lines.push("");
    lines.push("**这一章要解决什么**");
    lines.push("");
    lines.push(ch.intro);
    lines.push("");
    lines.push("**先抓住这几个重点**");
    lines.push("");
    matched.forEach(function (m, idx) {
      lines.push((idx + 1) + ". **" + m.p[0] + "**：" + m.p[1]);
    });
    lines.push("");
    lines.push("**关键概念**");
    lines.push("");
    (ch.concepts || []).slice(0, 4).forEach(function (c) {
      lines.push("- **" + c[0] + "**：" + c[1]);
    });
    lines.push("");
    lines.push("**建议的学习动作**：" + firstStepText(ch) + "。");
    if (vid >= 0) {
      lines.push("");
      lines.push("配有一支 " + D.VIDEOS[vid].d + " 的 AI 讲解视频，可以在「AI 视频课」中播放。");
    }
    return {
      text: lines.join("\n"),
      sources: compactSources([chapterSource(ch.id), vid >= 0 ? videoSource(vid) : null]),
      followups: ["用更通俗的话讲这一章", "给我出一道第 " + ch.id + " 章的题", "这一章的视频在哪看？"]
    };
  }

  function fourVAnswer() {
    return {
      text: [
        "### 4V：大数据的四个基本特征",
        "",
        "| 特征 | 含义 | 一个生活例子 |",
        "| --- | --- | --- |",
        "| **Volume（大量）** | 数据规模从 TB 走向 PB、EB 级 | 一座城市每天积累的海量交通卡口记录 |",
        "| **Velocity（高速）** | 数据产生快，处理也要快 | 外卖平台秒级更新订单和骑手位置 |",
        "| **Variety（多样）** | 结构化、半结构化、非结构化并存 | 电商同时有交易表、日志、图片和评价文本 |",
        "| **Value（价值密度低）** | 单条数据价值有限，整体挖掘价值高 | 单条浏览记录意义有限，聚合后能支撑推荐 |",
        "",
        "**再记一个常考补充**：4V 是 Volume、Velocity、Variety、Value；Veracity（真实性）常被称为第 5 个 V，但不属于课程所说的 4V。"
      ].join("\n"),
      sources: compactSources([chapterSource(1), videoSource(videoIndexForChapter(1))]),
      followups: ["大数据的三个思维转变是什么？", "大数据和云计算、物联网是什么关系？", "给我出一道第 1 章的题"]
    };
  }

  function conceptAnswer(c, ch) {
    const related = matchedPoints(ch, c.name, 2);
    const lines = [
      "### " + c.name,
      "",
      "**课程定义**：" + c.desc,
      "",
      "**放回本章理解**：它出现在第 " + ch.id + " 章「" + ch.title + "」。这一章的定位是——" + ch.brief
    ];
    if (related.length) {
      lines.push("");
      lines.push("**和它相连的知识点**");
      lines.push("");
      related.forEach(function (m) { lines.push("- **" + m.p[0] + "**：" + m.p[1]); });
    }
    const vid = videoIndexForChapter(ch.id);
    lines.push("");
    lines.push("**别只背定义**：试着回答「它解决什么问题、代价是什么、什么时候不该用它」，这样才算真正掌握。");
    return {
      text: lines.join("\n"),
      sources: compactSources([chapterSource(ch.id), vid >= 0 ? videoSource(vid) : null]),
      followups: ["举个例子说明 " + c.name, "给我出一道相关习题", "回到第 " + ch.id + " 章教材"]
    };
  }

  function comparisonAnswer(comp, index) {
    const c = comp.data;
    const lines = [
      "### " + c.title,
      "",
      c.intro,
      "",
      "| 维度 | " + c.a.name + " | " + c.b.name + " |",
      "| --- | --- | --- |"
    ];
    c.rows.forEach(function (r) {
      lines.push("| **" + r[0] + "** | " + r[1] + " | " + r[2] + " |");
    });
    lines.push("");
    lines.push("**一句话记忆**：先判断要解决的是「存什么、怎么算、还是怎么查」，再选技术，而不是只记产品名字。");
    const ids = COMPARISON_CHAPTERS[index] || [];
    const sources = ids.map(chapterSource);
    ids.forEach(function (id) {
      const vi = videoIndexForChapter(id);
      if (vi >= 0) sources.push(videoSource(vi));
    });
    const aChapter = findChapter(c.a.name);
    const bChapter = findChapter(c.b.name);
    return {
      text: lines.join("\n"),
      sources: compactSources(sources.concat([aChapter && chapterSource(aChapter.id), bChapter && chapterSource(bChapter.id)])),
      followups: ["给我出一道相关的题", "用更通俗的话解释", "这个知识点常怎么考？"],
      comparison: c.title
    };
  }

  function quizAnswer(q, requestedChapter) {
    const ch = chapterById(q.chapter);
    const letters = ["A", "B", "C", "D", "E", "F"];
    const lines = ["### 随堂一题 · 第 " + q.chapter + " 章", "", "**" + (q.type === "short" ? "简答题" : q.type === "judge" ? "判断题" : "单选题") + "**（" + q.level + "）", "", q.stem, ""];
    if (q.type === "short") {
      lines.push(":::solution");
      lines.push("**参考答案**：" + q.reference);
      lines.push("");
      lines.push("**评分提示**：" + q.analysis);
      lines.push(":::");
    } else {
      q.options.forEach(function (o, i) { lines.push("- **" + letters[i] + ".** " + o); });
      lines.push("");
      lines.push(":::solution");
      lines.push("**答案：" + letters[q.answer] + "**");
      lines.push("");
      lines.push("**解析**：" + q.analysis);
      lines.push(":::");
    }
    return {
      text: lines.join("\n"),
      sources: compactSources([chapterSource(q.chapter)]),
      followups: ["再出一道第 " + (requestedChapter || q.chapter) + " 章的题", "解释这道题的每个选项", "去习题训练做整套练习"]
    };
  }

  function accuracyForChapter(state, chapterId) {
    const stats = (state && state.quiz && state.quiz.questionStats) || {};
    let total = 0, right = 0;
    Q.filter(function (q) { return q.chapter === chapterId; }).forEach(function (q) {
      const s = stats[q.id];
      if (s) { total += s.attempts || 0; right += s.correct || 0; }
    });
    return total ? right / total : null;
  }

  function weakChapters(state) {
    const rows = CH.map(function (c) {
      return { id: c.id, title: c.title, accuracy: accuracyForChapter(state, c.id), done: !!((state && state.completed) || []).includes(c.id) };
    });
    return rows.filter(function (r) { return r.accuracy !== null; })
      .sort(function (a, b) { return a.accuracy - b.accuracy; });
  }

  function planAnswer(state) {
    const completed = (state && state.completed) || [];
    const stats = (state && state.quiz && state.quiz.questionStats) || {};
    let attempts = 0, correct = 0;
    Object.keys(stats).forEach(function (id) { attempts += stats[id].attempts || 0; correct += stats[id].correct || 0; });
    const next = CH.find(function (c) { return !completed.includes(c.id); }) || CH[0];
    const weak = weakChapters(state).filter(function (r) { return r.accuracy < 0.75; }).slice(0, 2);
    const goal = (state && state.settings && state.settings.dailyGoal) || 30;
    const phase = K.plans.find(function (p) { return p.focus.includes(next.id); }) || K.plans[0];
    const lines = [];
    lines.push("### 你的个性化学习路径");
    lines.push("");
    lines.push("我看到了你的学习档案：已读完 **" + completed.length + " / " + CH.length + "** 章，" + (attempts ? "累计作答 **" + attempts + "** 次，正确率 **" + Math.round(correct / attempts * 100) + "%**。" : "还没有作答记录。先读后练，才能得到更准确的评估。"));
    lines.push("");
    lines.push("**当前阶段**：" + phase.name + " — " + phase.desc);
    lines.push("");
    lines.push("**接下来这样做**");
    lines.push("");
    lines.push("1. **先拿下第 " + next.id + " 章「" + next.title + "」**：读教材，重点看「" + next.points[0][0] + "」和「" + next.points[1][0] + "」。");
    const vi = videoIndexForChapter(next.id);
    if (vi >= 0) lines.push("2. 打开 " + D.VIDEOS[vi].d + " 的 AI 视频「" + D.VIDEOS[vi].t + "」，用图像把流程串起来。");
    else lines.push("2. 用一张纸画出本章的概念关系，尝试不看书画出来。");
    lines.push((vi >= 0 ? "3" : "2") + ". 学完立刻做第 " + next.id + " 章的 6 道题，错题当天回看解析。");
    if (weak.length) {
      lines.push("");
      lines.push("**优先补强**：" + weak.map(function (w) { return "第 " + w.id + " 章「" + w.title + "」（正确率 " + Math.round(w.accuracy * 100) + "%）"; }).join("、") + "。先回看教材中的对应知识点，再做一次错题重练。");
    }
    lines.push("");
    lines.push("**每日 " + goal + " 分钟模板**：教材精读 " + Math.round(goal * 0.45) + " 分钟 → 视频/梳理 " + Math.round(goal * 0.2) + " 分钟 → 习题与订正 " + Math.round(goal * 0.35) + " 分钟。连续 7 天，比一次熬夜刷完更有效。");
    const sources = [chapterSource(next.id), vi >= 0 ? videoSource(vi) : null].concat(weak.map(function (w) { return chapterSource(w.id); }));
    return {
      text: lines.join("\n"),
      sources: compactSources(sources),
      followups: ["带我开始第 " + next.id + " 章", "给我出第 " + next.id + " 章的题", "我的学情评估在哪看？"]
    };
  }

  function videoAnswer(ch) {
    if (!ch) {
      return {
        text: "课程目前共有 **" + D.VIDEOS.length + " 支 AI 讲解视频**，覆盖第 1、2、3、7、8、9 章。告诉我你在学哪一章，我可以帮你选对应的视频。",
        sources: D.VIDEOS.map(function (_, i) { return videoSource(i); }),
        followups: ["第 3 章的视频讲什么？", "HDFS 和 HBase 有什么区别？", "帮我生成学习计划"]
      };
    }
    const i = videoIndexForChapter(ch.id);
    if (i < 0) {
      return {
        text: "第 " + ch.id + " 章「" + ch.title + "」暂时没有配套的 AI 视频。这一章可以先读教材的重点与概念，再去做第 " + ch.id + " 章的 6 道题。",
        sources: [chapterSource(ch.id)],
        followups: ["用通俗的话讲这一章", "给我出一道第 " + ch.id + " 章的题"]
      };
    }
    const v = D.VIDEOS[i];
    return {
      text: "### 第 " + ch.id + " 章配套视频\n\n**" + v.t + "** · " + v.d + "\n\n" + v.desc + "\n\n视频只有 " + v.d + "，建议看完后回到第 " + ch.id + " 章教材，把关键流程自己复述一遍。",
      sources: compactSources([videoSource(i), chapterSource(ch.id)]),
      followups: ["总结这一章的重点", "给我出一道这一章的题"]
    };
  }

  function metaAnswer() {
    return {
      text: [
        "我是 **小智**，这门课的 AI 学习助教。",
        "",
        "我主要做四件事：",
        "",
        "- **讲概念**：用课程里的话把 4V、CAP、RDD、水位线等知识点讲清楚。",
        "- **做对比**：如 HDFS 与 HBase、MapReduce 与 Spark、批处理与流计算。",
        "- **随堂出题**：从 78 道课程题中挑一道，附带解析。",
        "- **排学习计划**：结合你的阅读进度与答题正确率，给出下一步建议。",
        "",
        "我的默认回答来自本课程的教材文本与习题知识库，并会附上可以点开的章节或视频来源。"
      ].join("\n"),
      sources: [],
      followups: K.quickPrompts.slice(0, 4)
    };
  }

  function greetingAnswer() {
    return {
      text: "你好，我是小智。今天想从哪一章开始？可以直接问我一个概念，也可以说「帮我生成学习计划」。",
      sources: [],
      followups: K.quickPrompts.slice(0, 4)
    };
  }

  function fallbackAnswer(question) {
    const compact = norm(question);
    const ranked = CH.map(function (c) { return { ch: c, s: chapterScore(c, compact) }; })
      .filter(function (r) { return r.s > 0; })
      .sort(function (a, b) { return b.s - a.s; })
      .slice(0, 2);
    const lines = ["这个问题我还没有从课程知识库中找到足够明确的依据，**不想用猜测误导你**。", ""];
    if (ranked.length) {
      lines.push("它可能和下面的章节更相关，你可以换个问法，或者直接回到教材：");
      lines.push("");
      ranked.forEach(function (r) { lines.push("- 第 " + r.ch.id + " 章「" + r.ch.title + "」：" + r.ch.brief); });
    } else {
      lines.push("可以试着这样问我：");
      lines.push("");
      lines.push("- 「HDFS 和 HBase 有什么区别？」");
      lines.push("- 「用生活例子解释 4V 特征」");
      lines.push("- 「给我出一道 Spark 的题」");
    }
    lines.push("");
    lines.push("如果你需要的是课程之外的内容，我建议先核对教材或询问老师，不要把这里的回答当作唯一依据。");
    return {
      text: lines.join("\n"),
      sources: ranked.map(function (r) { return chapterSource(r.ch.id); }),
      followups: ranked.length ? ["讲一讲第 " + ranked[0].ch.id + " 章", "给我出一道相关的题"] : K.quickPrompts.slice(0, 3)
    };
  }

  function answerLocal(question, ctx) {
    ctx = ctx || {};
    const state = ctx.state || {};
    const q = String(question || "").trim();
    const compact = norm(q);
    if (!q) return greetingAnswer();
    if (/^(你好|您好|嗨|hi|hello|hey)[!！。.~～]*$/.test(compact) || /^(在吗|早上好|晚上好|下午好)/.test(compact)) return greetingAnswer();
    if (/(谢谢|感谢|多谢|thank)/.test(compact)) {
      return { text: "不客气。把刚才的内容用自己的话复述一遍，或者做一道题检验一下，会记得更牢。", sources: [], followups: ["给我出一道题", "继续学习路径规划"] };
    }
    if (/(你是谁|你是什么|能做什么|会什么|有什么功能|怎么用你|使用说明)/.test(compact)) return metaAnswer();
    if (/(学习计划|学习路线|怎么学|如何学|怎么规划|帮我规划|下一步学什么|学习安排|学习建议|安排今天|规划今天|学习任务)/.test(compact)) return planAnswer(state);
    if (/(出题|出一道|来一道|考考|测一测|做题|练习题|随堂测|小测|自测|来题|题目)/.test(compact)) {
      const ch = findChapter(q, ctx.chapterContext);
      let pool = Q.filter(function (x) { return !ch || x.chapter === ch.id; });
      if (!pool.length) pool = Q;
      const qq = pool[Math.floor(Math.random() * pool.length)];
      return quizAnswer(qq, ch ? ch.id : undefined);
    }
    if (/(多少章|几章|多少道题|几道题|多少视频|几个视频|课程内容|课程有哪些)/.test(compact)) {
      return {
        text: "这门课共有 **13 章**、**6 支 AI 讲解视频**、**78 道习题**和 **5 个实验**，按「概念与架构 → 存储与管理 → 计算与分析 → 进阶与应用」四个阶段组织。你可以从第 1 章开始，也可以让我为你安排路线。",
        sources: [chapterSource(1)],
        followups: K.quickPrompts.slice(0, 3)
      };
    }
    const comp = findComparison(compact);
    if (comp && /(区别|对比|不同|差异|vs|还是|比较)/.test(compact)) return comparisonAnswer(comp, comp.index);
    if (/(4v|四个v|4 v|volume|velocity|variety|value|价值密度)/.test(compact)) return fourVAnswer();
    const ch = findChapter(q, ctx.chapterContext);
    if (/(视频|动画|短片)/.test(compact)) return videoAnswer(ch);
    const concept = findConcept(q, ch);
    if (concept && (!ch || concept.ch === ch.id)) return conceptAnswer(concept, chapterById(concept.ch));
    if (ch) return chapterAnswer(ch, q);
    if (concept) return conceptAnswer(concept, chapterById(concept.ch));
    if (/(区别|对比|不同|差异|vs)/.test(compact)) {
      return { text: "你想比较的是哪两个技术或概念？比如可以问我「HDFS 和 HBase 有什么区别」「MapReduce 和 Spark 有什么不同」。", sources: [], followups: ["HDFS 和 HBase 有什么区别？", "批处理和流计算有什么区别？", "Hive 和 MySQL 的区别"] };
    }
    return fallbackAnswer(q);
  }

  function contextForChapter(id) {
    const ch = chapterById(id);
    if (!ch) return "";
    const lines = ["第 " + ch.id + " 章 " + ch.title, "概述：" + ch.intro];
    (ch.points || []).forEach(function (p) { lines.push("- " + p[0] + "：" + p[1]); });
    (ch.concepts || []).forEach(function (c) { lines.push("- 概念 " + c[0] + "：" + c[1]); });
    return lines.join("\n");
  }

  function normalizeEndpoint(endpoint) {
    let e = String(endpoint || "").trim().replace(/\/+$/, "");
    if (!e) return "";
    if (/\/chat\/completions$/.test(e)) return e;
    if (/\/v\d+$/.test(e)) return e + "/chat/completions";
    return e + "/v1/chat/completions";
  }

  async function answerRemote(question, ctx) {
    const ai = (ctx && ctx.state && ctx.state.settings && ctx.state.settings.ai) || {};
    if (!ai.endpoint || !ai.model || !ai.apiKey) return null;
    const ch = findChapter(question, ctx.chapterContext);
    const sys = [
      "你是《大数据技术原理与应用》课程的 AI 助教「小智」。",
      "请使用简体中文，回答简洁、结构化、准确，优先采用下面提供的课程知识库内容；知识库没有覆盖时请明确说明，不要编造。",
      "讲解概念时尽量给出直观解释和例子；对比类问题可用表格；不要输出 HTML。",
      "当学生要求出题时，给出一道题、选项（如有）和详细解析。",
      "",
      "【课程知识库】",
      ch ? contextForChapter(ch.id) : "学生没有指定章节，请根据问题判断。"
    ].join("\n");
    const history = (ctx.history || []).slice(-8).map(function (m) {
      return { role: m.role === "assistant" ? "assistant" : "user", content: m.content };
    });
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 35000);
    try {
      const response = await fetch(normalizeEndpoint(ai.endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + ai.apiKey },
        signal: controller.signal,
        body: JSON.stringify({
          model: ai.model,
          temperature: 0.35,
          stream: false,
          messages: [{ role: "system", content: sys }].concat(history, [{ role: "user", content: question }])
        })
      });
      if (!response.ok) {
        const errText = await response.text().catch(function () { return ""; });
        throw new Error("模型接口返回 HTTP " + response.status + (errText ? "：" + errText.slice(0, 160) : ""));
      }
      const data = await response.json();
      const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!content) throw new Error("模型接口没有返回可展示的回答");
      return {
        text: String(content).trim(),
        sources: ch ? compactSources([chapterSource(ch.id)]) : [],
        followups: ["继续解释", "给我一道相关习题", "帮我规划学习路径"],
        remote: true
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function answer(question, ctx) {
    const ai = (ctx && ctx.state && ctx.state.settings && ctx.state.settings.ai) || {};
    if (ai.endpoint && ai.model && ai.apiKey) {
      try {
        const remote = await answerRemote(question, ctx);
        if (remote) return remote;
      } catch (err) {
        const local = answerLocal(question, ctx);
        local.warning = "模型接口暂时不可用，已自动切换到本地课程知识库回答。" + (err && err.message ? "（" + err.message + "）" : "");
        return local;
      }
    }
    return answerLocal(question, ctx);
  }

  window.TutorEngine = {
    answer: answer,
    answerLocal: answerLocal,
    findChapter: findChapter,
    videoIndexForChapter: videoIndexForChapter,
    chapterSource: chapterSource,
    videoSource: videoSource
  };
})();
