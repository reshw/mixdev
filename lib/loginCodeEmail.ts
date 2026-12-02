// 로그인 인증번호 메일 본문 — HTML(메일 클라이언트 호환: 표 레이아웃 + 인라인 스타일)과 텍스트 대체본.
// 배색은 design/color-guide.html 의 navy 계열. Gmail 이 SVG·웹폰트를 막으므로 둘 다 쓰지 않는다.

const SITE = process.env.PUBLIC_SITE_URL ?? "https://mixdev.vercel.app";
// MIX Lab 만 쓰면 뜻이 안 읽혀서 풀네임과 하는 일(복합개발 사례)을 함께 적는다
const BRAND = "MIX Lab";
const BRAND_FULL = "Mixed Development Lab";
const BRAND_WHAT = "복합개발 사례";

const C = {
  navy: "#004483",
  navyDeep: "#002B53",
  navy50: "#F2F6FA",
  navy100: "#D9E3ED",
  bg: "#F5F6F8",
  line: "#DADDE2",
  text: "#14181D",
  sub: "#4E5560",
  meta: "#6E7580",
};
const FONT = `'Apple SD Gothic Neo','Malgun Gothic','맑은 고딕',-apple-system,'Segoe UI',sans-serif`;
const MONO = `'SF Mono',Consolas,'Courier New',monospace`;

export function loginCodeEmail(opts: { code: string; email: string; minutes: number }) {
  const { code, email, minutes } = opts;
  const subject = `[MIX Lab] 로그인 인증번호 ${code}`;
  const text = [
    "MIX Lab 로그인 인증번호입니다.",
    "",
    `    ${code}`,
    "",
    `${minutes}분 안에 로그인 화면에 입력하세요.`,
    `받는 주소: ${email}`,
    "",
    "본인이 요청하지 않았다면 이 메일은 무시하면 됩니다. 번호를 다른 사람에게 알려주지 마세요.",
    "",
    `— ${BRAND} (${BRAND_FULL}) · ${BRAND_WHAT}`,
    SITE,
  ].join("\n");

  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">인증번호 ${code} · ${minutes}분 안에 입력하세요.&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg};">
<tr><td align="center" style="padding:40px 16px;">

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">
    <!-- 로고 -->
    <tr><td style="padding:0 4px 20px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="32" height="32" align="center" valign="middle" bgcolor="${C.navy}" style="width:32px;height:32px;border-radius:7px;background:${C.navy};font:700 13px/32px Arial,sans-serif;color:#ffffff;letter-spacing:.5px;">MX</td>
        <td style="padding-left:10px;">
          <div style="font:700 16px/1.2 ${FONT};color:${C.navyDeep};letter-spacing:-.2px;">${BRAND}</div>
          <div style="margin-top:2px;font:500 11px/1.3 ${FONT};color:${C.meta};letter-spacing:.3px;">${BRAND_FULL} · ${BRAND_WHAT}</div>
        </td>
      </tr></table>
    </td></tr>

    <!-- 카드 -->
    <tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid ${C.line};border-radius:14px;overflow:hidden;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td height="4" bgcolor="${C.navy}" style="height:4px;line-height:4px;font-size:0;background:${C.navy};">&nbsp;</td></tr>
        <tr><td style="padding:36px 36px 8px;">
          <div style="font:600 12px/1 ${FONT};color:${C.navy};letter-spacing:1.5px;">LOGIN CODE</div>
          <h1 style="margin:12px 0 0;font:700 22px/1.4 ${FONT};color:${C.text};letter-spacing:-.4px;">MIX Lab 로그인 인증번호</h1>
          <p style="margin:10px 0 0;font:400 15px/1.65 ${FONT};color:${C.sub};">아래 6자리 번호를 로그인 화면에 입력하세요.</p>
        </td></tr>

        <tr><td style="padding:24px 36px 8px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr><td align="center" bgcolor="${C.navy50}" style="background:${C.navy50};border:1px solid ${C.navy100};border-radius:12px;padding:26px 12px;">
              <div style="font:700 40px/1 ${MONO};color:${C.navyDeep};letter-spacing:12px;padding-left:12px;">${code}</div>
              <div style="margin-top:14px;font:500 13px/1 ${FONT};color:${C.meta};">⏱ ${minutes}분 동안 유효</div>
            </td></tr>
          </table>
        </td></tr>

        <tr><td style="padding:24px 36px 36px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr><td style="border-top:1px solid ${C.line};padding-top:20px;font:400 13px/1.7 ${FONT};color:${C.meta};">
              <span style="color:${C.sub};font-weight:600;">${email}</span> 로 요청된 번호입니다.<br>
              본인이 요청하지 않았다면 이 메일은 무시해도 됩니다. 번호는 누구에게도 알려주지 마세요.
            </td></tr>
          </table>
        </td></tr>
      </table>
    </td></tr>

    <!-- 바닥글 -->
    <tr><td align="center" style="padding:22px 16px 0;font:400 12px/1.7 ${FONT};color:${C.meta};">
      ${BRAND} (${BRAND_FULL}) · ${BRAND_WHAT}<br>
      <a href="${SITE}" style="color:${C.meta};text-decoration:underline;">${SITE.replace(/^https?:\/\//, "")}</a>
    </td></tr>
  </table>

</td></tr>
</table>
</body>
</html>`;

  return { subject, text, html };
}
