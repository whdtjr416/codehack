import { mockExams, scoreExam, validateChoices } from "../../../lib/exams/scoring";
import { quizKeys } from "../../../lib/server/exams/answers";
import { hasSameOrigin } from "../../../lib/server/request-origin";

export const dynamic = "force-dynamic";
const response = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.has("attempt"))
    return response({ error: "응시 기록을 저장하지 않습니다." }, 404);
  return response({ attempts: [] });
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return response({ error: "허용되지 않은 요청입니다." }, 403);
  if (Number(request.headers.get("content-length") || 0) > 20000)
    return response({ error: "요청이 너무 큽니다." }, 413);
  let data;
  try {
    const raw = await request.text();
    if (raw.length > 12000) return response({ error: "요청이 너무 큽니다." }, 413);
    data = JSON.parse(raw);
  } catch {
    return response({ error: "잘못된 요청입니다." }, 400);
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    return response({ error: "잘못된 요청입니다." }, 400);
  const exam = mockExams.find((e) => e.id === data.examId);
  if (!exam) return response({ error: "모의고사를 찾을 수 없습니다." }, 400);
  if (
    data.action === "review" &&
    exam.questionIds.includes(data.questionId) &&
    Number.isInteger(data.choice) &&
    data.choice >= 0 &&
    data.choice < 4
  ) {
    const key = quizKeys[data.questionId];
    return response({ ...key, choice: data.choice, correct: data.choice === key.answer });
  }
  if (
    data.action !== "submit" ||
    typeof data.attemptId !== "string" ||
    !/^[a-f0-9-]{36}$/.test(data.attemptId) ||
    !["learn", "exam"].includes(data.mode) ||
    !validateChoices(data.choices, exam.questionIds) ||
    typeof data.startedAt !== "string" ||
    !Number.isFinite(Date.parse(data.startedAt)) ||
    Date.parse(data.startedAt) > Date.now() + 60000
  )
    return response({ error: "응시 정보와 답안을 확인하세요." }, 400);
  return response({
    attemptId: data.attemptId,
    examId: exam.id,
    mode: data.mode,
    startedAt: new Date(data.startedAt).toISOString(),
    submittedAt: new Date().toISOString(),
    ...scoreExam(exam.questionIds, data.choices, quizKeys),
  });
}
