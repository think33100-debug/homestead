/* 홈스테드 스테이 — 공통 스크립트
   API_URL: Apps Script 웹앱 주소(/exec).
   배포를 새로 만들어 주소가 바뀌면 이 값만 교체하면 됩니다. */
var API_URL = 'https://script.google.com/macros/s/AKfycbxYXqfZ3h6yy8M55BU7xiQAriE7J-KncaZxBVF7F0_OrGoaCAYKiHnYzQs5VjG-a81a/exec';

var CFG = {};

/* 요청 중 화면 덮개 — 카카오톡 인앱 브라우저처럼 느린 환경에서
   "버튼을 눌렀는데 아무 반응이 없다 → 또 누른다 → 중복 요청" 을 막습니다. */
function busyShow() {
  var o = document.getElementById('hsBusy');
  if (!o) {
    o = document.createElement('div');
    o.id = 'hsBusy';
    o.innerHTML = '<div class="hsb-box"><div class="hsb-sp"></div><div class="hsb-tx">처리 중입니다…</div></div>';
    document.body.appendChild(o);
  }
  o.className = 'on';
}
function busyHide() {
  var o = document.getElementById('hsBusy');
  if (o) o.className = '';
}

function api(action, data, opts) {
  opts = opts || {};
  if (!opts.silent) busyShow();

  var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctl) ctl.abort(); }, opts.timeout || 25000);

  var init = {
    method: 'POST',
    // text/plain → 브라우저 사전요청(preflight) 회피
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: action, data: data || {} })
  };
  if (ctl) init.signal = ctl.signal;

  return fetch(API_URL, init)
    .then(function (r) {
      return r.text().then(function (t) {
        try {
          return JSON.parse(t);
        } catch (e) {
          throw new Error('BAD_JSON');
        }
      });
    })
    .then(function (j) {
      clearTimeout(timer);
      if (!opts.silent) busyHide();
      return j;
    })
    .catch(function (e) {
      clearTimeout(timer);
      if (!opts.silent) busyHide();
      var msg = '통신에 실패했습니다. 잠시 후 다시 시도해 주세요.';
      if (e && (e.name === 'AbortError')) msg = '응답이 너무 늦습니다. 네트워크 확인 후 다시 눌러주세요.';
      else if (e && e.message === 'BAD_JSON') msg = '서버 응답을 읽지 못했습니다. 새로고침 후 다시 시도해 주세요.';
      if (!opts.silent) toast(msg);
      throw e;
    });
}

function toast(msg, ok) {
  var t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.className = 'toast show' + (ok ? ' ok' : '');
  setTimeout(function () { t.className = 'toast'; }, 3400);
}

function todayISO() {
  var d = new Date();
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}

function startClock(dateId, timeId) {
  function tick() {
    var d = new Date(), days = ['일','월','화','수','목','금','토'];
    var de = document.getElementById(dateId), te = document.getElementById(timeId);
    if (de) de.textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + days[d.getDay()] + ')';
    if (te) {
      var h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2), s = ('0' + d.getSeconds()).slice(-2);
      var ap = h < 12 ? '오전' : '오후', h12 = h % 12; if (h12 === 0) h12 = 12;
      te.textContent = ap + ' ' + h12 + ':' + m + ':' + s;
    }
  }
  tick(); setInterval(tick, 1000);
}

function fillSelect(id, list) {
  var el = document.getElementById(id);
  if (!el || !list) return;
  list.forEach(function (v) {
    var o = document.createElement('option');
    o.value = v; o.textContent = v; el.appendChild(o);
  });
}

// 시간 선택 드롭다운 채우기 (30분 단위)
// fillTimes('arrive', 8, 23) → 오전 8:00 ~ 오후 11:30
function fillTimes(id, startHour, endHour, stepMin) {
  var el = document.getElementById(id);
  if (!el) return;
  var sh = (startHour === undefined) ? 0 : startHour;
  var eh = (endHour === undefined) ? 23 : endHour;
  var st = stepMin || 30;
  for (var h = sh; h <= eh; h++) {
    for (var m = 0; m < 60; m += st) {
      var v = ('0' + h).slice(-2) + ':' + ('0' + m).slice(-2);
      var ap = h < 12 ? '오전' : '오후', h12 = h % 12; if (h12 === 0) h12 = 12;
      var o = document.createElement('option');
      o.value = v; o.textContent = ap + ' ' + h12 + ':' + ('0' + m).slice(-2);
      el.appendChild(o);
    }
  }
}

// 체크인 날짜 칸 강조 (손님이 날짜를 자주 헷갈려서)
function markCheckinField(id, labelText) {
  var el = document.getElementById(id);
  if (!el) return;
  var f = el.closest ? el.closest('.field') : null;
  if (f) f.className = f.className + ' hl';
  if (labelText) {
    var lb = f ? f.querySelector('label') : null;
    if (lb) lb.textContent = labelText;
  }
}

// 공통 설정 로드 (로고 / 전화 / 객실 목록 등)
function loadConfig(cb) {
  api('config', {}, {silent:true}).then(function (c) {
    CFG = c || {};
    var lg = document.querySelector('img.logo');
    if (lg && CFG.logoUrl && CFG.logoUrl.indexOf('http') === 0) { lg.src = CFG.logoUrl; lg.style.display = 'block'; }
    document.querySelectorAll('.callbtn').forEach(function (b) {
      // 손님 안내 전화는 대표 개인번호가 아니라 설정의 '안내전화번호'로
      var tel = CFG.phoneDisplay || CFG.phoneContact || '';
      if (tel.length >= 8) { b.href = 'tel:' + tel; b.style.display = 'flex'; }
    });
    var f = document.getElementById('footer');
    if (f && CFG.placeName) {
      f.innerHTML = 'Copyright &copy; ' + new Date().getFullYear() + ' ' + CFG.placeName + ' All rights reserved.';
    }
    if (cb) cb(CFG);
  }).catch(function (e) {
    toast('설정을 불러오지 못했습니다. 새로고침해 주세요.');
  });
}
