import type { CodingCheck, CodingTask } from "./types.ts";

type Guide = {
  title: string;
  explanation: string;
  example: string;
  checkIndexes: number[];
};

export type CodingGuideStep = Omit<Guide, "checkIndexes"> & { checks: CodingCheck[] };

const step = (
  title: string,
  explanation: string,
  example: string,
  ...checkIndexes: number[]
): Guide => ({ title, explanation, example, checkIndexes });

// The original 30 tasks and their completion IDs remain unchanged. A task is
// completed only after its final step passes every original DOM/style check.
// HTML examples include the earlier steps so the visible example passes its cumulative checks.
const guides: Record<string, Guide[]> = {
  "coding-css-color": [
    step(
      "제목 색 바꾸기",
      "h1은 제목을 고르고, color는 글자색을 바꿉니다.",
      "h1 { color: #2459a6; }",
      0,
    ),
  ],
  "coding-html-heading": [
    step(
      "제목 한 줄 만들기",
      "h1은 큰 제목입니다. 아래 예시를 직접 입력해 보세요.",
      "<h1>안녕하세요</h1>",
      0,
    ),
    step(
      "설명 한 줄 더하기",
      "p는 문단입니다. 제목 아래에 한 줄을 추가해 보세요.",
      "<h1>안녕하세요</h1>\n<p>처음 만든 웹페이지입니다.</p>",
      1,
    ),
  ],
  "coding-html-sections": [
    step(
      "작은 제목 만들기",
      "h2는 큰 제목 아래의 작은 제목입니다. 두 개를 만들어 보세요.",
      "<h1>내 소개</h1>\n<h2>관심 분야</h2>\n<h2>학습 목표</h2>",
      0,
      1,
    ),
    step(
      "제목 아래 설명 넣기",
      "각 h2 아래에 p 문단을 하나씩 넣어 보세요.",
      "<h1>내 소개</h1>\n<h2>관심 분야</h2>\n<p>웹 개발을 배우고 싶어요.</p>\n<h2>학습 목표</h2>\n<p>나만의 사이트를 만들고 싶어요.</p>",
      2,
    ),
  ],
  "coding-html-emphasis": [
    step(
      "중요한 단어 표시하기",
      "strong으로 감싼 단어는 중요하다는 뜻입니다.",
      "<p><strong>직접 작성</strong>하며 배워요.</p>",
      0,
    ),
    step(
      "단어에 강세 주기",
      "strong은 유지하고 같은 문단에 em으로 감싼 단어를 넣어 보세요.",
      "<p><strong>직접 작성</strong>하며 <em>꾸준히</em> 배워요.</p>",
      1,
    ),
  ],
  "coding-html-links": [
    step(
      "링크 한 개 만들기",
      "a는 링크입니다. href 안에 이동할 주소를 적습니다.",
      '<a href="https://example.com">사이트 보기</a>',
      0,
    ),
    step(
      "이메일 링크 더하기",
      "기존 사이트 링크 아래에 이메일 링크를 더하세요. 주소 앞에 mailto:를 붙입니다.",
      '<a href="https://example.com">사이트 보기</a>\n<a href="mailto:hello@example.com">연락하기</a>',
      1,
    ),
  ],
  "coding-html-image": [
    step(
      "그림 넣기",
      "img의 src에 그림 주소를 적습니다. 연습용 그림을 넣어 보세요.",
      '<img src="avatar.svg" width="96">',
      0,
    ),
    step(
      "그림에 설명 붙이기",
      "alt는 그림을 보지 못할 때 읽는 설명입니다. img에 추가하세요.",
      '<img src="avatar.svg" width="96" alt="내 프로필 그림">',
      1,
    ),
    step(
      "그림 아래 문단 넣기",
      "그림 아래에 p로 설명 한 줄을 넣어 보세요.",
      '<img src="avatar.svg" width="96" alt="내 프로필 그림">\n<p>나를 소개하는 그림입니다.</p>',
      2,
    ),
  ],
  "coding-html-table": [
    step(
      "표에 제목 붙이기",
      "table은 표이고, caption은 표의 제목입니다.",
      "<table>\n  <caption>학습 기록</caption>\n</table>",
      0,
    ),
    step(
      "표의 머리글 넣기",
      "table 안에 한 행을 추가하세요. th는 각 열의 이름입니다.",
      "<table>\n  <caption>학습 기록</caption>\n  <tr><th>분야</th><th>완료</th></tr>\n</table>",
      1,
    ),
    step(
      "표에 내용 넣기",
      "머리글 아래에 한 행을 더하세요. td에는 내용을 적습니다.",
      "<table>\n  <caption>학습 기록</caption>\n  <tr><th>분야</th><th>완료</th></tr>\n  <tr><td>HTML</td><td>완료</td></tr>\n</table>",
      2,
    ),
  ],
  "coding-html-form": [
    step(
      "이름 입력칸 만들기",
      "label의 for와 input의 id를 같게 적으면 이름표가 연결됩니다.",
      '<form>\n  <label for="name">이름</label>\n  <input id="name" name="name">\n</form>',
      0,
    ),
    step(
      "확인 버튼 넣기",
      "form 안에 button을 추가해 보세요.",
      '<form>\n  <label for="name">이름</label>\n  <input id="name" name="name">\n  <button type="submit">확인</button>\n</form>',
      1,
    ),
  ],
  "coding-html-email": [
    step(
      "이메일 입력칸 만들기",
      "type은 입력할 종류, required는 필수 입력이라는 뜻입니다.",
      '<form>\n  <input id="email" name="email" type="email" required>\n</form>',
      0,
    ),
    step(
      "입력칸 이름표 넣기",
      "form 안에서 input 위에 이름표를 넣어 보세요.",
      '<form>\n  <label for="email">이메일</label>\n  <input id="email" name="email" type="email" required>\n</form>',
      1,
    ),
    step(
      "등록 버튼 넣기",
      "form 안에 등록 버튼을 추가해 보세요.",
      '<form>\n  <label for="email">이메일</label>\n  <input id="email" name="email" type="email" required>\n  <button type="submit">등록</button>\n</form>',
      2,
    ),
  ],
  "coding-html-semantic": [
    step(
      "메뉴 영역 만들기",
      "header는 머리말, nav는 메뉴를 담는 곳입니다.",
      '<header><nav><a href="#about">소개</a></nav></header>',
      0,
    ),
    step(
      "본문 영역 더하기",
      "main 안에는 페이지의 핵심 내용을 넣습니다.",
      '<header><nav><a href="#about">소개</a></nav></header>\n<main id="about"><h1>내 웹사이트</h1></main>',
      1,
    ),
    step(
      "끝부분 더하기",
      "footer는 페이지의 끝부분입니다. 본문 아래에 추가하세요.",
      '<header><nav><a href="#about">소개</a></nav></header>\n<main id="about"><h1>내 웹사이트</h1></main>\n<footer>직접 만들었습니다.</footer>',
      2,
    ),
  ],
  "coding-html-profile": [
    step(
      "소개 제목 넣기",
      "main으로 본문을 묶고 h1에 이름을 적어 보세요.",
      "<main>\n  <h1>김개발</h1>\n</main>",
      0,
    ),
    step(
      "소개 문단 더하기",
      "main 안에 나를 소개하는 문단을 넣어 보세요.",
      "<main>\n  <h1>김개발</h1>\n  <p>웹 개발을 배우고 있습니다.</p>\n</main>",
      1,
    ),
    step(
      "프로필 그림 더하기",
      "main 안에 그림과 대체 설명을 넣어 보세요.",
      '<main>\n  <h1>김개발</h1>\n  <p>웹 개발을 배우고 있습니다.</p>\n  <img src="avatar.svg" alt="프로필 그림" width="72">\n</main>',
      2,
    ),
    step(
      "연락처 더하기",
      "이름·소개·그림을 유지하고 main 안에 이메일 링크를 더해 마무리하세요.",
      '<main>\n  <h1>김개발</h1>\n  <p>웹 개발을 배우고 있습니다.</p>\n  <img src="avatar.svg" alt="프로필 그림" width="72">\n  <a href="mailto:hello@example.com">연락하기</a>\n</main>',
      3,
    ),
  ],
  "coding-css-type": [
    step(
      "제목 크기 바꾸기",
      "font-size는 글자의 크기입니다. 제목을 32px로 만들어 보세요.",
      "h1 { font-size: 32px; }",
      0,
    ),
    step("본문 크기 바꾸기", "p의 글자 크기를 18px로 지정해 보세요.", "p { font-size: 18px; }", 1),
    step(
      "줄 사이 넓히기",
      "line-height는 한 줄의 높이입니다. 아래 규칙을 추가하세요.",
      "p { line-height: 28px; }",
      2,
    ),
  ],
  "coding-css-background": [
    step(
      "페이지 배경 바꾸기",
      "background-color는 배경색입니다. body는 페이지 전체입니다.",
      "body { background-color: #f3f3f3; }",
      0,
    ),
    step(
      "카드 배경 바꾸기",
      "같은 속성으로 카드만 흰색으로 바꿔 보세요.",
      ".profile-card { background-color: white; }",
      1,
    ),
  ],
  "coding-css-spacing": [
    step(
      "안쪽 여백 넣기",
      "padding은 상자 안쪽의 여백입니다.",
      ".profile-card { padding: 24px; }",
      0,
      1,
    ),
    step(
      "바깥 여백 넣기",
      "margin-top은 상자 바깥 위쪽의 여백입니다.",
      ".profile-card { margin-top: 32px; }",
      2,
    ),
  ],
  "coding-css-border": [
    step(
      "테두리 넣기",
      "border에 두께, 선 모양, 색을 순서대로 적습니다.",
      ".profile-card { border: 1px solid #ccc; }",
      0,
      1,
    ),
    step(
      "모서리 둥글게 하기",
      "border-radius를 더하면 모서리가 둥글어집니다.",
      ".profile-card { border-radius: 12px; }",
      2,
    ),
  ],
  "coding-css-center": [
    step(
      "카드 너비 줄이기",
      "max-width는 상자의 최대 너비입니다.",
      ".profile-card { max-width: 420px; }",
      0,
    ),
    step(
      "카드 가운데 놓기",
      "좌우 여백을 auto로 주면 카드가 가운데 놓입니다.",
      ".profile-card { margin: 24px auto; }",
      1,
    ),
  ],
  "coding-css-button": [
    step(
      "링크를 상자로 만들기",
      "inline-block으로 링크에 상자처럼 크기와 여백을 줄 수 있습니다.",
      ".profile-card a { display: inline-block; }",
      0,
    ),
    step(
      "버튼 여백 넣기",
      "padding의 첫 값은 위아래, 둘째 값은 좌우 여백입니다.",
      ".profile-card a { padding: 10px 20px; }",
      1,
      2,
    ),
    step(
      "버튼 배경 바꾸기",
      "버튼 배경을 어두운 색으로 바꿔 보세요.",
      ".profile-card a { background-color: #202020; }",
      4,
    ),
    step(
      "버튼 글자 바꾸기",
      "color로 어두운 배경 위의 글자를 흰색으로 바꾸세요.",
      ".profile-card a { color: white; }",
      3,
    ),
  ],
  "coding-css-flex": [
    step(
      "메뉴 가로로 놓기",
      "display: flex는 메뉴 항목을 가로로 나란히 놓습니다.",
      "nav { display: flex; }",
      0,
      2,
    ),
    step("메뉴 사이 띄우기", "gap으로 항목 사이에 간격을 넣습니다.", "nav { gap: 16px; }", 1),
  ],
  "coding-css-grid": [
    step(
      "격자 배치 시작하기",
      "display: grid로 행과 열을 만들 준비를 합니다.",
      ".projects { display: grid; }",
      0,
    ),
    step(
      "열 세 개 만들기",
      "repeat(3, 1fr)은 같은 너비의 열 세 개를 만듭니다.",
      ".projects { grid-template-columns: repeat(3, 1fr); }",
      2,
    ),
    step(
      "카드 사이 띄우기",
      "gap으로 카드 사이에 16px 간격을 넣습니다.",
      ".projects { gap: 16px; }",
      1,
    ),
  ],
  "coding-css-image": [
    step("이미지 너비 정하기", "width로 이미지의 가로 크기를 정합니다.", "img { width: 72px; }", 0),
    step(
      "이미지 높이 정하기",
      "height로 이미지의 세로 크기를 정합니다.",
      "img { height: 72px; }",
      1,
    ),
    step(
      "이미지 동그랗게 하기",
      "정사각형의 모서리를 50% 둥글게 하면 원이 됩니다.",
      "img { border-radius: 50%; }",
      2,
    ),
    step(
      "이미지 상자 채우기",
      "object-fit: cover는 비율을 유지하며 이미지 상자를 채웁니다.",
      "img { object-fit: cover; }",
      3,
    ),
  ],
  "coding-css-card": [
    step(
      "카드 너비 정하기",
      "max-width로 카드가 420px보다 커지지 않게 합니다.",
      ".profile-card { max-width: 420px; }",
      0,
    ),
    step(
      "카드 배경 넣기",
      "카드의 배경을 흰색으로 바꿔 보세요.",
      ".profile-card { background-color: white; }",
      1,
    ),
    step(
      "카드 안쪽 띄우기",
      "padding으로 내용 주변에 여유를 줍니다.",
      ".profile-card { padding: 24px; }",
      2,
    ),
    step(
      "카드 모서리 다듬기",
      "border-radius로 모서리를 둥글게 합니다.",
      ".profile-card { border-radius: 12px; }",
      3,
    ),
    step(
      "카드 가운데 놓기",
      "좌우 여백을 자동으로 나눠 카드를 가운데 놓습니다.",
      ".profile-card { margin: 24px auto; }",
      4,
    ),
    step(
      "작은 화면에 맞추기",
      "border-box는 여백을 너비 안에 포함합니다. 아래 규칙을 더하세요.",
      ".profile-card { box-sizing: border-box; width: 100%; }",
      5,
    ),
  ],
};

export function codingGuide(task: CodingTask): CodingGuideStep[] {
  const guide = guides[task.id];
  if (!guide) {
    return [
      {
        title: task.title,
        explanation:
          task.group === "웹사이트 만들기" ? task.prompt : task.theory.split(". ")[0] + ".",
        example: task.group === "CSS 기초" ? task.solution.css : task.solution.html,
        checks: task.checks,
      },
    ];
  }
  const included = new Set<number>();
  return guide.map((item, index) => {
    item.checkIndexes.forEach((check) => included.add(check));
    return {
      title: item.title,
      explanation: item.explanation,
      example: item.example,
      checks:
        index === guide.length - 1 ? task.checks : task.checks.filter((_, i) => included.has(i)),
    };
  });
}
