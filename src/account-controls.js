import {escapeHtml as e} from './feature-views.js';
import {hasPasswordLogin,PASSWORD_GUIDANCE} from './account-service.js';
function passwordForm(recovery){return `<form data-account-task="password"><h3>${recovery?'새 비밀번호 설정':'비밀번호 변경'}</h3>${recovery?'':`<label for="current-password">현재 비밀번호</label><input id="current-password" name="current" type="password" required autocomplete="current-password">`}<label for="new-password">새 비밀번호</label><input id="new-password" name="password" type="password" minlength="8" required autocomplete="new-password" aria-describedby="new-password-hint"><label for="confirm-password">새 비밀번호 확인</label><input id="confirm-password" name="confirmation" type="password" minlength="8" required autocomplete="new-password"><p class="hint" id="new-password-hint">${PASSWORD_GUIDANCE}</p><details><summary>추가 인증 코드를 요청받았나요?</summary><button type="button" class="text-link" data-account="reauthenticate">인증 코드 보내기</button><label for="password-nonce">이메일 인증 코드</label><input id="password-nonce" name="nonce" autocomplete="one-time-code"></details><button type="submit" class="btn">비밀번호 저장</button></form>`;}
function ajouEmailForm(verification){
 if(verification==='loading')return '<p role="status">인증 상태를 확인하는 중입니다.</p>';
 if(verification==='verified')return '<p class="notice">아주대 이메일 인증이 완료되었습니다.</p>';
 if(verification!=='unverified')return '<p>인증 상태를 불러오지 못했습니다.</p><button type="button" class="btn ghost" data-account="ajou-email">다시 확인</button>';
 return `<form data-account-task="ajou-start">
 <label for="ajou-email">아주대 이메일</label>
 <input id="ajou-email" name="email" type="email" required maxlength="80" autocomplete="email" placeholder="id@ajou.ac.kr">
 <p class="hint">@ajou.ac.kr 주소로 인증 코드를 받을 수 있어요.</p>
 <button type="submit" class="btn">인증 코드 보내기</button>
 </form>
 <form data-account-task="ajou-confirm">
 <label for="ajou-code">이메일 인증 코드</label>
 <input id="ajou-code" name="code" required pattern="[0-9]{8}" maxlength="8" inputmode="numeric" autocomplete="one-time-code">
 <p class="hint">메일에 적힌 8자리 코드를 10분 안에 입력해 주세요.</p>
 <button type="submit" class="btn">이메일 인증하기</button>
 </form>`;
}
export function accountDialogHtml(user,viewer,{mode='',deletion=null,message='',ajouVerification=''}={}){
 if(!mode)return '';
 if(mode==='ajou-email'&&!user)return '';
 const recover=mode==='recover'||mode==='recovery'&&!user;
 const pending=deletion?.pending;
 let content;
 if(recover)content=`<form data-account-task="recover"><h3>계정 복구 · 비밀번호 찾기</h3><p>이메일로 가입한 계정의 복구 링크를 요청합니다. Google·네이버 계정은 원래 로그인 버튼을 이용해 주세요.</p><label for="recovery-email">가입 이메일</label><input id="recovery-email" name="email" type="email" required maxlength="320" autocomplete="email"><button type="submit" class="btn">복구 메일 보내기</button><p class="hint">메일을 요청한 브라우저에서 복구 링크를 열어 주세요.</p></form>`;
 else if(mode==='recovery')content=passwordForm(true);
 else if(mode==='ajou-email')content=ajouEmailForm(ajouVerification);
 else if(mode==='delete')content=`<section><h3>회원 탈퇴 확인</h3><p class="notice">탈퇴하면 등록한 게임과 해당 게임의 신청·설문·버그, 내가 제출한 신청·설문·버그 및 관련 첨부파일이 삭제됩니다. 복구할 수 없습니다.</p>${deletion?`<dl class="deletion-counts"><dt>등록한 게임</dt><dd>${deletion.games}</dd><dt>내 신청</dt><dd>${deletion.applications}</dd><dt>내 설문</dt><dd>${deletion.feedback}</dd><dt>내 버그 제보</dt><dd>${deletion.bugs}</dd><dt>삭제할 첨부파일</dt><dd>${deletion.files.length}</dd></dl>`:''}<p class="hint">탈퇴 시작 전 15분 이내 로그인이 필요합니다. 필요하면 로그아웃 후 다시 로그인해 주세요.</p>${pending?'<p class="notice">탈퇴 처리가 시작되었습니다. 파일 삭제에 실패했다면 아래 버튼으로 이어서 완료해 주세요.</p>':''}<form data-account-task="delete"><label class="check"><input type="checkbox" required><span>삭제 범위를 확인했으며 복구할 수 없음을 이해했습니다.</span></label><label for="delete-confirmation">확인란에 탈퇴를 입력해 주세요.</label><input id="delete-confirmation" name="confirmation" required autocomplete="off" pattern="탈퇴"><button class="btn danger" type="submit">${pending?'탈퇴 처리 다시 시도':'영구 탈퇴'}</button></form></section>`;
 else content=`<form data-account-task="profile"><h3>프로필 수정</h3><label for="profile-nickname">닉네임</label><input id="profile-nickname" name="nickname" value="${e(viewer.nickname||user?.user_metadata?.nickname||user?.user_metadata?.name||'플레이어')}" required maxlength="40" autocomplete="nickname"><p class="hint">닉네임은 게임 신청과 피드백에 표시됩니다.</p><button class="btn" type="submit">프로필 저장</button></form>${hasPasswordLogin(user)?`<details><summary>비밀번호 변경</summary>${passwordForm(false)}</details>`:'<p class="hint">소셜 계정의 비밀번호는 Google·네이버에서 변경해 주세요.</p>'}<section class="account-danger"><h3>회원 탈퇴</h3><p>탈퇴 전 삭제되는 데이터의 범위를 확인할 수 있습니다.</p><button type="button" class="btn danger" data-account="delete-preview">탈퇴할 데이터 확인</button></section>`;
 if(mode==='settings')content+='<button type="button" class="btn ghost" data-account="ajou-email">아주대 이메일 인증</button>';
 const title=recover?'계정 복구':mode==='recovery'?'비밀번호 재설정':mode==='ajou-email'?'아주대 이메일 인증':'계정 설정';
 return `<dialog id="account-dialog" class="account-dialog" aria-labelledby="account-dialog-title"><div class="row"><h2 id="account-dialog-title">${title}</h2><button type="button" class="text-link" data-account="${mode==='ajou-email'?'settings':'close-dialog'}">${mode==='ajou-email'?'계정 설정으로 돌아가기':'닫기'}</button></div>${content}<p id="account-task-status" role="status" aria-live="polite">${e(message)}</p></dialog>`;
}
