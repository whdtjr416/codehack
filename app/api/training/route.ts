import { challenges } from "../../../lib/content/ctf/challenges";
import { quizzes } from "../../../lib/content/catalog";
import { answers } from "../../../lib/server/ctf/answers";
import { ctfSolution } from "../../../lib/server/ctf/solutions";
import { quizKeys } from "../../../lib/server/exams/answers";
import { hasSameOrigin } from "../../../lib/server/request-origin";

export const dynamic = "force-dynamic";
const response = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  return response({ solved: [], notes: {}, weeks: [], completed: [], quiz: {} });
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return response({ error: "허용되지 않은 요청입니다." }, 403);
  if (Number(request.headers.get("content-length") || 0) > 40000)
    return response({ error: "요청이 너무 큽니다." }, 413);
  let data;
  try {
    const raw = await request.text();
    if (raw.length > 20000) return response({ error: "요청이 너무 큽니다." }, 413);
    data = JSON.parse(raw);
  } catch {
    return response({ error: "잘못된 요청입니다." }, 400);
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    return response({ error: "잘못된 요청입니다." }, 400);
  if (["week", "complete", "note"].includes(data.action))
    return response({ error: "기록 저장 기능이 꺼져 있습니다." }, 410);
  if (data.action === "quiz") {
    const question = quizzes.find((x) => x.id === data.id);
    if (
      !question ||
      !Number.isInteger(data.choice) ||
      data.choice < 0 ||
      data.choice >= question.options.length
    )
      return response({ error: "문항과 선택지를 확인하세요." }, 400);
    const key = quizKeys[question.id];
    return response({
      correct: data.choice === key.answer,
      answer: key.answer,
      explanation: key.explanation,
      attempts: 1,
    });
  }
  if (data.action === "solution" && typeof data.id === "string") {
    const solution = ctfSolution(data.id);
    return solution ? response({ solution }) : response({ error: "문제를 찾을 수 없습니다." }, 400);
  }
  if (
    data.action === "submit" &&
    challenges.some((x) => x.id === data.id) &&
    typeof data.flag === "string" &&
    data.flag.length <= 200
  ) {
    const correct = data.flag.trim() === answers[data.id];
    return response({
      correct,
      message: correct ? "정답입니다." : "오답입니다.",
      solution: ctfSolution(data.id),
    });
  }
  return response({ error: "입력값을 확인해주세요." }, 400);
}
