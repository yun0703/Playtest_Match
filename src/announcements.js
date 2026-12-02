import {escapeHtml} from './feature-views.js';
import {seoulDate} from './playtest-features.js';

export function announcementContent(place, {notices, status}) {
  if (place==='home') {
    const latest=notices[0];
    return latest ? `<aside class="announcement-banner"><strong>새 공지</strong><a href="#announcements" data-nav="announcements" data-no-translate>${escapeHtml(latest.title)}</a></aside>` : '';
  }
  if (status==='loading') return '<p class="empty" role="status">공지를 불러오는 중입니다.</p>';
  if (status==='error') return '<p class="empty">공지를 불러오지 못했습니다. <button type="button" class="text-link" data-act="retry-announcements">다시 시도</button></p>';
  if (!notices.length) return '<p class="empty">게시된 공지가 없습니다.</p>';
  return `<div class="stack">${notices.map(notice=>{
    const date=seoulDate(new Date(notice.published_at));
    return `<article class="panel announcement-entry"><time datetime="${date}">${date}</time><h2 data-no-translate>${escapeHtml(notice.title)}</h2><p data-no-translate>${escapeHtml(notice.body)}</p></article>`;
  }).join('')}</div>`;
}

export function announcementPage(place, state) {
  const list=`<div data-announcement-outlet="${place}">${announcementContent(place,state)}</div>`;
  if(place==='home')return list;
  if(place==='public')return `<div class="head"><h1>공지사항</h1></div>${list}`;
  return `<section class="panel">
    <h2>공지 작성</h2>
    <p class="hint">게시하면 로그인하지 않은 방문자도 볼 수 있습니다.</p>
    <form data-form="publish-announcement" class="stack">
      <div class="field"><label for="announcement-title">공지 제목</label><input id="announcement-title" name="title" required maxlength="100"></div>
      <div class="field"><label for="announcement-body">공지 본문</label><textarea id="announcement-body" name="body" required maxlength="3000" rows="6"></textarea></div>
      <p class="hint" data-announcement-status role="status"></p>
      <div class="actions"><button type="submit" class="btn">공지 게시</button><a class="text-link" href="#announcements" data-nav="announcements">공지사항 보기</a></div>
    </form>
  </section><h2>게시한 공지</h2>${list}`;
}
