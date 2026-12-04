export const PASSWORD_GUIDANCE='비밀번호는 영문·숫자·특수문자만 사용해 8~16자로 입력해 주세요.';
export const LOGIN_ID_GUIDANCE='아이디는 영문 또는 숫자로 시작하는 4~20자입니다. 밑줄(_)도 사용할 수 있어요.';

export function normalizeLoginId(value){
 const id=String(value??'').trim().toLowerCase();
 return /^[a-z0-9][a-z0-9_]{3,19}$/.test(id)?id:'';
}

export async function signInByIdentifier(client,config,identifier,password){
 const value=String(identifier??'').trim();
 if(value.includes('@'))return client.auth.signInWithPassword({email:value,password});
 const loginId=normalizeLoginId(value);
 if(!loginId)throw Object.assign(new Error('Invalid login ID'),{code:'invalid_credentials'});
 const response=await fetch(config.url+'/functions/v1/login-by-id',{
  method:'POST',headers:{'Content-Type':'application/json',apikey:config.key},
  body:JSON.stringify({loginId,password}),signal:AbortSignal.timeout(18000)
 });
 if(!response.ok){
  const code=response.status===429?'over_request_rate_limit':response.status===401?'invalid_credentials':'id_login_unavailable';
  throw Object.assign(new Error('Username login failed'),{code});
 }
 const {access_token,refresh_token}=await response.json();
 if(typeof access_token!=='string'||typeof refresh_token!=='string')throw Object.assign(new Error('Missing login session'),{code:'id_login_unavailable'});
 return client.auth.setSession({access_token,refresh_token});
}

export function passwordValidation(password,confirmation,mismatch='새 비밀번호가 일치하지 않습니다.'){
 if(typeof password!=='string'||password.length<8||password.length>16||/[^!-~]/.test(password))return PASSWORD_GUIDANCE;
 if(password!==confirmation)return mismatch;
 return '';
}
export function nicknameValidation(name){return typeof name==='string'&&name.trim().length>=1&&name.trim().length<=40&&!/[\u0000-\u001f\u007f]/.test(name)?'':'닉네임은 공백만 제외한 1~40자로 입력해 주세요.';}
export const hasPasswordLogin=user=>(user?.identities||[]).some(identity=>identity.provider==='email');
const AJOU_MESSAGES={
 sent:'인증 코드를 보냈습니다. 아주대 메일함을 확인해 주세요.',
 invalid_email:'@ajou.ac.kr 이메일 주소를 입력해 주세요.',
 invalid_code:'인증 코드가 올바르지 않습니다.',
 expired:'인증 코드가 만료되었습니다. 새 코드를 요청해 주세요.',
 attempt_limit:'입력 횟수를 초과했습니다. 새 코드를 요청해 주세요.',
 rate_limit:'인증 코드를 너무 자주 요청했습니다. 잠시 후 다시 시도해 주세요.',
 already_linked:'이미 다른 계정에서 인증한 아주대 이메일입니다.',
 sign_in:'로그인한 뒤 다시 시도해 주세요.',
 unavailable:'인증 서비스를 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.',
};
export function ajouVerificationMessage(status){return AJOU_MESSAGES[status]||AJOU_MESSAGES.unavailable;}
export function accountTaskError(error){
 const allowed=[PASSWORD_GUIDANCE,'새 비밀번호가 일치하지 않습니다.','복구 링크를 다시 열거나 로그인해 주세요.','현재 비밀번호를 입력해 주세요.','계정이 변경되었습니다. 다시 시도해 주세요.','닉네임은 공백만 제외한 1~40자로 입력해 주세요.','올바른 이메일 주소를 입력해 주세요.','확인란에 탈퇴를 입력해 주세요.','탈퇴하려면 로그아웃 후 다시 로그인해 주세요. 최근 15분 이내 로그인이 필요합니다.','첨부파일을 모두 삭제하지 못했습니다. 탈퇴를 다시 시도해 주세요.'];
 return allowed.includes(error?.message)?error.message:'';
}
export function createAccountService(client,origin){
 const checked=result=>{if(result.error)throw result.error;return result.data;};
 return {
  async ajouVerification(action,fields={}){
   const result=await client.functions.invoke('ajou-email',{body:{...fields,action}});
   if(result.error){
    if(result.error.context?.status===401)return 'sign_in';
    return 'unavailable';
   }
   return result.data?.status;
  },
  async recover(email){
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('올바른 이메일 주소를 입력해 주세요.');
   checked(await client.auth.resetPasswordForEmail(email,{redirectTo:new URL('/?account=recovery',origin).href}));
  },
  async password({user,current,password,confirmation,recovery=false,nonce}){
   const error=passwordValidation(password,confirmation);if(error)throw Error(error);
   if(!user)throw Error('복구 링크를 다시 열거나 로그인해 주세요.');
   if(!recovery){
    if(!hasPasswordLogin(user)||!current)throw Error('현재 비밀번호를 입력해 주세요.');
    const result=checked(await client.auth.signInWithPassword({email:user.email,password:current}));
    if(result.user.id!==user.id)throw Error('계정이 변경되었습니다. 다시 시도해 주세요.');
   }
   return checked(await client.auth.updateUser({password,...(!recovery?{current_password:current}:{}),...(nonce?{nonce}:{})}));
  },
  async profile(nickname){const error=nicknameValidation(nickname);if(error)throw Error(error);return checked(await client.rpc('pt_update_profile',{nickname:nickname.trim()}));},
  async deletionPreview(){return checked(await client.rpc('pt_account_delete_preview'));},
  async deleteAccount(confirmation){
   if(confirmation!=='탈퇴')throw Error('확인란에 탈퇴를 입력해 주세요.');
   const pending=checked(await client.rpc('pt_begin_account_delete',{confirmation}));
   for(let i=0;i<pending.files.length;i+=100)checked(await client.storage.from('playtest-media').remove(pending.files.slice(i,i+100)));
   checked(await client.rpc('pt_finish_account_delete'));
   // The deleted auth record cannot refresh. Also clear this browser's session.
   await client.auth.signOut({scope:'local'});
  }
 };
}
