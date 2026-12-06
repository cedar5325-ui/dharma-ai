const url = String(process.env.SUPABASE_URL || "")
  .replace(/\/+$/, "");

const key = String(
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

const APPLY = process.env.APPLY === "1";

if (!url || !key) {
  throw new Error("Supabase 환경변수가 없습니다.");
}

const mergeSubjects = new Set([
  "공통과학",
  "과학과제연구",
  "과학탐구",
  "생태와 환경",
  "생활과 과학",
  "융합과학",
  "환경",
]);

const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
};

const allRows = [];
const PAGE_SIZE = 1000;

let from = 0;

while (true) {
  const response = await fetch(
    `${url}/rest/v1/dharma_materials?select=id,file_name,subject&order=id.asc`,
    {
      headers: {
        ...headers,
        Range: `${from}-${from + PAGE_SIZE - 1}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const rows = await response.json();

  allRows.push(...rows);

  if (rows.length < PAGE_SIZE) break;

  from += PAGE_SIZE;
}

const updates = [];

for (const row of allRows) {
  const original = String(row.subject || "");

  const subjects = original
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (!subjects.some((s) => mergeSubjects.has(s))) {
    continue;
  }

  const merged = [
    ...new Set(
      subjects.map((s) =>
        mergeSubjects.has(s) ? "과학" : s
      )
    ),
  ].join(", ");

  updates.push({
    id: row.id,
    file_name: row.file_name,
    from: original,
    to: merged,
  });
}

console.log(`전체 자료: ${allRows.length}개`);
console.log(`과학 통합 대상: ${updates.length}개`);

console.table(updates);

if (!APPLY) {
  console.log("현재는 미리보기(DRY RUN)입니다.");
  console.log("DB는 수정하지 않았습니다.");
} else {
  let count = 0;

  for (const item of updates) {
    const response = await fetch(
      `${url}/rest/v1/dharma_materials?id=eq.${item.id}`,
      {
        method: "PATCH",
        headers: {
          ...headers,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          subject: item.to,
        }),
      }
    );

    if (!response.ok) {
      throw new Error(await response.text());
    }

    const updated = await response.json();

    if (updated.length !== 1) {
      throw new Error(`수정 확인 실패: ${item.id}`);
    }

    count++;
  }

  console.log(`실제 과학 통합 완료: ${count}개`);
}