interface Decision {
  question: string;
  problem: string;
  choice: string;
  reason: string;
  tradeoff: string;
}

const DECISIONS: Decision[] = [
  {
    question: "왜 사용자 단위로 그룹을 배정했나요?",
    problem: "세션 단위로 나누면 같은 사람이 어제는 A안, 오늘은 B안을 볼 수 있습니다.",
    choice: "익명 사용자 ID를 기준으로 배정하고, 분석도 사용자 한 명을 한 건으로 셉니다.",
    reason: "첫 메시지는 사용자에게 한 번뿐인 행동이고, 배정 단위와 분석 단위가 같아야 신뢰구간 계산이 맞습니다.",
    tradeoff: "로그인하지 않은 사용자가 기기를 바꾸거나 저장소를 지우면 새 사용자로 셉니다.",
  },
  {
    question: "왜 화면을 그릴 때마다 무작위로 고르면 안 되나요?",
    problem: "렌더링 중에 Math.random()을 부르면 새로고침이나 리렌더링 때마다 화면이 바뀝니다.",
    choice: "실험 ID와 사용자 ID를 해시해 0부터 9999 사이의 자리를 정하고, 첫 배정 결과를 저장합니다.",
    reason: "같은 입력은 항상 같은 자리로 갑니다. 저장까지 하면 도중에 비율을 바꿔도 기존 사용자의 그룹이 바뀌지 않습니다.",
    tradeoff: "배정 결과를 보관할 곳이 필요합니다. 저장소가 지워지면 새 사용자로 다시 시작합니다.",
  },
  {
    question: "왜 배정과 노출을 따로 기록하나요?",
    problem: "B안에 배정돼도 화면을 보기 전에 나가거나, 플래그 문제로 기본 화면을 볼 수 있습니다.",
    choice: "배정이 정해지면 experiment_assigned를, 배정된 화면이 뷰포트에 절반 이상 보이면 experiment_exposure를 남깁니다.",
    reason: "판정은 배정된 전체 사용자로 합니다. 노출된 사용자만 비교하면 B안이 느려서 떠난 사람이 빠져 B안에 유리해집니다. 노출 기록은 배정과 화면이 어긋난 규모를 찾는 데 씁니다.",
    tradeoff: "화면을 못 본 사용자가 섞여 효과가 실제보다 작게 측정될 수 있습니다.",
  },
  {
    question: "왜 배정과 플래그를 나눴나요?",
    problem: "플래그 하나로 그룹과 활성화 여부를 함께 정하면, 끄고 켤 때 배정까지 흔들립니다.",
    choice: "배정은 브라우저에서 계산하고, 플래그는 지금 켜도 되는지만 알려 줍니다. decide 함수가 둘을 합쳐 화면을 정합니다.",
    reason: "문제가 생기면 배정 기록은 그대로 두고 화면만 A안으로 돌릴 수 있습니다. 응답이 없을 때도 누가 B안 대상이었는지 알 수 있습니다.",
    tradeoff: "배정 비율이 코드에 있어 바꾸려면 배포해야 합니다. 실험 중에 비율을 바꾸지 않는다면 문제가 되지 않습니다.",
  },
  {
    question: "왜 추천 문구를 눌러도 바로 보내지 않나요?",
    problem: "클릭이 곧 전송이면 B안에서는 실수로 누른 것도 전환이 됩니다.",
    choice: "추천 문구는 입력창만 채웁니다. 두 그룹 모두 전송 버튼이나 Enter로 보내고, 전송에 성공해야 전환으로 셉니다.",
    reason: "두 그룹에서 전환의 의미가 같아야 비교할 수 있습니다. 보내기 전에 문구를 고칠 수도 있습니다.",
    tradeoff: "바로 보내는 방식보다 한 번 더 눌러야 해서 전송률이 낮게 나올 수 있습니다.",
  },
  {
    question: "왜 플래그가 늦게 와도 화면을 바꾸지 않나요?",
    problem: "기본 화면에서 글을 쓰는 중에 추천 메시지가 끼어들면 입력창이 움직이고, 두 화면을 모두 본 사용자가 생깁니다.",
    choice: "1초까지만 기다리고, 넘으면 이번 방문은 A안으로 확정합니다. 늦게 온 응답은 처리 기록에만 남깁니다.",
    reason: "사용자가 하던 일을 방해하지 않는 것이 실험 표본 한 명보다 중요합니다.",
    tradeoff: "네트워크가 느린 사용자는 B안에 배정돼도 A안을 봅니다. flag_fallback 이벤트로 규모를 확인합니다.",
  },
  {
    question: "화면이 깜빡이지 않게 어떻게 처리했나요?",
    problem: "그룹을 알기 전에 A안을 먼저 그리면 곧 B안으로 바뀌는 모습이 보입니다.",
    choice: "정적 HTML에는 인사말과 입력창 자리만 담고, 그룹이 정해진 뒤 입력창을 한 번에 그립니다.",
    reason: "GitHub Pages에는 요청마다 쿠키를 읽을 서버가 없습니다. 첫 렌더링을 정적 HTML과 똑같이 맞춰 Hydration 불일치도 생기지 않습니다.",
    tradeoff: "입력창이 플래그 응답만큼 늦게 나타납니다. 서버가 있다면 쿠키로 그룹을 정해 완성된 HTML을 보내는 편이 낫습니다.",
  },
  {
    question: "왜 전환율과 함께 가드레일 지표를 보나요?",
    problem: "첫 메시지가 늘어도 채팅방이 느려지거나 전송 오류가 늘면 서비스 전체로는 손해일 수 있습니다.",
    choice: "로딩 시간, 전송 오류, 초기 이탈의 허용 악화 폭을 미리 정하고, 신뢰구간이 그 안에 들어와야 통과시킵니다.",
    reason: "차이가 유의하지 않다는 말은 나빠지지 않았다는 뜻이 아닙니다. 허용 폭과 비교해야 안전하다고 말할 수 있습니다.",
    tradeoff: "표본이 적으면 가드레일이 판단 보류로 나와 출시가 늦어집니다.",
  },
  {
    question: "왜 SDK를 쓰지 않고 직접 구현했나요?",
    problem: "GrowthBook과 PostHog는 검증된 도구지만, 배정과 노출 과정이 SDK 안에 숨어 있습니다.",
    choice: "배정, 플래그 대기, 중복 방지를 직접 만들고, 배정 결과가 GrowthBook SDK와 같은지 테스트로 대조합니다.",
    reason: "가입이나 API 키 없이 열 수 있어야 하고, 각 단계를 화면에서 보여주고 설명하는 것이 이 프로젝트의 목적입니다.",
    tradeoff: "실험 관리 화면, 권한, 변경 이력이 없습니다. 실무라면 검증된 도구를 먼저 검토하겠습니다.",
  },
  {
    question: "실험이 끝나면 왜 분기 코드를 지우나요?",
    problem: "끝난 실험의 분기가 남으면 확인할 화면 조합이 늘고, 오래된 플래그를 잘못 켤 위험이 있습니다.",
    choice: "분기를 Composer 한 곳에 모으고 추천 메시지를 별도 파일로 두었습니다. 지울 순서는 README에 적었습니다.",
    reason: "지울 곳이 적어야 실제로 지우게 됩니다.",
    tradeoff: "다시 실험하려면 새 실험 ID로 코드를 다시 넣어야 합니다.",
  },
  {
    question: "로그인하면 사용자 ID가 바뀌는데 어떻게 하나요?",
    problem: "로그인 전에는 익명 ID, 후에는 회원 ID로 배정하면 그룹이 바뀔 수 있습니다.",
    choice: "이 데모에는 로그인이 없습니다. 실제로는 이 실험이 로그인 전에 시작되므로 익명 ID를 끝까지 배정 기준으로 쓰고, 로그인할 때 회원 ID와 연결만 기록하겠습니다.",
    reason: "첫 배정을 지켜야 사용자가 보는 화면과 분석하는 그룹이 같습니다.",
    tradeoff: "한 회원이 여러 기기에서 서로 다른 그룹을 받을 수 있습니다. 이런 회원은 규모를 확인하고 분석 규칙을 미리 정해야 합니다.",
  },
];

const COMPARISON = [
  ["첫 화면", "인사말과 입력창 자리를 먼저 보여주고 입력창을 채움", "그룹이 반영된 완성 화면을 바로 보냄"],
  ["Hydration", "첫 렌더링을 정적 HTML과 똑같이 맞춰야 함", "서버가 정한 그룹을 그대로 넘기면 됨"],
  ["플래그 지연", "입력창만 늦어짐", "HTML 전체가 늦어질 수 있어 제한 시간이 더 짧아야 함"],
  ["캐시", "모두 같은 HTML이라 CDN에 그대로 저장", "그룹별로 캐시를 나눠야 함"],
  ["사용자 ID", "localStorage에 저장. 브라우저 정책이나 사용자가 지울 수 있음", "서버가 만든 HttpOnly 쿠키로 더 오래 유지"],
];

export function Decisions() {
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="decisions-title">
        <h2 id="decisions-title" className="text-lg font-bold">
          주요 기술적 선택
        </h2>
        <div className="mt-3 divide-y divide-line rounded-xl bg-paper px-4">
          {DECISIONS.map((d) => (
            <details key={d.question} className="group py-1">
              <summary className="flex min-h-12 list-none items-center justify-between gap-3 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                {d.question}
                <span aria-hidden className="text-lg text-sub transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <dl className="grid gap-x-4 gap-y-2 pb-4 text-sm leading-relaxed sm:grid-cols-[5.5rem_1fr] [&_dd]:max-w-[68ch] [&_dt]:text-sub">
                <dt>문제 상황</dt>
                <dd>{d.problem}</dd>
                <dt>선택</dt>
                <dd>{d.choice}</dd>
                <dt>이유</dt>
                <dd>{d.reason}</dd>
                <dt>트레이드오프</dt>
                <dd>{d.tradeoff}</dd>
              </dl>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="render-title">
        <h2 id="render-title" className="text-lg font-bold">
          그룹을 어디서 정할지 비교
        </h2>
        <div
          tabIndex={0}
          role="region"
          aria-label="브라우저와 서버 비교표"
          className="mt-3 overflow-x-auto rounded-xl bg-paper p-4"
        >
          <table className="w-full min-w-[540px] text-left text-sm [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_th]:py-2 [&_th]:pr-4 [&_th]:font-medium">
            <thead className="border-b border-line">
              <tr>
                <th>항목</th>
                <th>브라우저 (이 데모)</th>
                <th>서버와 쿠키 (운영 환경 권장)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {COMPARISON.map(([label, browser, server]) => (
                <tr key={label}>
                  <th scope="row" className="whitespace-nowrap">
                    {label}
                  </th>
                  <td>{browser}</td>
                  <td>{server}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="limits-title" className="text-sm leading-relaxed">
        <h2 id="limits-title" className="text-lg font-bold">
          구현하지 않은 것과 운영 환경에 더 필요한 것
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 rounded-xl bg-paper p-4 pl-9">
          <li>이벤트 수집 서버가 없습니다. 이 브라우저의 localStorage에 저장하며 새로고침해도 남습니다.</li>
          <li>전송 대기열이 없습니다. 운영 환경에서는 오프라인이나 페이지 종료에 대비해 보관했다가 다시 보내야 합니다.</li>
          <li>플래그 ON/OFF는 이 브라우저에만 적용됩니다. 모든 사용자의 플래그를 바꾸는 관리 화면은 없습니다.</li>
          <li>메시지 전송과 답장은 준비된 모의 응답입니다. AI 모델을 호출하지 않습니다.</li>
          <li>여러 탭을 함께 열면 기록이 서로 덮어쓸 수 있습니다.</li>
          <li>운영 환경에서는 개인정보 동의, 봇 제외, 매일 배정 비율을 확인하는 알림, 이벤트 형식 검사가 필요합니다.</li>
        </ul>
      </section>
    </div>
  );
}
