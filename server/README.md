# 에어TV 동기화 서버 (Google Apps Script)

모바일 웹(`index.html`)과 PC 에어TV 앱이 함께 쓰는 Google Apps Script 웹 앱입니다.
채널 목록, 이어 보기 위치, PC 다운로드 예약, PC 보관함 목록을 맞추고,
강의 탭의 학생 송출(WebRTC) 연결 신호를 중계합니다.

> 이 문서는 `index.html` 2.21.10이 서버를 어떻게 부르는지 보고 정리한 것입니다.
> 실제 `Code.gs`는 아직 저장소에 없습니다. **(추정)** 표시가 붙은 내용은 코드에서
> 확인되지 않은 짐작이니, 실제 `Code.gs`를 넣은 뒤 맞춰 고쳐 주세요.

## 배포

- 웹 앱으로 배포하고 URL은 `https://script.google.com/.../exec` 형태입니다.
- 모바일 앱의 ☁ 설정 창에 **웹 앱 URL**과 **비밀 토큰**을 넣습니다.
- 서버의 `TOKEN` 값이 기본값이면 서버가 `{"error":"setup"}`을 돌려주고, 앱은
  "Code.gs의 TOKEN을 먼저 바꿔 주세요"라고 보여 줍니다.
- 액세스 권한 **(추정)**: 학생은 로그인 없이 `castViewer`를 부르므로
  "모든 사용자(익명 포함)"로 배포되어 있어야 합니다.

## 요청 형식

모든 요청은 같은 URL로 보내는 `POST`입니다.

- 헤더: `Content-Type: text/plain;charset=utf-8` (CORS 사전 요청을 피하려는 것)
- 본문: JSON 문자열 `{ "action": "...", ...인자 }`
- 응답: JSON. 성공이면 `ok: true`, 실패면 `ok: false`와 `error`.
- 앱은 리다이렉트를 따라갑니다(`redirect: 'follow'`). 동기화 요청은 25초 제한.

## 동기화 API (토큰 필요)

본문에 `token`이 들어갑니다. 토큰이 틀리면 `{"error":"unauthorized"}`.

| action | 보내는 값 | 기대하는 응답 |
|---|---|---|
| `ping` | — | `{ok:true}` |
| `getAll` | — | `{ok:true, data:{channels, positions, library, queue}}` (아래 참고) |
| `putChannels` | `list`, `at` | 저장되면 `{ok:true}`. 서버 쪽이 더 최근이면 `{ok:false, newer:{list, at}}` |
| `mergePositions` | `map` | `{ok:true, map:<합친 전체 map>}` |
| `queueAdd` | `item` | `{ok:true}` |
| `queueDelete` | `id` | `{ok:true}` |

`putChannels`는 `ok:false`여도 앱이 오류로 보지 않고 `newer`를 받아 씁니다.

### `getAll`의 `data` 모양

```js
{
  channels:  { list: [{name, url, cat?}], at: 1734700000000 },
  positions: { map: { "파일이름|크기": {t, dur, at, name} }, at: 1734700000000 },
  library:   { items: [{name, size, mtime, audio?}], at: 1734700000000 }, // PC 앱이 올림
  queue:     [ {id, url, title, fmt, addedAt, from, status, at, file?, err?} ]
}
```

- `at`은 모두 밀리초 타임스탬프입니다. 앱은 `channels.at`과 `positions.at`을 보고
  "다른 기기에서 바꾼 내용"이 있는지 판단합니다.
- 이어 보기는 항목마다 `at`이 큰 쪽이 이깁니다. 서버의 `mergePositions`도 같은
  규칙으로 합치는 것으로 보입니다 **(추정)**.
- 예약 `fmt`: `best`, `p1080`, `p720`, `mp3`. `status`: `wait`, `run`, `done`, `fail`.
  `from`은 모바일에서 `phone`.

### PC 앱 전용 action (추정)

`library`를 올리고 예약의 `status`·`file`·`err`를 바꾸는 action이 PC 앱 쪽에
있을 것입니다. 모바일 코드에는 나오지 않아 이름을 알 수 없습니다.

## 송출 중계 API (토큰 없음)

강의 탭의 학생 송출용 WebRTC 신호 중계입니다. 학생 주소는
`index.html?cast=<방코드>&s=<웹 앱 URL>`입니다. 이 action들은 `token`을 보내지 않습니다.

| action | 누가 | 보내는 값 | 기대하는 응답 |
|---|---|---|---|
| `castHost` | 강사 | `room`, `key` | `{ok:true}`. 다른 `key`가 이미 쓰는 방이면 `{error:"taken"}` |
| `castViewer` | 학생 | `room`, `name` | `{ok:true, id, hostOnline}`. 가득 차면 `{error:"full"}` (10명) |
| `castPoll` | 강사 | `room`, `id:"host"`, `key` | `{ok:true, viewers:[{id,name}], msgs:[{from,data}]}` |
| `castPoll` | 학생 | `room`, `id` | `{ok:true, msgs:[{from,data}]}` |
| `castSend` | 둘 다 | `room`, `from`, `to`, `data` (강사는 `key`도) | `{ok:true}` **(응답은 쓰지 않음)** |
| `castLeave` | 둘 다 | `room`, `id` (강사는 `key`도) | 응답은 쓰지 않음 |

- 방 코드: 영문 대문자·숫자 4~12자. 강사 `key`는 기기마다 만든 32자리 16진수.
- `data`는 `{sdp}` 또는 `{cand}`입니다. 강사가 offer를 보내고 학생이 answer를 보냅니다.
- `castPoll`은 받은 메시지를 큐에서 지우는 것으로 보입니다 **(추정)**.
- 강사는 2.5초, 학생은 연결 전 2초마다 `castPoll`을 부릅니다. 연결된 학생은
  30초마다 자리 유지용으로 부릅니다. 그래서 일정 시간 poll이 없는 학생은
  서버가 목록에서 빼는 것으로 보입니다 **(추정, 시간 값은 모름)**.
- `hostOnline`도 강사의 마지막 poll 시각으로 판단하는 것으로 보입니다 **(추정)**.

## 저장 위치 (추정)

Apps Script의 `PropertiesService`나 연결된 시트에 저장할 것입니다. 실제 코드를 보고
확인이 필요합니다. 송출 신호처럼 자주 바뀌는 값은 `CacheService`를 쓸 수도 있습니다.
