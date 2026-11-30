// 한 줄 가계부 - script.js
// 3단계: 빈 칸이 있으면 알림, 추가 후 내용·금액 칸 비우고 내용 칸으로 커서 이동,
//        날짜 칸은 처음부터 오늘 날짜.
// 4단계: 항목 삭제 버튼, 총수입·총지출·잔액 요약.
// (아직 브라우저 저장은 없음 — 새로고침하면 목록이 사라집니다.)

// ===== 화면 요소 가져오기 =====
const dateInput = document.getElementById("date");
const categorySelect = document.getElementById("category");
const descriptionInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const addBtn = document.getElementById("add-btn");
const entryList = document.getElementById("entry-list");
const emptyMessage = document.getElementById("empty-message");
const totalIncomeEl = document.getElementById("total-income");
const totalExpenseEl = document.getElementById("total-expense");
const balanceEl = document.getElementById("balance");
const balanceWarning = document.getElementById("balance-warning");
const entryCount = document.getElementById("entry-count");
const clearBtn = document.getElementById("clear-btn");

// ===== 내역 저장소 =====
// 내역 1건 = { id, date, type, category, description, amount }
// 예: { id: 1732600000000, date: "2026-11-26", type: "expense",
//       category: "식비", description: "점심 김밥", amount: 4500 }
const entries = [];

// 구분 값을 화면에 보일 글자로 바꾸기
const TYPE_LABEL = {
  expense: "지출",
  income: "수입",
};

// 카테고리별 이모지 (목록에 표시할 때 앞에 붙임)
const CATEGORY_EMOJI = {
  식비: "🍚",
  교통: "🚌",
  쇼핑: "🛍️",
  생활: "🏠",
  기타: "📦",
};

// ===== 날짜 칸 기본값: 오늘 =====
function getToday() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

dateInput.value = getToday();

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
    deleteEntry(entry.id);
  });

  // 금액 + 삭제 버튼을 오른쪽에 나란히
  const right = document.createElement("div");
  right.className = "entry-right";
  right.append(amount, deleteBtn);

  li.append(info, right);
  return li;
}

// ===== 내역 1건 삭제 =====
function deleteEntry(id) {
  const index = entries.findIndex(function (entry) {
    return entry.id === id;
  });
  if (index === -1) return;

  entries.splice(index, 1); // 배열에서 그 1건만 빼기
  renderList();
}

// ===== 금액을 "12,345원" 모양으로 =====
function formatWon(number) {
  return number.toLocaleString("ko-KR") + "원";
}

// ===== 총수입·총지출·잔액 다시 계산해서 보여주기 =====
function renderSummary() {
  let totalIncome = 0;
  let totalExpense = 0;

  for (const entry of entries) {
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

// ===== 저장된 내역으로 목록 다시 그리기 =====
function renderList() {
  entryList.innerHTML = "";

  // 최근에 추가한 내역이 맨 위에 오도록 뒤에서부터 그리기
  for (let i = entries.length - 1; i >= 0; i--) {
    entryList.append(createEntryItem(entries[i]));
  }

  // 내역이 없을 때만 안내 문구 보이기
  emptyMessage.hidden = entries.length > 0;

  // 수입·지출 건수 세기
  let incomeCount = 0;
  let expenseCount = 0;

  for (const entry of entries) {
    if (entry.type === "income") {
      incomeCount++;
    } else {
      expenseCount++;
    }
  }

  entryCount.textContent =
    `내역 ${entries.length}건 - 수입 ${incomeCount}건, 지출 ${expenseCount}건`;

  // 내역이 없을 땐 숨기기 ("아직 내역이 없어요"가 대신 보이니까)
  entryCount.hidden = entries.length === 0;

  // 전체 삭제 버튼도 내역이 있을 때만 보이기
  clearBtn.hidden = entries.length === 0;

  // 목록이 바뀔 때마다 요약도 같이 갱신
  renderSummary();
}

// ===== "추가" 버튼 클릭 =====
addBtn.addEventListener("click", function () {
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

  // 내역 1건 저장
  entries.push({
    id: Date.now(),
    date: date,
    type: type,
    category: category,
    description: description,
    amount: amount,
  });

  renderList();

  // 내용·금액 칸 비우고, 내용 칸으로 커서 이동
  descriptionInput.value = "";
  amountInput.value = "";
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

// ===== "전체 삭제" 버튼 클릭 =====
clearBtn.addEventListener("click", function () {
  // 실수로 누르는 걸 막기 위해 한 번 더 확인
  const ok = confirm(`내역 ${entries.length}건을 모두 삭제할까요?\n삭제하면 되돌릴 수 없어요.`);
  if (!ok) return;

  entries.length = 0; // 배열 비우기 (const라서 새 배열 대입 대신 길이를 0으로)
  renderList();
  descriptionInput.focus();
});

// 처음 열었을 때 목록 상태 맞추기
renderList();
