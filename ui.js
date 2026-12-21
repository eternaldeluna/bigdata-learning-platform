/* 视觉基础组件：图标、Markdown、图表与提示。无第三方依赖。 */
(function () {
  "use strict";

  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-7h6v7"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
    play: '<path d="M7 4.5v15l12-7.5-12-7.5Z"/>',
    "play-circle": '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4V8Z"/>',
    sparkles: '<path d="m12 3-1.8 5.2L5 10l5.2 1.8L12 17l1.8-5.2L19 10l-5.2-1.8L12 3Z"/><path d="M19 15v4"/><path d="M17 17h4"/>',
    "list-checks": '<path d="m3 7 2 2 3-4"/><path d="m3 14 2 2 3-4"/><path d="M13 8h8"/><path d="M13 16h8"/><path d="M3 21l2-1 2 1"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 16v-4"/><path d="M12 16V8"/><path d="M17 16V5"/>',
    layers: '<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    flame: '<path d="M12 22c4 0 7-2.7 7-7 0-2.8-1.5-5-4-7 .1 2-.6 3.4-2 4.3.3-2.7-.8-5.2-3.6-7.3.2 2.8-2.4 5.5-2.4 9.5 0 4.3 2 7.5 5 7.5Z"/><path d="M12 22c-1.7 0-3-1.4-3-3.2 0-1.7 1.1-2.6 2.1-4 .9 1 2.9 2 2.9 4.1 0 1.8-1 3.1-2 3.1Z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="8" cy="18" r="2" fill="currentColor" stroke="none"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    "arrow-up-right": '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
    "arrow-left": '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    "chevron-right": '<path d="m9 18 6-6-6-6"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    "circle-check": '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    note: '<path d="M5 3h11l4 4v14H5Z"/><path d="M15 3v5h5"/><path d="M8 13h8M8 17h5"/>',
    compare: '<path d="m8 3-4 4 4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
    quiz: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2"/><path d="M9 10h6M9 14h4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/><path d="M8 14h2M14 14h2M8 17h2"/>',
    refresh: '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M6.1 8.5A7.5 7.5 0 0 1 19.5 12"/><path d="M17.9 15.5A7.5 7.5 0 0 1 4.5 12"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 20h16"/>',
    shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 11 2.2 2.2L15.5 9"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
    lightbulb: '<path d="M9 18h6M10 22h4"/><path d="M8.5 15.5C7 14.2 6 12.4 6 10.3a6 6 0 1 1 12 0c0 2.1-1 3.9-2.5 5.2-.5.4-.5.8-.5 1.5H9c0-.7 0-1.1-.5-1.5Z"/>',
    bookmark: '<path d="M6 3h12v19l-6-4-6 4V3Z"/>',
    "message-circle": '<path d="M21 12a8.5 8.5 0 0 1-12.2 7.6L3 21l1.4-5.8A8.5 8.5 0 1 1 21 12Z"/>',
    "book-open": '<path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 0 2 22V5.5Z"/><path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5a2.5 2.5 0 0 1 2.5 2V5.5Z"/>',
    activity: '<path d="M3 12h4l2-7 4 14 2-7h6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    maximize: '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    "graduation-cap": '<path d="m2 9 10-5 10 5-10 5L2 9Z"/><path d="M6 11.5V16c3 2 9 2 12 0v-4.5"/><path d="M22 9v6"/>'
    ,
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M9 2h6M12 2v3"/>',
    "corner-down-right": '<path d="M4 5v7a3 3 0 0 0 3 3h13"/><path d="m15 10 5 5-5 5"/>',
    "corner-down-left": '<path d="M20 5v7a3 3 0 0 1-3 3H4"/><path d="m9 10-5 5 5 5"/>',
    "circle-play": '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4V8Z"/>'
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function icon(name, cls) {
    return '<svg class="ico ' + (cls || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.info) + "</svg>";
  }

  function inlineMd(raw) {
    let s = escapeHtml(raw);
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\[([^\]]+)\]\((#[^)]+)\)/g, '<a href="$2">$1</a>');
    return s;
  }

  function splitTableRow(line) {
    return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (x) { return x.trim(); });
  }

  function startsBlock(lines, i) {
    const line = lines[i] || "";
    if (!line.trim()) return true;
    if (/^(```|:::solution)/.test(line.trim())) return true;
    if (/^#{1,4}\s+/.test(line)) return true;
    if (/^---+$/.test(line.trim())) return true;
    if (/^>\s?/.test(line)) return true;
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) return true;
    if (/^\|.*\|$/.test(line.trim()) && i + 1 < lines.length && /^\|?[\s:|-]+\|?$/.test(lines[i + 1].trim()) && lines[i + 1].indexOf("-") >= 0) return true;
    return false;
  }

  function markdownToHtml(raw) {
    const lines = String(raw == null ? "" : raw).replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    let i = 0;
    let para = [];

    function flushPara() {
      if (!para.length) return;
      out.push("<p>" + para.map(inlineMd).join("<br>") + "</p>");
      para = [];
    }

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) { flushPara(); i++; continue; }

      if (/^```/.test(trimmed)) {
        flushPara();
        const code = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i].trim())) { code.push(lines[i]); i++; }
        i++;
        out.push("<pre><code>" + escapeHtml(code.join("\n")) + "</code></pre>");
        continue;
      }

      if (/^:::solution\s*$/.test(trimmed)) {
        flushPara();
        const body = [];
        i++;
        while (i < lines.length && !/^:::\s*$/.test(lines[i].trim())) { body.push(lines[i]); i++; }
        i++;
        out.push('<details class="solution-reveal"><summary><span>' + icon("lightbulb") + '参考答案与解析</span><span class="solution-caret">' + icon("chevron-down") + '</span></summary><div class="solution-content">' + markdownToHtml(body.join("\n")) + "</div></details>");
        continue;
      }

      if (/^#{1,4}\s+/.test(trimmed)) {
        flushPara();
        const level = Math.min(4, Math.max(2, (trimmed.match(/^#+/) || ["##"])[0].length));
        out.push("<h" + level + ">" + inlineMd(trimmed.replace(/^#{1,4}\s+/, "")) + "</h" + level + ">");
        i++;
        continue;
      }

      if (/^---+$/.test(trimmed)) { flushPara(); out.push("<hr>"); i++; continue; }

      if (/^>\s?/.test(trimmed)) {
        flushPara();
        const quotes = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) { quotes.push(lines[i].trim().replace(/^>\s?/, "")); i++; }
        out.push("<blockquote><p>" + quotes.map(inlineMd).join("<br>") + "</p></blockquote>");
        continue;
      }

      if (/^\|.*\|$/.test(trimmed) && i + 1 < lines.length && /^\|?[\s:|-]+\|?$/.test(lines[i + 1].trim()) && lines[i + 1].indexOf("-") >= 0) {
        flushPara();
        const headers = splitTableRow(lines[i]);
        i += 2;
        const rows = [];
        while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) { rows.push(splitTableRow(lines[i])); i++; }
        let table = '<div class="table-wrap"><table><thead><tr>';
        headers.forEach(function (h) { table += "<th>" + inlineMd(h) + "</th>"; });
        table += "</tr></thead><tbody>";
        rows.forEach(function (r) {
          table += "<tr>";
          headers.forEach(function (_, idx) { table += "<td>" + inlineMd(r[idx] || "") + "</td>"; });
          table += "</tr>";
        });
        out.push(table + "</tbody></table></div>");
        continue;
      }

      if (/^\s*[-*]\s+/.test(line)) {
        flushPara();
        const items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, "")); i++; }
        out.push("<ul>" + items.map(function (x) { return "<li>" + inlineMd(x) + "</li>"; }).join("") + "</ul>");
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        flushPara();
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s+/, "")); i++; }
        out.push("<ol>" + items.map(function (x) { return "<li>" + inlineMd(x) + "</li>"; }).join("") + "</ol>");
        continue;
      }

      para.push(line);
      i++;
    }
    flushPara();
    return out.join("");
  }

  function ring(percent, opts) {
    opts = opts || {};
    const p = Math.max(0, Math.min(100, Number(percent) || 0));
    const r = 52;
    const c = 2 * Math.PI * r;
    const size = opts.size || 148;
    const offset = c * (1 - p / 100);
    return '<div class="ring ' + (opts.className || "") + '" style="width:' + size + "px;height:" + size + 'px">' +
      '<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ring-track" cx="60" cy="60" r="' + r + '"/><circle class="ring-fill" cx="60" cy="60" r="' + r + '" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '"/></svg>' +
      '<div class="ring-content">' + (opts.html || ('<b>' + Math.round(p) + '%</b><span>' + escapeHtml(opts.label || "") + "</span>")) + "</div></div>";
  }

  function radar(values, labels) {
    const n = values.length;
    const cx = 180, cy = 152, R = 94;
    function point(i, v) {
      const a = -Math.PI / 2 + i * Math.PI * 2 / n;
      const rr = R * (Math.max(0, Math.min(100, v)) / 100);
      return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
    }
    let grid = "";
    [25, 50, 75, 100].forEach(function (level) {
      const pts = values.map(function (_, i) { return point(i, level).join(","); }).join(" ");
      grid += '<polygon class="radar-grid" points="' + pts + '"/>';
    });
    let axes = "", marks = "", labelEls = "";
    values.forEach(function (v, i) {
      const end = point(i, 100);
      const pos = point(i, v);
      axes += '<line class="radar-axis" x1="' + cx + '" y1="' + cy + '" x2="' + end[0] + '" y2="' + end[1] + '"/>';
      marks += '<circle class="radar-mark" cx="' + pos[0].toFixed(1) + '" cy="' + pos[1].toFixed(1) + '" r="3.2"/>';
      const la = point(i, 132);
      const anchor = la[0] > cx + 8 ? "start" : la[0] < cx - 8 ? "end" : "middle";
      labelEls += '<text class="radar-label" x="' + la[0].toFixed(1) + '" y="' + (la[1] + 4).toFixed(1) + '" text-anchor="' + anchor + '">' + escapeHtml(labels[i]) + "</text>";
      const va = point(i, Math.max(v, 18));
      if (v > 0) labelEls += '<text class="radar-value" x="' + va[0].toFixed(1) + '" y="' + (va[1] - 9).toFixed(1) + '" text-anchor="middle">' + Math.round(v) + "</text>";
    });
    const poly = values.map(function (v, i) { return point(i, v).join(","); }).join(" ");
    return '<svg class="radar-svg" viewBox="0 0 360 304" role="img" aria-label="能力雷达图">' + grid + axes +
      '<polygon class="radar-shape" points="' + poly + '"/>' + marks + labelEls + "</svg>";
  }

  function weeklyBars(data, opts) {
    opts = opts || {};
    const max = Math.max(1, opts.max || 0, ...data.map(function (d) { return d.minutes || 0; }));
    let cols = "", labels = "";
    data.forEach(function (d) {
      const pct = d.minutes > 0 ? Math.max(8, Math.round(d.minutes / max * 100)) : 0;
      cols += '<div class="week-col' + (d.isToday ? " is-today" : "") + '">' +
        '<span class="week-val">' + (d.minutes > 0 ? Math.round(d.minutes) : "·") + '</span>' +
        '<div class="week-track"><div class="week-fill" style="height:' + pct + '%"></div></div>' +
        '<span class="week-day">' + escapeHtml(d.label) + "</span></div>";
    });
    return '<div class="week-chart' + (opts.compact ? " compact" : "") + '" aria-label="近七天学习时长">' + cols + "</div>";
  }

  function toast(message, kind) {
    const root = document.getElementById("toastRoot");
    if (!root) return;
    const el = document.createElement("div");
    el.className = "toast " + (kind || "info");
    el.innerHTML = icon(kind === "success" ? "circle-check" : kind === "danger" ? "info" : "info") + "<span>" + escapeHtml(message) + "</span>";
    root.appendChild(el);
    requestAnimationFrame(function () { el.classList.add("show"); });
    setTimeout(function () {
      el.classList.remove("show");
      setTimeout(function () { el.remove(); }, 260);
    }, 2900);
  }

  function readTime(seconds) {
    const s = Math.max(0, Number(seconds) || 0);
    if (s < 60) return Math.max(1, Math.round(s)) + " 秒";
    const m = Math.round(s / 60);
    if (m < 60) return m + " 分钟";
    const h = Math.floor(m / 60);
    return h + " 小时 " + (m % 60) + " 分";
  }

  function shortDate(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "—";
    const now = new Date();
    const sameYear = d.getFullYear() === now.getFullYear();
    const base = (d.getMonth() + 1) + " 月 " + d.getDate() + " 日";
    return sameYear ? base : d.getFullYear() + " 年 " + base;
  }

  function dayKey(date) {
    const d = date || new Date();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + mm + "-" + dd;
  }

  window.UI = {
    icon: icon,
    escapeHtml: escapeHtml,
    markdownToHtml: markdownToHtml,
    ring: ring,
    radar: radar,
    weeklyBars: weeklyBars,
    toast: toast,
    readTime: readTime,
    shortDate: shortDate,
    dayKey: dayKey
  };
})();
