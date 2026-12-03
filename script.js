// 한 줄 가계부 - script.js
// 3단계: 빈 칸이 있으면 알림, 추가 후 내용·금액 칸 비우고 내용 칸으로 커서 이동,
//        날짜 칸은 처음부터 오늘 날짜.
// 4단계: 항목 삭제 버튼, 총수입·총지출·잔액 요약.
// 5단계: Supabase 이메일 회원가입 / 로그인 / 로그아웃 (로그인은 새로고침해도 유지).
// 6단계: 추가·목록 조회를 Supabase transactions 테이블로.
// 7단계: 삭제·전체 삭제도 Supabase transactions 테이블에서 지우기.
// 8단계: 불러오는 동안 '⏳ 불러오는 중...', 저장하는 동안 추가 버튼 '저장 중...'.
// 9단계: 해외 결제 금액(USD/JPY/EUR)을 환율로 원화 변환해서 금액칸에 자동 입력.
// 10단계: 구분(지출/수입)에 따라 카테고리 목록이 바뀜 + 카테고리 선택칸에도 이모지.
// 11단계: Chart.js 도넛 차트로 카테고리별 지출 합계 (처음 한 번 만들고 이후엔 update()).
// 12단계: 맨 위 월 선택칸 — 고른 달의 내역·건수·합계·차트만 보이기 (전체 내역은 그대로).

// ===== Supabase 연결 정보 =====
// Supabase 대시보드 > Project Settings > API 에서 복사해서 따옴표 안에 붙여넣으세요.
const SUPABASE_URL = "https://crnyrobugejhntenoikl.supabase.co"; // 예: "https://abcdefgh.supabase.co"
const SUPABASE_KEY = "sb_publishable_V2fa1rAyQDo2n_ogpogVLQ_oD7Wi1N-"; // Publishable key (sb_publishable_... 또는 anon public 키)

// ===== 화면 요소 가져오기 =====
const dateInput = document.getElementById("date");
const categorySelect = document.getElementById("category");
const descriptionInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const addBtn = document.getElementById("add-btn");
const entryList = document.getElementById("entry-list");
const emptyMessage = document.getElementById("empty-message");
const listLoading = document.getElementById("list-loading");
const totalIncomeEl = document.getElementById("total-income");
const totalExpenseEl = document.getElementById("total-expense");
const balanceEl = document.getElementById("balance");
const balanceWarning = document.getElementById("balance-warning");
const entryCount = document.getElementById("entry-count");
const clearBtn = document.getElementById("clear-btn");

// ===== 내역 저장소 =====
// Supabase에서 불러온 내 내역을 화면에 그리기 위해 담아 두는 배열
// 내역 1건 = { id, date, type, category, description, amount }
// 예: { id: 12, date: "2026-11-26", type: "expense",
//       category: "식비", description: "점심 김밥", amount: 4500 }
const entries = [];

// 지금 로그인한 사용자 ID (로그아웃 상태면 null)
let currentUserId = null;

// 구분 값을 화면에 보일 글자로 바꾸기
const TYPE_LABEL = {
  expense: "지출",
  income: "수입",
};

// 구분(지출/수입)마다 고를 수 있는 카테고리
const CATEGORIES = {
  expense: ["식비", "교통", "쇼핑", "생활", "기타"],
  income: ["월급", "용돈", "기타"],
};

// 카테고리별 이모지 (목록과 카테고리 선택칸에 앞에 붙임)
const CATEGORY_EMOJI = {
  식비: "🍚",
  교통: "🚌",
  쇼핑: "🛍️",
  생활: "🏠",
  월급: "💰",
  용돈: "🎁",
  기타: "📦",
};

// ===== 구분에 맞게 카테고리 선택칸 다시 채우기 =====
// 화면에는 "🍚 식비"처럼 이모지와 함께 보이고, 저장되는 값은 "식비" 글자만.
function renderCategoryOptions(type) {
  const previous = categorySelect.value; // 바꾸기 전에 고른 카테고리
  const names = CATEGORIES[type];

  categorySelect.innerHTML = "";
  for (const name of names) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = (CATEGORY_EMOJI[name] || "📌") + " " + name;
    categorySelect.append(option);
  }

  // 전에 고른 카테고리가 새 목록에도 있으면(예: 기타) 그대로 유지, 없으면 첫 번째
  categorySelect.value = names.includes(previous) ? previous : names[0];
}

// 구분(지출/수입)을 바꿀 때마다 카테고리 목록 바꾸기
document.querySelectorAll('input[name="type"]').forEach(function (radio) {
  radio.addEventListener("change", function () {
    renderCategoryOptions(radio.value);
  });
});

// 처음 열었을 때도 지금 선택된 구분에 맞게 채우기
renderCategoryOptions(document.querySelector('input[name="type"]:checked').value);

// ===== 날짜 칸 기본값: 오늘 =====
function getToday() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

dateInput.value = getToday();

// ===== 월 선택칸: 처음에는 이번 달 =====
const monthInput = document.getElementById("month-filter");
monthInput.value = getToday().slice(0, 7); // "2026-12-03" → "2026-12"

// 달을 바꾸면 그 달 기준으로 목록·건수·요약·차트 다시 그리기
monthInput.addEventListener("change", function () {
  renderList();
});

// ===== 내역 1건을 목록 한 줄(li)로 만들기 =====
function createEntryItem(entry) {
  const isIncome = entry.type === "income";

  const li = document.createElement("li");
  li.className = "entry-item";

  // 왼쪽 위: 카테고리 배지 + 내용
  const info = document.createElement("div");
  info.className = "entry-info";

  const top = document.createElement("div");
  top.className = "entry-top";

  const categoryBadge = document.createElement("span");
  categoryBadge.className = "category-badge";
  const emoji = CATEGORY_EMOJI[entry.category] || "📌";
  categoryBadge.textContent = emoji + " " + entry.category;

  const description = document.createElement("span");
  description.className = "entry-desc";
  description.textContent = entry.description;

  top.append(categoryBadge, description);

  // 왼쪽 아래: 날짜 + 구분
  const bottom = document.createElement("div");
  bottom.className = "entry-bottom";

  const date = document.createElement("span");
  date.className = "entry-date";
  date.textContent = entry.date;

  const typeLabel = document.createElement("span");
  typeLabel.className = "entry-type " + entry.type;
  typeLabel.textContent = TYPE_LABEL[entry.type];

  bottom.append(date, typeLabel);

  info.append(top, bottom);

  // 오른쪽: 금액
  const amount = document.createElement("span");
  amount.className = "entry-amount " + entry.type;
  amount.textContent = (isIncome ? "+" : "-") + formatWon(entry.amount);

  // 맨 오른쪽: 삭제 버튼
  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "delete-btn";
  deleteBtn.textContent = "✕";
  deleteBtn.setAttribute("aria-label", entry.description + " 삭제");
  deleteBtn.addEventListener("click", function () {
    deleteEntry(entry.id, deleteBtn);
  });

  // 금액 + 삭제 버튼을 오른쪽에 나란히
  const right = document.createElement("div");
  right.className = "entry-right";
  right.append(amount, deleteBtn);

  li.append(info, right);
  return li;
}

// ===== 내역 1건 삭제 (Supabase에서 그 id 의 줄을 지움) =====
async function deleteEntry(id, button) {
  if (!db || !currentUserId) {
    alert("로그인한 뒤에 삭제할 수 있어요");
    return;
  }

  // 지우는 동안 그 줄의 ✕ 버튼 잠그기 (여러 번 눌림 방지)
  button.disabled = true;
  const { error } = await db
    .from("transactions")
    .delete()
    .eq("id", id); // id 가 같은 줄만 지우기 (RLS 덕분에 남의 내역은 못 지움)

  if (error) {
    button.disabled = false;
    alert("삭제하지 못했어요.\n" + error.message);
    return;
  }

  // 삭제 성공 → 내 내역 다시 불러오기
  await loadEntries();
}

// ===== 금액을 "12,345원" 모양으로 =====
function formatWon(number) {
  return number.toLocaleString("ko-KR") + "원";
}

// ===== 월 선택: 고른 달의 내역만 골라내기 =====
// 전체 내역(entries)은 그대로 두고, 화면에 보여줄 때만 걸러서 쓴다.
function getVisibleEntries() {
  const month = monthInput.value; // 예: "2026-12"
  if (!month) return entries; // 월 칸을 비우면 전체 보이기

  return entries.filter(function (entry) {
    return entry.date.startsWith(month); // "2026-12-03" 은 "2026-12" 로 시작
  });
}

// ===== 총수입·총지출·잔액 다시 계산해서 보여주기 (고른 달 기준) =====
function renderSummary(visible) {
  let totalIncome = 0;
  let totalExpense = 0;

  for (const entry of visible) {
    if (entry.type === "income") {
      totalIncome += entry.amount;
    } else {
      totalExpense += entry.amount;
    }
  }

  const balance = totalIncome - totalExpense;

  totalIncomeEl.textContent = formatWon(totalIncome);
  totalExpenseEl.textContent = formatWon(totalExpense);
  balanceEl.textContent = formatWon(balance); // 음수면 자동으로 "-" 붙음

  // 잔액이 마이너스면 빨강, 아니면 기본색
  balanceEl.classList.toggle("negative", balance < 0);

  // 잔액이 마이너스면 경고 문구 보이기, 아니면 숨기기
  balanceWarning.hidden = balance >= 0;
}

// ===== 저장된 내역으로 목록 다시 그리기 (고른 달만) =====
function renderList() {
  // 고른 달의 내역만 골라내기
  const visible = getVisibleEntries();

  entryList.innerHTML = "";

  // 최근에 추가한 내역이 맨 위에 오도록 뒤에서부터 그리기
  for (let i = visible.length - 1; i >= 0; i--) {
    entryList.append(createEntryItem(visible[i]));
  }

  // 이 기간에 내역이 없을 때만 안내 문구 보이기
  // (단, '불러오는 중...'이 보이는 동안에는 같이 보이지 않게 숨김)
  emptyMessage.hidden = visible.length > 0 || !listLoading.hidden;

  // 수입·지출 건수 세기 (고른 달 기준)
  let incomeCount = 0;
  let expenseCount = 0;

  for (const entry of visible) {
    if (entry.type === "income") {
      incomeCount++;
    } else {
      expenseCount++;
    }
  }

  entryCount.textContent =
    `내역 ${visible.length}건 - 수입 ${incomeCount}건, 지출 ${expenseCount}건`;

  // 이 기간에 내역이 없을 땐 숨기기 ("이 기간의 내역이 없어요"가 대신 보이니까)
  entryCount.hidden = visible.length === 0;

  // 전체 삭제 버튼은 모든 달을 지우므로, 전체 내역이 하나라도 있으면 보이기
  clearBtn.hidden = entries.length === 0;

  // 목록이 바뀔 때마다 요약도 같이 갱신 (고른 달 기준)
  renderSummary(visible);

  // 카테고리별 지출 차트도 같이 갱신 (고른 달 기준)
  renderChart(visible);
}

// =====================================================================
// ===== 카테고리별 지출 도넛 차트 (Chart.js) =====
// =====================================================================

const chartWrap = document.getElementById("chart-wrap");
const chartEmpty = document.getElementById("chart-empty");
const chartCanvas = document.getElementById("category-chart");

// 지출 카테고리별 조각 색
const CATEGORY_COLORS = {
  식비: "#f59e0b", // 주황
  교통: "#3b82f6", // 파랑
  쇼핑: "#ec4899", // 분홍
  생활: "#10b981", // 초록
  기타: "#8b5cf6", // 보라
};
const DEFAULT_COLOR = "#9ca3af"; // 목록에 없는 카테고리는 회색

// 차트는 처음 한 번만 만들고, 그다음부터는 이 변수에 담아 둔 차트를 update() 한다
let categoryChart = null;

// 지출만 모아서 카테고리별 합계 구하기 → { labels, values, colors }
function getExpenseTotals(visible) {
  const totals = {};
  for (const entry of visible) {
    if (entry.type !== "expense") continue; // 수입은 빼기
    totals[entry.category] = (totals[entry.category] || 0) + entry.amount;
  }

  // 정해 둔 지출 카테고리 순서대로, 그다음 목록에 없는 카테고리
  const order = CATEGORIES.expense.concat(
    Object.keys(totals).filter(function (name) {
      return !CATEGORIES.expense.includes(name);
    })
  );

  const labels = [];
  const values = [];
  const colors = [];
  for (const name of order) {
    if (!totals[name]) continue; // 쓴 돈이 없는 카테고리는 조각을 만들지 않음
    labels.push((CATEGORY_EMOJI[name] || "📌") + " " + name);
    values.push(totals[name]);
    colors.push(CATEGORY_COLORS[name] || DEFAULT_COLOR);
  }
  return { labels: labels, values: values, colors: colors };
}

function renderChart(visible) {
  // Chart.js를 못 불러왔으면 차트 대신 안내만
  if (typeof Chart === "undefined") {
    chartWrap.hidden = true;
    chartEmpty.hidden = false;
    chartEmpty.textContent = "차트를 불러오지 못했어요. 인터넷 연결을 확인해주세요.";
    return;
  }

  const { labels, values, colors } = getExpenseTotals(visible);
  const hasData = values.length > 0;

  // 지출이 없으면 차트 숨기고 안내 문구
  chartWrap.hidden = !hasData;
  chartEmpty.hidden = hasData;
  if (!hasData) return;

  if (!categoryChart) {
    // ----- 처음 한 번만: 차트 만들기 -----
    categoryChart = new Chart(chartCanvas, {
      type: "doughnut",
      data: {
        labels: labels,
        datasets: [
          {
            data: values,
            backgroundColor: colors, // 조각마다 다른 색
            borderColor: "#ffffff",
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false, // .chart-wrap 높이에 맞추기
        cutout: "60%", // 가운데 구멍 크기
        plugins: {
          legend: {
            position: "bottom",
            labels: { boxWidth: 12, padding: 14 },
          },
          tooltip: {
            callbacks: {
              // 마우스를 올리면 "🍚 식비: 12,000원 (35%)" 처럼
              label: function (context) {
                const value = context.parsed;
                const sum = context.dataset.data.reduce(function (a, b) {
                  return a + b;
                }, 0);
                const percent = Math.round((value / sum) * 100);
                return ` ${context.label}: ${formatWon(value)} (${percent}%)`;
              },
            },
          },
        },
      },
    });
  } else {
    // ----- 그다음부터: 데이터만 바꾸고 update() -----
    categoryChart.data.labels = labels;
    categoryChart.data.datasets[0].data = values;
    categoryChart.data.datasets[0].backgroundColor = colors;
    categoryChart.update();
  }
}

// ===== Supabase에서 내 내역 불러오기 =====
// RLS 정책 덕분에 select 하면 자동으로 "내 user_id" 내역만 온다.
async function loadEntries() {
  if (!db || !currentUserId) return;

  // 불러오는 동안: '⏳ 불러오는 중...' 보이고, '이 기간의 내역이 없어요'는 숨기기
  listLoading.hidden = false;
  emptyMessage.hidden = true;

  try {
    const { data, error } = await db
      .from("transactions")
      .select("id, date, type, category, description, amount")
      .order("id", { ascending: true }); // 저장한 순서대로 (화면에는 최근 것이 맨 위)

    if (error) {
      alert("내역을 불러오지 못했어요.\n" + error.message);
      return;
    }

    // 배열 내용을 불러온 내역으로 통째로 바꾸기
    entries.length = 0;
    entries.push(...data);
  } catch (err) {
    // 인터넷이 끊기는 등 예상 못 한 문제
    alert("내역을 불러오지 못했어요.\n" + err.message);
  } finally {
    // 성공하든 실패하든 '불러오는 중...' 숨기고 목록 다시 그리기
    listLoading.hidden = true;
    renderList();
  }
}

// ===== "추가" 버튼 클릭 =====
addBtn.addEventListener("click", async function () {
  const date = dateInput.value;
  const type = document.querySelector('input[name="type"]:checked').value;
  const category = categorySelect.value;
  const description = descriptionInput.value.trim();
  const amountText = amountInput.value.trim();

  // 하나라도 비어 있으면 추가하지 않고 알림
  if (!date || !type || !category || !description || !amountText) {
    alert("모든 항목을 입력해주세요");
    return;
  }

  // 금액은 1원 이상의 정수만
  const amount = Number(amountText);
  if (!Number.isInteger(amount) || amount <= 0) {
    alert("금액은 1원 이상의 숫자로 입력해주세요");
    amountInput.focus();
    return;
  }

  if (!db || !currentUserId) {
    alert("로그인한 뒤에 추가할 수 있어요");
    return;
  }

  // 내역 1건을 Supabase transactions 테이블에 저장
  // 저장하는 동안 버튼을 잠그고 글자를 '저장 중...'으로 (두 번 저장되는 것 막기)
  addBtn.disabled = true;
  addBtn.textContent = "저장 중...";

  let error = null;
  try {
    const result = await db.from("transactions").insert({
      user_id: currentUserId,
      date: date,
      type: type,
      category: category,
      description: description,
      amount: amount,
    });
    error = result.error;
  } catch (err) {
    // 인터넷이 끊기는 등 예상 못 한 문제도 실패로 처리
    error = err;
  } finally {
    // 성공하든 실패하든 버튼은 항상 원래대로
    addBtn.disabled = false;
    addBtn.textContent = "추가";
  }

  if (error) {
    // 실패하면 입력한 내용은 그대로 두고 에러만 알려주기
    alert("저장하지 못했어요.\n" + error.message);
    return;
  }

  // 다른 달 날짜로 추가했다면, 방금 추가한 내역이 보이도록 그 달로 바꾸기
  if (monthInput.value && !date.startsWith(monthInput.value)) {
    monthInput.value = date.slice(0, 7);
  }

  // 저장 성공 → 내 내역 다시 불러오기
  await loadEntries();

  // 내용·금액·해외 금액 칸 비우고, 내용 칸으로 커서 이동
  descriptionInput.value = "";
  amountInput.value = "";
  fxAmountInput.value = "";
  descriptionInput.focus();
});

// 내용 칸에서 Enter → 금액 칸으로 이동
descriptionInput.addEventListener("keydown", function (event) {
  if (event.key === "Enter") {
    event.preventDefault();
    amountInput.focus();
  }
});

// 금액 칸에서 Enter → 추가
amountInput.addEventListener("keydown", function (event) {
  if (event.key === "Enter") {
    event.preventDefault();
    addBtn.click();
  }
});

// =====================================================================
// ===== 해외 결제 → 원화 변환 =====
// =====================================================================

const fxCurrencySelect = document.getElementById("fx-currency");
const fxAmountInput = document.getElementById("fx-amount");
const fxBtn = document.getElementById("fx-btn");
const fxRateText = document.getElementById("fx-rate");

// 고른 통화 1단위가 원화로 얼마인지 가져오기 (예: USD → 1334.9)
async function fetchKrwRate(currency) {
  const url = `https://api.frankfurter.dev/v1/latest?base=${currency}&symbols=KRW`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("환율 서버 응답 오류 (" + response.status + ")");
  }

  const data = await response.json();
  const rate = data.rates && data.rates.KRW;
  if (typeof rate !== "number") {
    throw new Error("환율 정보를 찾을 수 없어요");
  }
  return rate;
}

// "환율 적용" 버튼 클릭
fxBtn.addEventListener("click", async function () {
  const currency = fxCurrencySelect.value;
  const fxText = fxAmountInput.value.trim();

  // 해외 금액이 비어 있으면 알림
  if (!fxText) {
    alert("해외 금액을 입력해주세요");
    fxAmountInput.focus();
    return;
  }

  // 0보다 큰 숫자만 (해외 금액은 12.99 처럼 소수점 가능)
  const fxAmount = Number(fxText);
  if (!Number.isFinite(fxAmount) || fxAmount <= 0) {
    alert("해외 금액은 0보다 큰 숫자로 입력해주세요");
    fxAmountInput.focus();
    return;
  }

  // 가져오는 동안 버튼 잠그기
  fxBtn.disabled = true;
  fxBtn.textContent = "가져오는 중...";

  try {
    const rate = await fetchKrwRate(currency);

    // 원화로 계산하고 반올림해서 금액칸에 넣기
    amountInput.value = Math.round(fxAmount * rate);

    // 적용된 환율을 작게 표시 (예: 1 USD = 1,334.9원)
    fxRateText.textContent =
      `1 ${currency} = ${rate.toLocaleString("ko-KR", { maximumFractionDigits: 4 })}원`;
    fxRateText.hidden = false;
  } catch (err) {
    alert("환율을 가져오지 못했어요.\n" + err.message);
  } finally {
    // 성공하든 실패하든 버튼은 원래대로
    fxBtn.disabled = false;
    fxBtn.textContent = "환율 적용";
  }
});

// 해외 금액 칸에서 Enter → 환율 적용
fxAmountInput.addEventListener("keydown", function (event) {
  if (event.key === "Enter") {
    event.preventDefault();
    fxBtn.click();
  }
});

// ===== "전체 삭제" 버튼 클릭 =====
clearBtn.addEventListener("click", async function () {
  if (!db || !currentUserId) {
    alert("로그인한 뒤에 삭제할 수 있어요");
    return;
  }

  // 실수로 누르는 걸 막기 위해 한 번 더 확인
  // 월 선택과 상관없이 모든 달이 지워진다는 걸 분명히 알려주기
  const ok = confirm(
    `다른 달을 포함한 모든 내역을 지울까요?\n(전체 ${entries.length}건 · 삭제하면 되돌릴 수 없어요)`
  );
  if (!ok) return;

  // 로그인한 사용자(user_id 가 내 ID)의 내역만 모두 지우기
  clearBtn.disabled = true;
  const { error } = await db
    .from("transactions")
    .delete()
    .eq("user_id", currentUserId);
  clearBtn.disabled = false;

  if (error) {
    alert("전체 삭제하지 못했어요.\n" + error.message);
    return;
  }

  // 삭제 성공 → 내 내역 다시 불러오기 (빈 목록이 됨)
  await loadEntries();
  descriptionInput.focus();
});

// 처음 열었을 때 목록 상태 맞추기
renderList();


// =====================================================================
// ===== 로그인 / 회원가입 (Supabase Auth) =====
// =====================================================================

// ----- 로그인 관련 화면 요소 -----
const loadingMessage = document.getElementById("loading-message");
const authView = document.getElementById("auth-view");
const appView = document.getElementById("app-view");
const userBar = document.getElementById("user-bar");
const userEmailEl = document.getElementById("user-email");
const logoutBtn = document.getElementById("logout-btn");
const authForm = document.getElementById("auth-form");
const authEmailInput = document.getElementById("auth-email");
const authPasswordInput = document.getElementById("auth-password");
const authMessage = document.getElementById("auth-message");
const loginBtn = document.getElementById("login-btn");
const signupBtn = document.getElementById("signup-btn");

// ----- Supabase 연결 (변수 이름: db) -----
// CDN이 전역 변수 supabase 를 만들어 주고, 거기서 createClient 로 연결을 만든다.
// 로그인 정보는 브라우저(localStorage)에 자동 저장돼서 새로고침해도 유지된다.
let db = null;
if (typeof supabase === "undefined") {
  showAuthView();
  showAuthMessage("Supabase 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인해주세요.", "error");
  setAuthButtonsDisabled(true);
} else if (!SUPABASE_URL || !SUPABASE_KEY) {
  showAuthView();
  showAuthMessage("script.js 맨 위의 SUPABASE_URL, SUPABASE_KEY를 먼저 채워주세요.", "error");
  setAuthButtonsDisabled(true);
} else {
  db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  // 로그인 상태가 바뀔 때마다 실행됨
  // (처음 열었을 때 / 로그인 / 로그아웃 / 새로고침 후 저장된 로그인 복원 모두 여기로 옴)
  db.auth.onAuthStateChange(function (event, session) {
    const newUserId = session ? session.user.id : null;

    if (!newUserId) {
      // 로그아웃 상태 → 화면의 내역 비우기
      // (다른 사람이 이어서 로그인해도 이전 내역이 안 보이도록)
      currentUserId = null;
      entries.length = 0;
      renderList();
    } else if (newUserId !== currentUserId) {
      // 새로 로그인했거나, 새로고침 후 로그인이 복원됨 → 내 내역 불러오기
      // (같은 사람이면 다시 불러오지 않음: 토큰 갱신 때마다 불러오는 것 방지)
      currentUserId = newUserId;
      // 이 함수 안에서 바로 Supabase를 부르면 멈출 수 있어서, 살짝 뒤로 미뤄서 실행
      setTimeout(loadEntries, 0);
    }

    updateView(session);
  });
}

// ----- 로그인 여부에 따라 화면 바꾸기 -----
function updateView(session) {
  if (session) {
    // 로그인 됨 → 가계부 화면 + 로그아웃 버튼
    loadingMessage.hidden = true;
    authView.hidden = true;
    appView.hidden = false;
    userBar.hidden = false;
    userEmailEl.textContent = "👤 " + session.user.email; // 예: 👤 me@example.com
  } else {
    // 로그인 안 됨 → 로그인/회원가입 화면
    showAuthView();
  }
}

function showAuthView() {
  loadingMessage.hidden = true;
  appView.hidden = true;
  userBar.hidden = true;
  userEmailEl.textContent = "";
  authView.hidden = false;
}

// ----- 안내 문구 보이기/숨기기 (type: "error" 빨강, "success" 초록) -----
function showAuthMessage(text, type) {
  authMessage.textContent = text;
  authMessage.className = "auth-message " + type;
  authMessage.hidden = false;
}

function hideAuthMessage() {
  authMessage.hidden = true;
  authMessage.textContent = "";
}

// ----- 처리 중에는 버튼을 눌러도 반응하지 않게 -----
function setAuthButtonsDisabled(disabled) {
  loginBtn.disabled = disabled;
  signupBtn.disabled = disabled;
}

// ----- 입력값 확인 (통과하면 { email, password }, 아니면 null) -----
function readAuthInputs() {
  const email = authEmailInput.value.trim();
  const password = authPasswordInput.value;

  if (!email || !password) {
    showAuthMessage("이메일과 비밀번호를 모두 입력해주세요", "error");
    (email ? authPasswordInput : authEmailInput).focus();
    return null;
  }
  if (password.length < 6) {
    showAuthMessage("비밀번호는 6자 이상이어야 해요.", "error");
    authPasswordInput.focus();
    return null;
  }
  return { email: email, password: password };
}

// ----- Supabase 에러를 쉬운 한국어로 바꾸기 -----
// error.code(에러 종류 이름)로 먼저 찾고, code가 없으면 영어 문구로 찾는다.
// 어느 쪽에도 해당하지 않는 모르는 에러는 원래 문구를 그대로 보여준다.
function toKoreanError(error) {
  const code = error.code || "";
  const message = error.message || "";

  // 비밀번호가 틀림 (영어: "Invalid login credentials")
  // Supabase는 보안 때문에 "없는 이메일"과 "틀린 비밀번호"를 구분하지 않고 같은 에러를 줌
  if (code === "invalid_credentials" || message.includes("Invalid login credentials")) {
    return "이메일 또는 비밀번호가 틀렸어요. 다시 확인해주세요.";
  }

  // 이미 가입한 이메일 (영어: "User already registered")
  if (code === "user_already_exists" || message.includes("already registered")) {
    return "이미 가입한 이메일이에요. 로그인해주세요.";
  }

  // 비밀번호가 6자보다 짧음 (영어: "Password should be at least 6 characters")
  if (code === "weak_password" || message.includes("at least 6 characters")) {
    return "비밀번호는 6자 이상이어야 해요.";
  }

  // 이메일 인증 전에 로그인 시도 (영어: "Email not confirmed")
  if (code === "email_not_confirmed" || message.includes("Email not confirmed")) {
    return "아직 이메일 인증이 안 됐어요. 받은 메일의 링크를 먼저 눌러주세요.";
  }

  // 이메일 형식이 이상함
  if (code === "email_address_invalid") {
    return "이메일 주소 형식이 올바르지 않아요.";
  }

  // 너무 자주 시도함
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") {
    return "요청이 너무 많아요. 잠시 후 다시 시도해주세요.";
  }

  // 모르는 에러 → 원래 문구 그대로
  return message;
}

// ----- 로그인 (로그인 버튼 클릭 또는 비밀번호 칸에서 Enter) -----
authForm.addEventListener("submit", async function (event) {
  event.preventDefault(); // 폼 제출로 페이지가 새로고침되는 것 막기
  if (!db) return;

  hideAuthMessage();
  const inputs = readAuthInputs();
  if (!inputs) return;

  setAuthButtonsDisabled(true);
  const { error } = await db.auth.signInWithPassword(inputs);
  setAuthButtonsDisabled(false);

  if (error) {
    showAuthMessage(toKoreanError(error), "error");
    return;
  }

  // 성공하면 onAuthStateChange 가 알아서 가계부 화면으로 바꿔줌
  authPasswordInput.value = "";
});

// ----- 회원가입 -----
signupBtn.addEventListener("click", async function () {
  if (!db) return;

  hideAuthMessage();
  const inputs = readAuthInputs();
  if (!inputs) return;

  // 인증 메일의 링크를 누르면 돌아올 주소 (http/https 로 열었을 때만)
  const redirectTo = location.protocol.startsWith("http")
    ? location.origin + location.pathname
    : undefined;

  setAuthButtonsDisabled(true);
  const { data, error } = await db.auth.signUp({
    email: inputs.email,
    password: inputs.password,
    options: { emailRedirectTo: redirectTo },
  });
  setAuthButtonsDisabled(false);

  if (error) {
    showAuthMessage(toKoreanError(error), "error");
    return;
  }

  // 이메일 인증을 켜 둔 경우, 이미 가입된 이메일이면 에러 대신 빈 identities 가 옴
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    showAuthMessage("이미 가입한 이메일이에요. 로그인해주세요.", "error");
    return;
  }

  if (!data.session) {
    // 이메일 인증이 켜져 있음 → 메일 확인 후 로그인해야 함
    showAuthMessage(
      "가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해주세요.",
      "success"
    );
    authPasswordInput.value = "";
  }
  // data.session 이 있으면(이메일 인증 꺼짐) 바로 로그인된 상태
  // → onAuthStateChange 가 가계부 화면으로 바꿔줌
});

// ----- 로그아웃 -----
logoutBtn.addEventListener("click", async function () {
  if (!db) return;

  logoutBtn.disabled = true;
  const { error } = await db.auth.signOut();
  logoutBtn.disabled = false;

  if (error) {
    alert("로그아웃 중 문제가 생겼어요: " + error.message);
  }
  // 성공하면 onAuthStateChange("SIGNED_OUT") 가 로그인 화면으로 바꿔줌
});
