/*
 * Operative Dentistry Exam Review
 * Plain JavaScript, no libraries and no build step.
 *
 * Data comes from questions.js (window.EXAM). Pages are chosen by the address:
 *   #home   #q-12   #notes   #results
 */
(function () {
  "use strict";

  var EXAM = window.EXAM;
  var STORE_KEY = "operative-dentistry-review-v4";   // new name when the case numbers change meaning
  var HOME_NOTE_CASE = 1;        // the memory note shown on the home page
  var LETTERS = ["A", "B", "C", "D"];

  var view = document.getElementById("view");
  var dialogs = {
    settings: document.getElementById("settings"),
    list: document.getElementById("list"),
    photo: document.getElementById("photo")
  };

  var byId = {};
  EXAM.questions.forEach(function (q) { byId[q.id] = q; });
  var lectureById = {};
  EXAM.lectures.forEach(function (l) { lectureById[l.id] = l; });
  var topicById = {};
  EXAM.topics.forEach(function (t) { topicById[t.id] = t; });

  /* ------------------------------------------------------------ state */

  var DEFAULTS = {
    mode: "choices",            // "choices" or "oral"
    showTopic: true,
    lecturesOnly: false,
    mix: false,
    seed: 1,
    largeText: false,
    dark: false,
    set: { type: "all" },       // { type: "all" | "topic" | "lecture" | "missed", id, ids }
    answers: {}                 // id: { choice: 0-3 or null, ok: true, false or null }
  };
  var state = load();
  var hintFor = null;           // the case whose hint is open, not saved

  function load() {
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { /* private browsing */ }
    var merged = {};
    Object.keys(DEFAULTS).forEach(function (key) {
      merged[key] = key in saved ? saved[key] : JSON.parse(JSON.stringify(DEFAULTS[key]));
    });
    return merged;
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* private browsing */ }
  }

  /* ------------------------------------------------------------ question order */

  /** Same seed gives the same order, so a mixed exam survives a page refresh. */
  function shuffled(ids, seed) {
    var out = ids.slice();
    var x = seed;
    for (var i = out.length - 1; i > 0; i--) {
      x = (x * 48271) % 2147483647;
      var j = x % (i + 1);
      var t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }

  function currentOrder() {
    var questions = EXAM.questions;
    if (state.set.type === "lecture") {
      questions = questions.filter(function (q) { return q.lectures.indexOf(state.set.id) !== -1; });
    } else if (state.set.type === "topic") {
      questions = questions.filter(function (q) { return q.topic === state.set.id; });
    } else if (state.set.type === "missed") {
      questions = questions.filter(function (q) { return state.set.ids.indexOf(q.id) !== -1; });
    }
    if (state.lecturesOnly && state.set.type === "all") {
      questions = questions.filter(function (q) { return !q.general; });
    }
    var ids = questions.map(function (q) { return q.id; });
    return state.mix ? shuffled(ids, state.seed) : ids;
  }

  function isDone(id) { return Boolean(state.answers[id]); }

  function firstOpen(ids) {
    for (var i = 0; i < ids.length; i++) if (!isDone(ids[i])) return ids[i];
    return null;
  }

  function missedIds(ids) {
    return ids.filter(function (id) { return state.answers[id] && state.answers[id].ok === false; });
  }

  function start(set) {
    state.set = set;
    save();
    var next = firstOpen(currentOrder());
    go(next ? "q-" + next : "results");
  }

  /* ------------------------------------------------------------ helpers */

  function esc(text) {
    return String(text).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function go(hash) {
    if (location.hash === "#" + hash) render(); else location.hash = hash;
  }

  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

  function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /* ------------------------------------------------------------ home */

  function homeView() {
    var all = EXAM.questions.map(function (q) { return q.id; });
    var general = EXAM.questions.filter(function (q) { return q.general; }).length;
    var done = all.filter(isDone).length;
    var status = "";
    if (done === all.length) {
      status = 'You have answered all ' + all.length + ' cases. <button type="button" class="link-light" data-action="all-results">See your result</button>';
    } else if (done > 0) {
      status = "You have answered " + done + " of " + all.length + ". You will continue where you stopped.";
    }

    function row(title, action, belongs) {
      var ids = EXAM.questions.filter(belongs).map(function (q) { return q.id; });
      var d = ids.filter(isDone).length;
      return '<li><button type="button" class="lecture" ' + action + ">" +
        '<span class="lecture-title">' + esc(title) + "</span>" +
        '<span class="lecture-count">' + (d ? d + " of " + ids.length + " done" : plural(ids.length, "case")) + "</span>" +
        '<span class="meter" aria-hidden="true"><i style="width:' + (100 * d / ids.length) + '%"></i></span>' +
        "</button></li>";
    }
    var topicRows = EXAM.topics.map(function (t) {
      return row(t.title, 'data-action="start-topic" data-id="' + t.id + '"', function (q) { return q.topic === t.id; });
    }).join("");
    var lectureRows = EXAM.lectures.map(function (l) {
      return row(l.title, 'data-action="start-lecture" data-id="' + l.id + '"', function (q) { return q.lectures.indexOf(l.id) !== -1; });
    }).join("");

    return '<section class="hero"><div class="hero-inner">' +
      "<h1>Operative Dentistry Exam Review</h1>" +
      "<p>" + (all.length - general) + " difficult cases that mix topics from your 7 lecture files, and " + general + " from general dental knowledge. After each answer you see why it is easy to get wrong, a memory note, and pictures of the lecture pages.</p>" +
      '<h2 class="hero-ask">How do you want to practice?</h2>' +
      '<div class="modes">' +
      modeButton("choices", "Choose from 4 answers", "Like an MCQ exam") +
      modeButton("oral", "Answer in your own words", "Like the written or oral exam") +
      "</div>" +
      (status ? '<p class="hero-status">' + status + "</p>" : "") +
      "</div></section>" +

      '<div class="page">' +
      '<section><h2>Or choose a topic</h2><ul class="lectures">' + topicRows + "</ul></section>" +
      '<section><h2>Or choose a lecture</h2><p>Most cases need more than one lecture, so the same case can be in several lists.</p><ul class="lectures">' + lectureRows + "</ul></section>" +
      '<section class="notes-invite"><p class="hook">' + esc(byId[HOME_NOTE_CASE].memory.hook) + "</p>" +
      "<p>Every case comes with a memory note like this one. Read them all on one page the night before the exam.</p>" +
      '<a class="btn btn-ink" href="#notes">Read the memory notes</a></section>' +
      "</div>";
  }

  function modeButton(mode, title, sub) {
    return '<button type="button" class="mode" data-action="start-all" data-mode="' + mode + '">' +
      "<b>" + title + "</b><span>" + sub + "</span></button>";
  }

  /* ------------------------------------------------------------ question */

  function questionView(q) {
    var order = currentOrder();
    if (order.indexOf(q.id) === -1) {          // opened from a link outside the current set
      state.set = { type: "all" };
      if (q.general) state.lecturesOnly = false;
      save();
      order = currentOrder();
    }
    var position = order.indexOf(q.id);
    var answer = state.answers[q.id];
    var oral = state.mode === "oral";
    var setName = state.set.type === "lecture" ? lectureById[state.set.id].title
      : state.set.type === "topic" ? topicById[state.set.id].title
      : state.set.type === "missed" ? "Cases you missed" : "All cases";

    return '<div class="band"><div class="band-inner">' +
      '<p class="band-set">' + esc(setName) + "</p>" +
      '<p class="band-count">' + (position + 1) + " of " + order.length + "</p>" +
      '<div class="bar" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="' + order.length +
      '" aria-valuenow="' + (position + 1) + '"><i style="width:' + (100 * (position + 1) / order.length) + '%"></i></div>' +
      "</div></div>" +

      '<article class="sheet">' +
      '<div class="sheet-head"><span class="number">Case ' + q.id + '</span>' +
      (q.lectures.length > 1 ? '<span class="uses">Uses ' + q.lectures.length + " lectures</span>" : "") + "</div>" +
      topicLine(q) +
      '<div class="switch" role="group" aria-label="How to answer">' +
      switchButton("choices", "Choose from 4 answers") + switchButton("oral", "In your own words") + "</div>" +
      '<p class="case">' + esc(q.case) + "</p>" +
      (oral ? oralBlock(q, answer) : '<h1 class="ask">' + esc(q.ask) + "</h1>" + choicesBlock(q, answer)) +
      (answer ? feedback(q, answer, oral) : "") +
      "</article>" +

      '<div class="pager"><div class="pager-inner">' +
      '<button type="button" class="btn btn-quiet" data-action="previous"' + (position === 0 ? " disabled" : "") + ">Previous</button>" +
      '<button type="button" class="btn ' + (answer ? "btn-main" : "btn-quiet") + '" data-action="next">' +
      (position === order.length - 1 ? "See my result" : answer ? "Next case" : "Skip") + "</button>" +
      "</div></div>";
  }

  function topicLine(q) {
    if (!state.showTopic) {
      return '<p class="topic"><button type="button" class="topic-toggle" data-action="toggle-topic">Show topic</button></p>';
    }
    return '<p class="topic">Topic: <b>' + esc(topicById[q.topic].title) + "</b> " +
      '<button type="button" class="topic-toggle" data-action="toggle-topic">Hide</button></p>';
  }

  function switchButton(mode, label) {
    return '<button type="button" data-action="set-mode" data-mode="' + mode + '" aria-pressed="' + (state.mode === mode) + '">' + label + "</button>";
  }

  function choicesBlock(q, answer) {
    var items = q.options.map(function (o, i) {
      var cls = "option", mark = "";
      if (answer) {
        if (i === q.answer) { cls += " is-right"; mark = '<span class="mark">Correct</span>'; }
        else if (i === answer.choice) { cls += " is-wrong"; mark = '<span class="mark">Your answer</span>'; }
        else cls += " is-faded";
      }
      return '<li><button type="button" class="' + cls + '" data-action="choose" data-index="' + i + '"' + (answer ? " disabled" : "") + ">" +
        '<span class="letter">' + LETTERS[i] + "</span><span>" + esc(o.text) + "</span>" + mark + "</button></li>";
    }).join("");
    return '<ol class="options">' + items + "</ol>" + (answer ? "" : hintBlock(q));
  }

  /** One question that points to the most important finding, without giving the answer. */
  function hintBlock(q) {
    if (hintFor !== q.id) {
      return '<button type="button" class="btn btn-quiet nudge-button" data-action="show-hint">Show a hint</button>';
    }
    return '<p class="nudge" id="nudge" tabindex="-1"><b>Hint</b> ' + esc(q.hint) + "</p>";
  }

  /** The case with its open questions. After "Show the answers", each question is followed by its answer. */
  function oralBlock(q, answer) {
    var parts = q.parts.map(function (part) {
      return '<li><p class="part-q">' + esc(part.q) + "</p>" + (answer ? '<p class="part-a">' + esc(part.a) + "</p>" : "") + "</li>";
    }).join("");
    if (!answer) {
      return '<h1 class="visually-hidden">Case questions</h1><ol class="parts">' + parts + "</ol>" +
        '<div class="oral"><p>Say or write your answers first. Then check them.</p>' +
        '<button type="button" class="btn btn-main" data-action="reveal">Show the answers</button></div>';
    }
    return '<section class="model" id="verdict" tabindex="-1"><h1 class="model-title">Model answer</h1><ol class="parts">' + parts + "</ol>" +
      '<div class="self"><p>Were your answers close to these?</p>' +
      selfButton(true, "Yes, I knew it", answer) + selfButton(false, "No, I need to review it", answer) + "</div></section>";
  }

  function feedback(q, answer, oral) {
    var right = q.options[q.answer];
    var html = '<div class="feedback">';

    if (!oral) {
      var result = answer.choice === null ? "model" : answer.ok ? "right" : "wrong";
      var title = { right: "Correct", wrong: "Not quite", model: "The answer" }[result];
      html += '<section class="verdict verdict-' + result + '" id="verdict" tabindex="-1"><h2>' + title + "</h2>" +
        (result === "right" ? "" : "<p><b>The answer is " + LETTERS[q.answer] + ": " + esc(right.text) + "</b></p>") +
        "<p>" + esc(right.why) + "</p></section>";
    }

    html += '<section class="trap"><h2>Why this case is easy to get wrong</h2><p>' + esc(q.trap) + "</p>" +
      '<p class="covers">Topics in this case</p><ul class="covers-list">' + q.covers.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul></section>";
    if (q.general) {
      html += '<p class="general-flag"><b>General dental knowledge</b> This case is not from your lecture PDFs.</p>';
    }
    html += memoryNote(q, "h2");

    var others = q.options.map(function (o, i) { return { o: o, i: i }; })
      .filter(function (x) { return x.i !== q.answer; })
      .sort(function (a, b) { return (b.i === answer.choice) - (a.i === answer.choice); });
    html += '<section class="others"><h2>' +
      (oral ? "Common mistakes in this case" : "Why the other answers are wrong") + "</h2><ul>" +
      others.map(function (x) {
        return "<li><b>" + (oral ? "" : LETTERS[x.i] + ". ") + esc(x.o.text) + "</b><span>" + esc(x.o.why) + "</span></li>";
      }).join("") + "</ul></section>";

    html += q.general ? generalSource(q.general) : lectureSources(q);

    html += '<section class="related"><h2>Similar cases to try</h2><ul>' + q.related.map(function (id) {
      return '<li><a href="#q-' + id + '"><b>Case ' + id + ": " + esc(byId[id].title) + "</b><span>" + esc(byId[id].case) + "</span></a></li>";
    }).join("") + "</ul></section>";

    html += '<button type="button" class="link" data-action="retry">Clear my answer and try this case again</button>';
    return html + "</div>";
  }

  /** Pictures of the lecture lines that hold the answer. */
  function lectureSources(q) {
    return '<section class="source"><h2>Where this is in your lectures</h2>' + q.sources.map(function (s, i) {
      return '<p class="where"><b>' + esc(s.lecture) + "</b><span>" + esc(s.page) + "</span><span>" + esc(s.lines) + "</span></p>" +
        '<button type="button" class="shot" data-action="open-photo" data-id="' + q.id + '" data-index="' + i + '">' +
        '<img src="' + s.image + '" width="' + s.width + '" height="' + s.height + '" alt="' + esc("Picture of the lecture page. Highlighted text: " + s.quote) + '">' +
        "<span>Tap the picture to make it bigger</span></button>";
    }).join("") + '<p class="hint">Lines are counted from the top of the page, including headings.' +
      (q.sources.some(function (s) { return s.lines.indexOf("table") !== -1; }) ? " In a table, they are counted from the top of the table." : "") +
      "</p></section>";
  }

  /** For the few cases that are not in the lecture PDFs: say so, and give the outside reference. */
  function generalSource(general) {
    return '<section class="source"><h2>Not in your lectures</h2>' +
      "<p>" + esc(general.mention) + "</p>" +
      '<p class="reference">Reference: <a href="' + esc(general.url) + '" target="_blank" rel="noopener">' + esc(general.reference) + "</a></p></section>";
  }

  function selfButton(ok, label, answer) {
    return '<button type="button" class="btn btn-quiet" data-action="self" data-ok="' + ok + '" aria-pressed="' + (answer.ok === ok) + '">' + label + "</button>";
  }

  function memoryNote(q, tag) {
    return '<section class="memory"><' + tag + ' class="memory-title">Memory note</' + tag + '>' +
      '<p class="hook">' + esc(q.memory.hook) + "</p>" +
      '<p class="memory-sub">In another case, match the clue to the answer</p>' +
      '<dl class="clues">' + q.memory.also.map(function (row) {
        return "<div><dt>" + esc(row[0]) + "</dt><dd>" + esc(row[1]) + "</dd></div>";
      }).join("") + "</dl></section>";
  }

  /* ------------------------------------------------------------ notes and results */

  function notesView() {
    return '<div class="page notes"><h1>Memory notes</h1>' +
      "<p>Read the yellow line first and try to remember it. The list under it shows which clue in a case points to which answer.</p>" +
      '<nav class="jump" aria-label="Topics">' + EXAM.topics.map(function (l) {
        return '<button type="button" data-action="jump" data-target="notes-' + l.id + '">' + esc(l.title) + "</button>";
      }).join("") + "</nav>" +
      '<button type="button" class="btn btn-quiet print-button" data-action="print">Print these notes</button>' +
      EXAM.topics.map(function (l) {
        var cases = EXAM.questions.filter(function (q) { return q.topic === l.id; });
        return '<section class="notes-lecture" id="notes-' + l.id + '"><h2>' + esc(l.title) + "</h2>" +
          (cases[0].general ? "<p>These cases are not from your lecture PDFs.</p>" : "") +
          cases.map(function (q) {
            return '<article class="note"><h3>' + esc(q.title) + "</h3>" +
              '<p class="hook">' + esc(q.memory.hook) + "</p>" +
              '<dl class="clues">' + q.memory.also.map(function (row) {
                return "<div><dt>" + esc(row[0]) + "</dt><dd>" + esc(row[1]) + "</dd></div>";
              }).join("") + "</dl>" +
              '<a class="note-link" href="#q-' + q.id + '">Go to case ' + q.id + "</a></article>";
          }).join("") + "</section>";
      }).join("") + "</div>";
  }

  function resultsView() {
    var order = currentOrder();
    var done = order.filter(isDone);
    var right = order.filter(function (id) { return state.answers[id] && state.answers[id].ok === true; });
    var missed = missedIds(order);
    var open = order.length - done.length;

    if (!done.length) {
      return '<div class="page"><h1>Your result</h1><p>You have not answered any cases yet.</p>' +
        '<button type="button" class="btn btn-main" data-action="start-all" data-mode="' + state.mode + '">Start the cases</button></div>';
    }

    var rows = EXAM.topics.map(function (l) {
      var ids = order.filter(function (id) { return byId[id].topic === l.id; });
      if (!ids.length) return "";
      var d = ids.filter(isDone).length;
      var r = ids.filter(function (id) { return state.answers[id] && state.answers[id].ok === true; }).length;
      return "<li><span>" + esc(l.title) + "</span>" + (d ? "<b>" + r + " of " + d + " right</b>" : "<span>Not started</span>") +
        '<span class="meter" aria-hidden="true"><i style="width:' + (d ? 100 * r / d : 0) + '%"></i></span></li>';
    }).join("");

    var advice = missed.length
      ? "Go over the ones you missed now, while the reasons are still fresh."
      : open ? "No mistakes so far." : "No mistakes. Read the memory notes once more before the exam.";

    return '<div class="page results"><h1>You got ' + right.length + " of " + done.length + " right</h1>" +
      "<p>" + advice + (open ? " You still have " + plural(open, "case") + " to answer." : "") + "</p>" +
      '<div class="actions">' +
      (missed.length ? '<button type="button" class="btn btn-main" data-action="practice-missed">Practice the ' + (missed.length === 1 ? "one" : missed.length) + " I missed</button>" : "") +
      (open ? '<button type="button" class="btn ' + (missed.length ? "btn-quiet" : "btn-main") + '" data-action="continue">Continue, ' + open + " left</button>" : "") +
      '<a class="btn btn-quiet" href="#notes">Read the memory notes</a>' +
      '<a class="btn btn-quiet" href="#home">Back to the start page</a>' +
      "</div><h2>By topic</h2><ul class=\"scores\">" + rows + "</ul></div>";
  }

  /* ------------------------------------------------------------ dialogs */

  function dialogHead(id, title) {
    return '<div class="dialog-head"><h2 id="' + id + '-title">' + title + "</h2>" +
      '<button type="button" class="btn btn-quiet" data-action="close">Close</button></div>';
  }

  function settingsDialog() {
    function toggle(key, title, sub) {
      return '<label class="setting"><span><b>' + title + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</span>" +
        '<input type="checkbox" role="switch" data-setting="' + key + '"' + (state[key] ? " checked" : "") + "></label>";
    }
    return dialogHead("settings", "Settings") +
      '<fieldset class="setting-mode"><legend>How to answer</legend><div class="switch">' +
      switchButton("choices", "Choose from 4 answers") + switchButton("oral", "In your own words") + "</div></fieldset>" +
      toggle("showTopic", "Show topic", "The topic is shown above each case") +
      toggle("lecturesOnly", "Lecture cases only", "Leave out the general dental knowledge cases") +
      toggle("mix", "Mix the order", "All topics in random order") +
      toggle("largeText", "Larger text") +
      toggle("dark", "Dark screen", "Easier on the eyes at night") +
      '<div class="setting-reset"><button type="button" class="btn btn-quiet" data-action="ask-reset">Clear all my answers</button></div>';
  }

  function listDialog() {
    var current = /^#q-(\d+)$/.exec(location.hash);
    return dialogHead("list", "All cases") +
      '<p class="legend"><span class="chip is-right">1</span> Right <span class="chip is-wrong">2</span> To review <span class="chip">3</span> Not answered</p>' +
      EXAM.topics.map(function (l) {
        return "<h3>" + esc(l.title) + '</h3><div class="chips">' +
          EXAM.questions.filter(function (q) { return q.topic === l.id; }).map(function (q) {
            var a = state.answers[q.id];
            var status = !a ? "not answered" : a.ok === true ? "right" : a.ok === false ? "to review" : "seen";
            var cls = !a ? "" : a.ok === true ? " is-right" : a.ok === false ? " is-wrong" : " is-seen";
            return '<a class="chip' + cls + '" href="#q-' + q.id + '" data-action="close-and-go"' +
              (current && Number(current[1]) === q.id ? ' aria-current="true"' : "") +
              ' aria-label="Case ' + q.id + ", " + status + '">' + q.id + "</a>";
          }).join("") + "</div>";
      }).join("");
  }

  function openDialog(name, html) {
    dialogs[name].innerHTML = html;
    if (!dialogs[name].open) dialogs[name].showModal();
    dialogs[name].scrollTop = 0;
  }

  function closeDialogs() {
    Object.keys(dialogs).forEach(function (k) { if (dialogs[k].open) dialogs[k].close(); });
  }

  /* ------------------------------------------------------------ actions */

  function currentQuestion() {
    var m = /^#q-(\d+)$/.exec(location.hash);
    return m ? byId[m[1]] : null;
  }

  function record(q, answer) {
    state.answers[q.id] = answer;
    save();
    render({ keepScroll: true });
    var verdict = document.getElementById("verdict");
    if (verdict) {
      verdict.focus({ preventScroll: true });
      var y = verdict.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3;
      window.scrollTo({ top: Math.max(0, y), behavior: reducedMotion() ? "auto" : "smooth" });
    }
  }

  function move(step) {
    var q = currentQuestion();
    if (!q) return;
    var order = currentOrder();
    var next = order.indexOf(q.id) + step;
    if (next < 0) return;
    go(next >= order.length ? "results" : "q-" + order[next]);
  }

  var actions = {
    "start-all": function (el) { state.mode = el.dataset.mode; start({ type: "all" }); },
    "start-topic": function (el) { start({ type: "topic", id: el.dataset.id }); },
    "start-lecture": function (el) { start({ type: "lecture", id: el.dataset.id }); },
    "continue": function () { start(state.set); },
    "all-results": function () { state.set = { type: "all" }; save(); go("results"); },
    "practice-missed": function () {
      var ids = missedIds(currentOrder());
      ids.forEach(function (id) { delete state.answers[id]; });
      start({ type: "missed", ids: ids });
    },
    "choose": function (el) {
      var q = currentQuestion(), i = Number(el.dataset.index);
      record(q, { choice: i, ok: i === q.answer });
    },
    "show-hint": function () {
      hintFor = currentQuestion().id;
      render({ keepScroll: true });
      var nudge = document.getElementById("nudge");
      nudge.focus({ preventScroll: true });
      nudge.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    },
    "reveal": function () { record(currentQuestion(), { choice: null, ok: null }); },
    "self": function (el) {
      state.answers[currentQuestion().id].ok = el.dataset.ok === "true";
      save();
      render({ keepScroll: true });
    },
    "retry": function () {
      hintFor = null;
      delete state.answers[currentQuestion().id];
      save();
      render();
    },
    "previous": function () { move(-1); },
    "next": function () { move(1); },
    "set-mode": function (el) {
      state.mode = el.dataset.mode;
      save();
      var inSettings = dialogs.settings.open;
      render({ keepScroll: true });
      if (inSettings) {
        openDialog("settings", settingsDialog());
      }
      var again = (inSettings ? dialogs.settings : view).querySelector('[data-action="set-mode"][data-mode="' + state.mode + '"]');
      if (again) again.focus({ preventScroll: true });
    },
    "toggle-topic": function () {
      state.showTopic = !state.showTopic;
      save();
      render({ keepScroll: true });
      var again = view.querySelector('[data-action="toggle-topic"]');
      if (again) again.focus({ preventScroll: true });
    },
    "open-settings": function () { openDialog("settings", settingsDialog()); },
    "open-list": function () { openDialog("list", listDialog()); },
    "open-photo": function (el) {
      var s = byId[el.dataset.id].sources[Number(el.dataset.index)];
      openDialog("photo", dialogHead("photo", esc(s.page) + ", " + esc(s.lines.replace(/^Line/, "line"))) +
        '<div class="photo-scroll"><img src="' + s.image + '" alt="' + esc("Highlighted text: " + s.quote) + '"></div>');
    },
    "close": closeDialogs,
    "close-and-go": closeDialogs,
    "ask-reset": function (el) {
      el.parentNode.innerHTML = "<p>This removes all your answers. Your settings stay the same.</p>" +
        '<button type="button" class="btn btn-danger" data-action="reset">Yes, clear them</button> ' +
        '<button type="button" class="btn btn-quiet" data-action="open-settings">Keep my answers</button>';
    },
    "reset": function () {
      state.answers = {};
      state.set = { type: "all" };
      save();
      closeDialogs();
      go("home");
    },
    "jump": function (el) {
      document.getElementById(el.dataset.target).scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" });
    },
    "print": function () { window.print(); }
  };

  document.addEventListener("click", function (event) {
    if (event.target.tagName === "DIALOG") { closeDialogs(); return; }   // tap outside the box
    var el = event.target.closest("[data-action]");
    if (el && !el.disabled && actions[el.dataset.action]) actions[el.dataset.action](el);
  });

  document.addEventListener("change", function (event) {
    var key = event.target.dataset && event.target.dataset.setting;
    if (!key) return;
    state[key] = event.target.checked;
    if (key === "mix" && state.mix) state.seed = 1 + Math.floor(Math.random() * 2147483000);
    save();
    render({ keepScroll: true });
  });

  document.addEventListener("keydown", function (event) {
    if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector("dialog[open]")) return;
    var q = currentQuestion();
    if (!q) return;
    if (event.key === "ArrowRight") move(1);
    else if (event.key === "ArrowLeft") move(-1);
    else if (state.mode === "choices" && !isDone(q.id)) {
      var i = "abcd".indexOf(event.key.toLowerCase());
      if (i === -1) i = "1234".indexOf(event.key);
      if (i !== -1 && event.key.length === 1) record(q, { choice: i, ok: i === q.answer });
    }
  });

  /* ------------------------------------------------------------ render */

  function render(options) {
    var keepScroll = options && options.keepScroll;
    var scroll = window.scrollY;
    var root = document.documentElement;
    root.classList.toggle("large", state.largeText);
    root.classList.toggle("dark", state.dark);

    var q = currentQuestion();
    var name = location.hash.slice(1);
    var html, title = "Operative Dentistry Exam Review";
    if (q) { html = questionView(q); title = "Case " + q.id + " | " + title; }
    else if (name === "notes") { html = notesView(); title = "Memory notes | " + title; }
    else if (name === "results") { html = resultsView(); title = "Your result | " + title; }
    else html = homeView();

    document.body.dataset.page = q ? "question" : name || "home";
    document.title = title;
    view.innerHTML = html;
    window.scrollTo(0, keepScroll ? scroll : 0);
  }

  window.addEventListener("hashchange", function () { hintFor = null; closeDialogs(); render(); view.focus({ preventScroll: true }); });
  render();
})();
