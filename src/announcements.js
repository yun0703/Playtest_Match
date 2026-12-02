import {escapeHtml} from './feature-views.js';
import {seoulDate} from './playtest-features.js';

const feedbackCategories={bug:'웹사이트 오류',suggestion:'개선·기능 제안',other:'기타 문의'};

const siteFeedbackCard=`<section class="panel site-feedback-card" aria-labelledby="site-feedback-title">
  <p class="mono">고정 안내</p>
  <h2 id="site-feedback-title">웹사이트 이용에 불편은 없나요?</h2>
  <p>사이트에서 문제가 생겼거나 추가되면 좋을 기능이 있다면 운영자에게 알려 주세요.</p>
  <details>
    <summary>운영자에게 의견 남기기</summary>
    <form data-form="site-feedback" class="stack">
      <div class="field">
        <label for="site-feedback-category">문의 유형</label>
        <select id="site-feedback-category" name="category">${Object.entries(feedbackCategories).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select>
      </div>
      <div class="field">
        <label for="site-feedback-message">문의 내용</label>
        <textarea id="site-feedback-message" name="message" aria-describedby="site-feedback-hint" required minlength="10" maxlength="2000" rows="5"></textarea>
        <p class="hint" id="site-feedback-hint">10~2,000자로 작성해 주세요. 오류가 발생한 화면과 직전에 한 행동을 적어 주시면 확인에 도움이 됩니다.</p>
      </div>
      <p class="hint">로그인 없이 보낼 수 있으며, 작성한 내용은 운영자만 봅니다. 비밀번호나 개인정보는 적지 마세요.</p>
      <div class="actions"><button type="submit" class="btn">의견 보내기</button></div>
      <p data-site-feedback-status role="status"></p>
    </form>
  </details>
</section>`;

export function siteFeedbackList(items) {
  if(!items.length)return '<p class="empty">접수된 문의가 없습니다.</p>';
  return `<div class="stack">${items.map(item=>{
    const date=seoulDate(new Date(item.created_at));
    return `<article class="panel announcement-entry"><time datetime="${date}">${date}</time><h3>${feedbackCategories[item.category]||feedbackCategories.other}</h3><p data-no-translate>${escapeHtml(item.message)}</p></article>`;
  }).join('')}</div>`;
}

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
  if(place==='public')return `<div class="head"><h1>공지사항</h1></div>${siteFeedbackCard}${list}`;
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
