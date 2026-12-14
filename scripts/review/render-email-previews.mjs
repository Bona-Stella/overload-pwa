import { readFile, writeFile } from 'node:fs/promises'

// The same fictional request is shown in each standalone preview.
const request = {
  dateTime: '2026-12-11T23:45:22+09:00',
  time: '2026-12-11 23:45:22 (KST)',
  ip: '203.0.113.106',
  device: 'PC',
  platform: 'Windows',
  browser: 'Microsoft Edge 159',
}
const code = '123456'
const minutes = 5

const previews = [
  {
    file: 'otp-login-preview.html',
    title: '로그인·회원가입 인증 코드',
    heading: '로그인·회원가입 인증',
    instruction: '이메일 인증을 완료하고 로그인해주세요.',
    details: '로그인·회원가입 요청 정보',
  },
  {
    file: 'otp-contact-enroll-preview.html',
    title: '대표 이메일 최초 등록 인증 코드',
    heading: '대표 이메일 최초 등록',
    instruction: '대표 이메일 등록을 완료해주세요.',
    details: '대표 이메일 등록 요청 정보',
  },
  {
    file: 'otp-reauth-preview.html',
    title: '대표 이메일 재인증 코드',
    heading: '대표 이메일 재인증',
    instruction: '현재 대표 이메일의 소유 여부를 확인합니다.',
    details: '대표 이메일 재인증 요청 정보',
  },
  {
    file: 'otp-contact-change-preview.html',
    title: '대표 이메일 변경 인증 코드',
    heading: '대표 이메일 변경 확인',
    instruction: '새로운 대표 이메일의 소유 여부를 확인합니다.',
    details: '대표 이메일 변경 요청 정보',
  },
  {
    file: 'security-contact-changed-preview.html',
    title: '대표 이메일 변경 완료 알림',
    heading: '대표 이메일 변경 완료',
    instruction: '계정의 대표 재인증 이메일이 변경됐습니다.',
    details: '대표 이메일 변경 확정 정보',
    previousEmail: 'a•••@e•••.test',
    currentEmail: 'b•••@e•••.test',
  },
]

const muted = 'color:#a9adb7;'
const paragraph = 'margin:0; ' + muted + ' font-size:12px; line-height:1.75;'
const prose = 'word-break:keep-all; overflow-wrap:anywhere;'
const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escape = value => value.replace(/[&<>"']/g, character => htmlEntities[character])

function paragraphLine(sentence) {
  return `<p style="${paragraph}">${escape(sentence)}</p>`
}

function codeBody() {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#25282e"
                class="code-card" style="background-color:#25282e; border:1px solid #3e4652; border-radius:10px;">
                <tr>
                  <td align="center" style="padding:22px 12px;">
                    <p style="margin:0 0 10px; ${muted} font-size:12px; line-height:1.5;">인증번호</p>
                    <p class="code" id="otp" style="margin:0; color:#f0f1f4; font-size:36px; line-height:1.3; letter-spacing:4px; font-weight:bold;">${code}</p>
                    <table role="presentation" width="40" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:16px auto 13px;">
                      <tr><td bgcolor="#0085fd" height="2" style="background-color:#0085fd; height:2px; font-size:1px; line-height:1px;">&nbsp;</td></tr>
                    </table>
                    <p style="margin:0; ${muted} font-size:12px; line-height:1.6;">발급 후 <strong style="color:#f0f1f4;">${minutes}분</strong> 동안 유효합니다.</p>
                  </td>
                </tr>
              </table>
              <div class="follow-up" style="margin-top:26px;">
                <div style="margin-bottom:10px;">${paragraphLine('인증번호가 만료되었다면 OVERLOAD에서 새로운 인증번호를 요청해 주세요.')}</div>
                ${paragraphLine('본인이 요청하지 않았다면 이 이메일을 무시하셔도 됩니다.')}
                ${paragraphLine('인증번호는 다른 사람에게 공유하지 마세요.')}
              </div>`
}

function noticeBody({ previousEmail, currentEmail }) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#25282e"
                class="address-card" style="background-color:#25282e; border:1px solid #3e4652; border-radius:10px;">
                <tr>
                  <td style="padding:22px 12px;">
                    <dl style="margin:0; font-size:14px; line-height:1.6;">
                      <dt style="${muted} font-size:12px;">변경 전 이메일</dt>
                      <dd style="margin:2px 0 14px; color:#f0f1f4; overflow-wrap:anywhere;" dir="ltr">${escape(previousEmail)}</dd>
                      <dt style="${muted} font-size:12px;">변경 후 이메일</dt>
                      <dd style="margin:2px 0 0; color:#f0f1f4; overflow-wrap:anywhere;" dir="ltr">${escape(currentEmail)}</dd>
                    </dl>
                  </td>
                </tr>
              </table>
              <div class="follow-up" style="margin-top:26px;">
                <div style="margin-bottom:10px;">${paragraphLine('이 알림은 변경 전 대표 이메일로 보내드립니다.')}</div>
                ${paragraphLine('본인이 변경하지 않았다면 OVERLOAD 계정 설정에서 로그인 수단과 로그인된 기기를 확인해 주세요.')}
              </div>`
}

function requestDetails(heading) {
  const time = `<time datetime="${escape(request.dateTime)}">${escape(request.time)}</time>`
  const rows = [
    ['시간', time],
    ['IP 주소', escape(request.ip)],
    ['기기', escape(request.device)],
    ['운영체제', escape(request.platform)],
    ['브라우저', escape(request.browser)],
  ]
  return `<div class="request-details" style="margin-top:22px; padding-top:16px; border-top:1px solid #343841;">
                <h2 id="request-heading" style="margin:0 0 8px; color:#f0f1f4; font-size:14px; line-height:1.5;">${escape(heading)}</h2>
                <table aria-labelledby="request-heading" width="100%" cellpadding="0" cellspacing="0" border="0"
                  style="width:100%; table-layout:fixed; font-size:12px; line-height:1.6;">
                  <tbody>
${rows.map(([label, value]) => `                    <tr>
                      <th scope="row" width="23%" align="left" style="padding:3px 5px 3px 0; vertical-align:top; ${muted} font-weight:normal;">${label}</th>
                      <td style="padding:3px 0; color:#f0f1f4; vertical-align:top; overflow-wrap:anywhere;">${value}</td>
                    </tr>`).join('\n')}
                  </tbody>
                </table>
              </div>`
}

function render(preview, wordmark) {
  const security = 'previousEmail' in preview
  const intro = security
    ? `<p style="margin:0;">안녕하세요.</p>
                <p style="margin:0;">OVERLOAD입니다.</p>`
    : '<p style="margin:0;">안녕하세요. OVERLOAD입니다. 아래 6자리 인증번호를 입력해주세요.</p>'
  return `<!doctype html>
<html lang="ko">
<head>
  <!-- Generated by render-email-previews.mjs. The example request details and addresses are fictional. -->
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'">
  <title>Overload ${escape(preview.title)} · 미리보기</title>
  <style>
    :root { color-scheme: dark; }
    #otp { -webkit-user-select: text; user-select: text; }
    @media only screen and (max-width: 480px) {
      .canvas { padding: 16px 10px !important; }
      .content { padding: 24px 18px 26px !important; }
      .brand { padding: 26px 12px !important; }
    }
    @media (prefers-color-scheme: dark) {
      .canvas { background-color: #111216 !important; }
      .mail { background-color: #1b1d22 !important; }
      .code-card, .address-card { background-color: #25282e !important; }
      .code { color: #f0f1f4 !important; }
    }
  </style>
</head>
<body bgcolor="#111216" style="margin:0; padding:0; background-color:#111216; color:#f0f1f4; font-family:Arial, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#111216" style="background-color:#111216;">
    <tr>
      <td align="center" class="canvas" style="padding:32px 16px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" bgcolor="#1b1d22" class="mail"
          style="width:100%; max-width:560px; background-color:#1b1d22; border:1px solid #343841; border-radius:12px; table-layout:fixed;">
          <tr>
            <td align="center" bgcolor="#08090b" class="brand" style="padding:34px 16px; background-color:#08090b; border-radius:11px 11px 0 0;">
              <img src="data:image/png;base64,${wordmark}" width="242" height="29" alt="OVERLOAD"
                style="display:block; width:242px; max-width:100%; height:auto; margin:0 auto; border:0; color:#f0f1f4;">
            </td>
          </tr>
          <tr>
            <td class="content" style="padding:36px 38px 34px; ${prose}">
              <p lang="en" style="margin:0 0 12px; color:#0085fd; font-size:11px; font-weight:bold; letter-spacing:1.2px; line-height:1.5;">${security ? 'SECURITY NOTIFICATION' : 'EMAIL VERIFICATION'}</p>
              <h1 style="margin:0 0 14px; color:#f0f1f4; font-size:24px; line-height:1.35;">${escape(preview.heading)}</h1>
              <div style="margin:0 0 30px; ${muted} font-size:14px; line-height:1.75;">
                ${intro}
                <p style="margin:0;">${escape(preview.instruction)}</p>
              </div>
              ${security ? noticeBody(preview) : codeBody()}
              ${requestDetails(preview.details)}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:22px 16px 24px; border-top:1px solid #343841; ${prose}">
              ${paragraphLine('본 메일은 발신 전용으로 발송되었습니다.')}
              ${paragraphLine('이 메일에 회신하셔도 답변을 받으실 수 없습니다.')}
              <table role="presentation" width="44" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:16px auto 13px;">
                <tr><td bgcolor="#343841" height="1" style="background-color:#343841; height:1px; font-size:1px; line-height:1px;">&nbsp;</td></tr>
              </table>
              ${paragraphLine('© OVERLOAD')}
              ${paragraphLine('기록하고, 더 강해지다.')}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

const wordmark = (await readFile(new URL('./overload-email-wordmark.png', import.meta.url))).toString('base64')
await Promise.all(previews.map(preview => writeFile(new URL(preview.file, import.meta.url), render(preview, wordmark), 'utf8')))
