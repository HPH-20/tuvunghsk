const STORAGE_KEY = "hsk_studio_progress_v1";

// Dữ liệu mẫu fallback để chạy ngay lập tức nếu chưa có hsk-data.json
const SAMPLE_WORDS = [
  { hsk: "HSK1", stt: 1, w: "爱", p: "ài", m: "yêu", ex: "我爱你。", exp: "Wǒ ài nǐ.", ext: "Tôi yêu bạn." },
  { hsk: "HSK1", stt: 13, w: "打电话", p: "dǎ diànhuà", m: "gọi điện thoại", ex: "她给我打电话。", exp: "Tā gěi wǒ dǎ diànhuà.", ext: "Cô ấy gọi điện cho tôi." },
  { hsk: "HSK2", stt: 5, w: "看报", p: "kàn bào", m: "đọc báo", ex: "我每天看报。", exp: "Wǒ měitiān kàn bào.", ext: "Tôi đọc báo mỗi ngày." },
  { hsk: "HSK3", stt: 5, w: "安静", p: "ānjìng", m: "yên tĩnh, yên lặng", ex: "请保持安静。", exp: "Qǐng bǎochí ānjìng.", ext: "Xin hãy giữ yên lặng." },
  { hsk: "HSK4", stt: 2, w: "安排", p: "ānpái", m: "sắp xếp, bố trí", ex: "我已经安排好行程了。", exp: "Wǒ yǐjīng ānpái hǎo xíngchéng le.", ext: "Tôi đã sắp xếp xong hành trình." },
  { hsk: "HSK5", stt: 3, w: "保护", p: "bǎohù", m: "bảo vệ", ex: "我们要保护环境。", exp: "Wǒmen yào bǎohù huánjìng.", ext: "Chúng ta phải bảo vệ môi trường." },
  { hsk: "HSK6", stt: 2, w: "挨饿", p: "ái'è", m: "chịu đói", ex: "他每天都要挨饿。", exp: "Tā měitiān dōu yào ái'è.", ext: "Anh ấy phải chịu đói mỗi ngày." }
];

// Gợi ý bộ thủ / nghĩa lõi cho một số chữ Hán phổ biến để hỗ trợ phân tích cấu tạo
const RADICAL_HINTS = {
  "学": "Bộ Tử (子) / học tập — mở rộng: 学习, 学生, 大学, 学院",
  "心": "Bộ Tâm (心/忄) / tim, tâm tư — mở rộng: 关心, 担心, 心情, 信心",
  "气": "Bộ Khí (气) / không khí, tính khí — mở rộng: 天气, 生气, 空气, 语气",
  "发": "Bộ Bát (癶) / phát ra, nảy sinh — mở rộng: 发现, 发展, 出发, 发生",
  "理": "Bộ Ngọc (王/玊) / lý lẽ, điều chỉnh — mở rộng: 理解, 管理, 整理, 理想",
  "动": "Bộ Lực (力) / chuyển động, tác động — mở rộng: 运动, 活动, 感动, 行动",
  "水": "Bộ Thủy (水/氵) / nước — mở rộng: 水平, 汽水, 洪水",
  "口": "Bộ Khẩu (口) / miệng, lời nói, lối vào — mở rộng: 门口, 人口, 胃口",
  "人": "Bộ Nhân (人/亻) / con người — mở rộng: 人们, 个人, 人才, 人生",
  "电": "Bộ Điền (田) / điện — mở rộng: 电话, 电脑, 电影, 电子邮件"
};

let allWords = [];
let filteredWords = [];
let selectedWord = null;
let currentLevel = "ALL";
let currentTopic = "ALL";
let showPinyin = true;
let progress = loadProgress();
let srsQueue = [];
let srsIndex = 0;
let srsReveal = false;

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  updateStats();
}

function getWordKey(item) {
  return `${item.hsk}__${item.w}__${item.stt}`;
}

function inferTopic(item) {
  const text = `${item.w} ${item.m} ${item.ex} ${item.ext}`.toLowerCase();
  if (/bố|mẹ|gia đình|con|anh|chị|em|vợ|chồng|bạn|người|yêu|tình|tâm|cảm/.test(text)) {
    return "Gia đình & Con người";
  }
  if (/học|trường|thi|sách|bài|công việc|làm|công ty|kế hoạch|nhiệm vụ|kinh tế|quản lý/.test(text)) {
    return "Học tập & Công việc";
  }
  if (/ăn|uống|trà|cơm|món|xe|nhà|phòng|đường|giá|mua|thời tiết|môi trường|bệnh/.test(text)) {
    return "Đời sống & Ẩm thực";
  }
  if (/tâm lý|xã hội|thái độ|quyết định|phát triển|văn hóa|cảm động|lo lắng|hy vọng/.test(text)) {
    return "Xã hội & Tâm lý";
  }
  return "Giao tiếp & Ngữ pháp";
}

function speakChinese(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "zh-CN";
  utter.rate = 0.92;
  window.speechSynthesis.speak(utter);
}

function findWordsWithChar(ch) {
  return allWords.filter((item) => item.w.includes(ch)).slice(0, 12);
}

function updateStats() {
  const now = Date.now();
  let mastered = 0;
  let due = 0;

  for (const item of allWords) {
    const p = progress[getWordKey(item)];
    if (p && p.reps >= 3) mastered += 1;
    if (!p || (p.nextReview && p.nextReview <= now)) due += 1;
  }

  document.getElementById("totalCount").textContent = allWords.length;
  document.getElementById("masteredCount").textContent = mastered;
  document.getElementById("dueCount").textContent = due;
}

function applyFilters() {
  const q = document.getElementById("searchInput").value.trim().toLowerCase();

  filteredWords = allWords.filter((item) => {
    const matchLevel = currentLevel === "ALL" || item.hsk === currentLevel;
    const matchTopic = currentTopic === "ALL" || inferTopic(item) === currentTopic;
    const matchQuery =
      !q ||
      item.w.toLowerCase().includes(q) ||
      item.p.toLowerCase().includes(q) ||
      item.m.toLowerCase().includes(q) ||
      item.ex.toLowerCase().includes(q) ||
      item.ext.toLowerCase().includes(q);
    return matchLevel && matchTopic && matchQuery;
  });

  renderWordList();
  if (filteredWords.length > 0) {
    if (!selectedWord || !filteredWords.includes(selectedWord)) {
      selectWord(filteredWords[0]);
    } else {
      renderDetail(selectedWord);
    }
  } else {
    document.getElementById("detailPanel").innerHTML =
      `<p class="empty-hint">Không tìm thấy từ phù hợp với bộ lọc hiện tại.</p>`;
  }
}

function renderWordList() {
  const container = document.getElementById("wordList");
  container.classList.toggle("pinyin-hidden", !showPinyin);

  const slice = filteredWords.slice(0, 120);
  container.innerHTML = slice
    .map((item) => {
      const isSel = selectedWord && getWordKey(selectedWord) === getWordKey(item);
      return `
        <div class="word-item ${isSel ? "selected" : ""}" data-key="${getWordKey(item)}">
          <div>
            <span class="hanzi-main">${item.w}</span>
            <span class="pinyin-text">${item.p}</span>
            <div class="muted">${item.m}</div>
          </div>
          <span class="hsk-tag">${item.hsk}</span>
        </div>
      `;
    })
    .join("");

  container.querySelectorAll(".word-item").forEach((el) => {
    el.addEventListener("click", () => {
      const found = slice.find((x) => getWordKey(x) === el.dataset.key);
      if (found) selectWord(found);
    });
  });
}

function selectWord(item) {
  selectedWord = item;
  renderWordList();
  renderDetail(item);
}

function renderDetail(item) {
  const panel = document.getElementById("detailPanel");
  panel.classList.toggle("pinyin-hidden", !showPinyin);

  const chars = [...item.w].filter((ch) => /[\u4e00-\u9fff]/.test(ch));
  const charCardsHtml = chars
    .map((ch) => {
      const hint = RADICAL_HINTS[ch] || "Ký tự cấu thành từ ghép — bấm vào từ liên quan để mở rộng.";
      return `<div class="char-card"><strong>${ch}</strong> · <span class="muted">${hint}</span></div>`;
    })
    .join("");

  const primaryChar = chars[0];
  const familyWords = primaryChar
    ? findWordsWithChar(primaryChar).filter((x) => getWordKey(x) !== getWordKey(item))
    : [];

  const familyHtml =
    familyWords.length > 0
      ? familyWords
          .map(
            (fw) =>
              `<button class="related-chip" data-key="${getWordKey(fw)}">${fw.w} (${fw.m})</button>`
          )
          .join("")
      : `<span class="muted">Chưa có thêm từ ghép chung ký tự đầu trong bộ lọc.</span>`;

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
      <span class="hsk-tag">${item.hsk} · ${inferTopic(item)}</span>
      <button class="btn-secondary" id="speakWordBtn">🔊 Đọc từ</button>
    </div>

    <p class="detail-hanzi">${item.w} <span class="pinyin-text" style="font-size:1.2rem;">${item.p}</span></p>
    <p style="font-size:1.05rem;font-weight:600;margin:6px 0 0;">${item.m}</p>

    <div class="section-block">
      <div class="section-title">Ngữ cảnh câu ví dụ</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div>
          <div style="font-size:1.15rem;font-weight:600;">${item.ex}</div>
          <div class="example-pinyin" style="color:var(--primary);font-size:0.92rem;">${item.exp}</div>
          <div class="muted">${item.ext}</div>
        </div>
        <button class="btn-secondary" id="speakExBtn">🔊 Câu</button>
      </div>
    </div>

    <div class="section-block">
      <div class="section-title">Phân tích chữ Hán cấu thành</div>
      <div class="char-chips">${charCardsHtml}</div>
    </div>

    <div class="section-block">
      <div class="section-title">Mở rộng theo từ gốc (${primaryChar || item.w})</div>
      <div class="related-chips">${familyHtml}</div>
    </div>
  `;

  document.getElementById("speakWordBtn").addEventListener("click", () => speakChinese(item.w));
  document.getElementById("speakExBtn").addEventListener("click", () => speakChinese(item.ex));

  panel.querySelectorAll(".related-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = allWords.find((x) => getWordKey(x) === btn.dataset.key);
      if (target) selectWord(target);
    });
  });
}

function buildSrsQueue() {
  const lvl = document.getElementById("srsLevelFilter").value;
  const now = Date.now();
  const pool = allWords.filter((item) => lvl === "ALL" || item.hsk === lvl);
  const due = pool.filter((item) => {
    const p = progress[getWordKey(item)];
    return !p || !p.nextReview || p.nextReview <= now;
  });
  srsQueue = due.length > 0 ? due : pool;
  srsIndex = 0;
  srsReveal = false;
  renderSrsCard();
}

function rateSrs(qualityDays) {
  const item = srsQueue[srsIndex];
  if (!item) return;
  const key = getWordKey(item);
  const prev = progress[key] || { reps: 0 };
  const nextReps = qualityDays >= 3 ? prev.reps + 1 : 0;

  progress[key] = {
    reps: nextReps,
    intervalDays: qualityDays,
    nextReview: Date.now() + qualityDays * 24 * 60 * 60 * 1000
  };
  saveProgress();

  srsIndex = (srsIndex + 1) % srsQueue.length;
  srsReveal = false;
  renderSrsCard();
}

function renderSrsCard() {
  const wrap = document.getElementById("srsCardContainer");
  if (!srsQueue.length) {
    wrap.innerHTML = `<div class="srs-card"><p>Không có thẻ nào trong nhóm này.</p></div>`;
    return;
  }
  const item = srsQueue[srsIndex];
  wrap.innerHTML = `
    <div class="srs-card">
      <span class="hsk-tag">${item.hsk} · Thẻ ${srsIndex + 1}/${srsQueue.length}</span>
      <div class="srs-hanzi">${item.w}</div>
      <button class="btn-secondary" id="srsAudioBtn">🔊 Nghe phát âm</button>

      ${
        srsReveal
          ? `
        <div class="section-block" style="text-align:left;">
          <div><strong>Pinyin:</strong> <span style="color:var(--primary);">${item.p}</span></div>
          <div><strong>Nghĩa:</strong> ${item.m}</div>
          <div style="margin-top:8px;"><strong>Ví dụ:</strong> ${item.ex} (${item.exp}) — ${item.ext}</div>
        </div>
        <div class="srs-actions">
          <button class="btn-secondary" onclick="rateSrs(0.25)">Quên (ôn lại sớm)</button>
          <button class="btn-secondary" onclick="rateSrs(1)">Khó (1 ngày)</button>
          <button class="btn-primary" onclick="rateSrs(4)">Tốt (4 ngày)</button>
          <button class="btn-primary" onclick="rateSrs(10)">Dễ (10 ngày)</button>
        </div>
      `
          : `
        <div class="srs-actions">
          <button class="btn-primary" id="revealBtn">Hiện đáp án & ngữ cảnh</button>
        </div>
      `
      }
    </div>
  `;

  document.getElementById("srsAudioBtn").addEventListener("click", () => speakChinese(item.w));
  const revealBtn = document.getElementById("revealBtn");
  if (revealBtn) {
    revealBtn.addEventListener("click", () => {
      srsReveal = true;
      renderSrsCard();
    });
  }
}

window.rateSrs = rateSrs;

function generateKeywordOutline() {
  const topic = document.getElementById("outlineTopic").value;
  const level = document.getElementById("outlineLevel").value;
  const candidates = allWords.filter(
    (item) => item.hsk === level && inferTopic(item) === topic
  );
  const pool = candidates.length >= 5 ? candidates : allWords.filter((item) => item.hsk === level);
  const picked = pool.slice(0, 6);

  const kwBadges = picked
    .map((x) => `<strong>${x.w}</strong> (${x.p} – ${x.m})`)
    .join(" · ");

  document.getElementById("outlineResult").innerHTML = `
    <div class="outline-step">
      <strong>1. Từ khóa neo ý (${level} · ${topic}):</strong>
      <div style="margin-top:6px;">${kwBadges}</div>
    </div>
    <div class="outline-step">
      <strong>2. Mở bài (30 giây):</strong> Nêu quan điểm hoặc tình huống gắn với chủ đề bằng 1–2 từ khóa đầu.
    </div>
    <div class="outline-step">
      <strong>3. Thân bài (90 giây):</strong> Phát triển 2 luận điểm/ví dụ thực tế; thử đặt câu tương tự cấu trúc câu ví dụ của từ khóa.
    </div>
    <div class="outline-step">
      <strong>4. Kết bài (30 giây):</strong> Tóm tắt thông điệp chính và bài học rút ra, nói trôi chảy không nhìn bản dịch.
    </div>
  `;
}

function initTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
      if (btn.dataset.tab === "srs") buildSrsQueue();
    });
  });
}

function initEvents() {
  document.querySelectorAll("#levelButtons .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#levelButtons .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      currentLevel = chip.dataset.level;
      applyFilters();
    });
  });

  document.getElementById("topicSelect").addEventListener("change", (e) => {
    currentTopic = e.target.value;
    applyFilters();
  });

  document.getElementById("searchInput").addEventListener("input", () => applyFilters());

  document.getElementById("togglePinyinBtn").addEventListener("click", () => {
    showPinyin = !showPinyin;
    renderWordList();
    if (selectedWord) renderDetail(selectedWord);
  });

  document.getElementById("srsLevelFilter").addEventListener("change", () => buildSrsQueue());
  document.getElementById("generateOutlineBtn").addEventListener("click", () => generateKeywordOutline());

  document.getElementById("jsonFileInput").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed) || parsed.length === 0) {
          throw new Error("File JSON phải là một mảng từ vựng.");
        }
        allWords = parsed;
        updateStats();
        applyFilters();
        buildSrsQueue();
        document.getElementById("loaderStatus").textContent =
          `Đã nạp thành công ${allWords.length} từ từ file ${file.name}.`;
      } catch (err) {
        document.getElementById("loaderStatus").textContent = `Lỗi đọc file: ${err.message}`;
      }
    };
    reader.readAsText(file, "utf-8");
  });
}

async function boot() {
  initTabs();
  initEvents();

  try {
    const res = await fetch("hsk-data.json");
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        allWords = data;
      }
    }
  } catch {
    // Dùng dữ liệu mẫu khi chạy local không có server hoặc chưa có hsk-data.json
  }

  if (!allWords.length) {
    allWords = SAMPLE_WORDS;
  }

  updateStats();
  applyFilters();
  generateKeywordOutline();
}

boot();
