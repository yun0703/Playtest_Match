import {initialize} from './src/controller.js';
const elements=new Map(['#main','#menu','#toast'].map(k=>[k,{innerHTML:'',dataset:{},classList:{add(){},remove(){}},scrollIntoView(){}}]));
const handlers={};
globalThis.document={querySelector:s=>elements.get(s)||null};
globalThis.window={scrollTo(){}};
globalThis.location={hash:''};
globalThis.localStorage={getItem(){return null},setItem(){}};
for(const target of [document,window])target.addEventListener=(type,fn)=>{handlers[type]=fn};
const dispose=initialize();
for(const page of ['home','tester','developer','admin','guide']){location.hash='#'+page;handlers.hashchange();if(!elements.get('#main').innerHTML.length)throw Error('Empty '+page);console.log('PASS render '+page);}
if(!elements.get('#main').innerHTML.includes('id="guide-title"')||!elements.get('#main').innerHTML.includes('개발자로 모집하기'))throw Error('Usage guide missing');
location.hash='#admin';handlers.hashchange();
const moderate=(act,fields={})=>handlers.click({target:{closest:s=>s==='[data-act]'?{dataset:{act,...fields}}:null}});
await moderate('tab-a',{tab:'games'});
if(!elements.get('#main').innerHTML.includes('<option value="t1"'))throw Error('Unreported game missing from operator controls');
handlers.change({target:{id:'moderation-game-select',value:'t1'}});
await moderate('moderation-open',{id:'t1',operation:'hide'});
const moderationReason='<검토> 빌드 설명을 보완해 주세요.';
elements.set('#moderation-reason',{value:moderationReason,focus(){}});
await moderate('moderation-confirm',{id:'t1'});
if(!elements.get('#main').innerHTML.includes('&lt;검토&gt;'))throw Error('Moderation history missing escaped reason');
location.hash='#tester';handlers.hashchange();
await moderate('tab-t',{tab:'alerts'});
const moderationAlert=elements.get('#main').innerHTML.match(/data-act="open-notification" data-id="([^"]+)"[^>]*><b>운영자가 게임을 숨겼습니다/);
if(!moderationAlert||!elements.get('#main').innerHTML.includes('&lt;검토&gt;'))throw Error('Developer notification is missing the reason');
await moderate('open-notification',{id:moderationAlert[1]});
if(!elements.get('#main').innerHTML.includes('수정하고 재공개 요청'))throw Error('Moderation notification did not open game management');
console.log('PASS hide unreported game, show escaped private reason, and open game management');
location.hash='#developer';handlers.hashchange();
const openRequest={dataset:{section:'requests'}},restoredRequest={dataset:{section:'requests'},open:false};
const openGame={dataset:{game:'t1'},open:true,querySelectorAll:()=>[openRequest]};
const restoredGame={dataset:{game:'t1'},open:false,querySelectorAll:()=>[restoredRequest]};
let managedQueries=0;
document.querySelectorAll=selector=>selector==='.managed-entry'?[managedQueries++===0?openGame:restoredGame]:[];
await handlers.click({target:{closest:s=>s==='[data-act]'?{dataset:{act:'tab-d',tab:'mine'}}:null}});
if(!restoredGame.open||!restoredRequest.open)throw Error('Game management lost its expanded sections after rendering');
delete document.querySelectorAll;
location.hash='#tester';handlers.hashchange();
await handlers.click({target:{closest:s=>s==='[data-act]'?{dataset:{act:'tab-t',tab:'alerts'}}:null}});
if(!elements.get('#main').innerHTML.includes('notification-page'))throw Error('Tester alerts did not render in the main view');
location.hash='#home';handlers.hashchange();
const html=elements.get('#main').innerHTML;
const id=[...html.matchAll(/data-act="open" data-id="([^"]+)"/g)].map(match=>match[1]).find(id=>id==="t3");
const button={dataset:{act:'open',id},disabled:false};
handlers.click({target:{closest:s=>s==='[data-act]'?button:null}});
if(!elements.get('#main').innerHTML.includes('data-form="apply"'))throw Error('Detail missing application');
if(!elements.get('#main').innerHTML.includes('data-act="jump-participation"'))throw Error('Mobile detail missing its participation shortcut');
const ownButton={dataset:{act:'open',id:'t1'},disabled:false};
handlers.click({target:{closest:s=>s==='[data-act]'?ownButton:null}});
if(elements.get('#main').innerHTML.includes('data-form="apply"'))throw Error('Owner can apply to their own test');
console.log('PASS application for other games and owner exclusion');
dispose();

let refreshAccount;
const cloud={user:{id:'member'},canAdmin:false,mountAccount(fn){refreshAccount=fn;return ()=>{};},async snapshot(){return {tests:[]};}};
location.hash='#developer';
const disposeCloud=initialize({cloud,initialState:{tests:[]}});
await handlers.click({target:{closest:selector=>selector==='[data-act]'?{dataset:{act:'tab-d',tab:'new'},disabled:false}:null},preventDefault(){}});
if(!elements.get('#main').innerHTML.includes('data-form="dev"'))throw Error('Member cannot publish');
for(const mark of ['id="f-other"','id="f-other-genres"','id="f-limited"','id="f-unlimited"','data-act="capacity-step"']){
  if(!elements.get('#main').innerHTML.includes(mark))throw Error('Missing registration control: '+mark);
}
const goal='첫 배달 경로를 찾을 때 어디에서 막혔나요?';
let focusedQuestion=false;
elements.set('#f-focus',{value:goal});
elements.set('#survey-builder',{innerHTML:'',querySelectorAll:()=>[]});
elements.set('#survey-builder .qrow[data-i="3"] .q-label',{focus(){focusedQuestion=true;}});
if(!elements.get('#main').innerHTML.includes('data-act="q-add-goal"'))throw Error('Goal question guidance missing');
await handlers.click({target:{closest:s=>s==='[data-act]'?{dataset:{act:'q-add-goal'}}:null}});
if(!elements.get('#survey-builder').innerHTML.includes(`value="${goal}"`)||!focusedQuestion)throw Error('Goal question was not editable after adding it');
cloud.user=null;
await refreshAccount(true);
if(location.hash!=='#home')throw Error('Signed-out route disagrees with the screen');
if(elements.get('#main').innerHTML.includes('data-form="dev"'))throw Error('Developer form survived sign-out');
if(!elements.get('#main').innerHTML.includes('<h1>IndieTest</h1>'))throw Error('Signed-out page did not render');
disposeCloud();
console.log('PASS signed-in member publishing and account reset with empty private state');



// The spotlight draws from every eligible game and stays stable on filter changes.
const now=new Date();
const validDeadline=new Date(now.getTime()+86400000).toISOString().slice(0,10);
const expiredDeadline=new Date(now.getTime()-172800000).toISOString().slice(0,10);
const eligibleGames=Array.from({length:8},(_,i)=>({id:`featured-${i}`,title:`Featured ${i}`,status:'open',vis:'public',slots:5,applicants:0,genre:'퍼즐',platform:'WebGL',deadline:validDeadline}));
const tests=[...eligibleGames,{...eligibleGames[0],id:'expired',deadline:expiredDeadline},{...eligibleGames[0],id:'closed',status:'closed'}];
location.hash='#home';
const originalRandom=Math.random;
let disposeSpotlight;
try{
  Math.random=()=>0.99;
  disposeSpotlight=initialize({cloud,initialState:{tests},homeGenres:false});
  const spotlight=()=>elements.get('#main').innerHTML;
  const homeIds=()=>[...spotlight().matchAll(/class="row-title" data-act="open" data-id="([^"]+)"/g)].map(match=>match[1]);
  if(!spotlight().includes('data-id="featured-7" aria-pressed="true"'))throw Error('The spotlight must include eligible games outside the first six');
  const sampled=homeIds();
  if(sampled.length!==6||new Set(sampled).size!==6||!sampled.includes('featured-7'))throw Error('The home list must sample six distinct games from all eligible games');
  const moreGames=spotlight().match(/href="#tester" data-nav="([^"]+)" data-sub="([^"]+)">더 많은 게임 보기<\/a>/);
  if(!moreGames)throw Error('The home list is missing its link to more games');
  Math.random=()=>0;
  await handlers.click({target:{closest:s=>s==='[data-act]'?{dataset:{act:'clear-filters'}}:null}});
  if(!spotlight().includes('data-id="featured-7" aria-pressed="true"'))throw Error('The spotlight changed during a filter update');
  if(homeIds().join()!==sampled.join())throw Error('The home sample changed during a render with the same candidates');
  const sortBy=value=>handlers.change({target:{id:'sort-filter',value,closest:()=>null}});
  sortBy('new');
  if(homeIds().join()!==eligibleGames.slice().reverse().slice(0,6).map(game=>game.id).join())throw Error('The home sample overrode an explicit sort');
  sortBy('default');
  await handlers.click({target:{closest:s=>s==='[data-nav]'?{dataset:{nav:moreGames[1],sub:moreGames[2]}}:null},preventDefault(){}});
  if((spotlight().match(/class="card game-card"/g)||[]).length!==eligibleGames.length||!spotlight().includes('data-tab="open">모집 중'))throw Error('More games did not open the full recruiting list');
  location.hash='#home';handlers.hashchange();
  if(!spotlight().includes('data-id="featured-0" aria-pressed="true"'))throw Error('The spotlight was not selected again on return to Home');
  if(homeIds().join()===sampled.join())throw Error('Home did not draw a new sample on return');
}finally{
  Math.random=originalRandom;
  disposeSpotlight?.();
}
console.log('PASS randomized spotlight, stable six-game sample, explicit sorting, and navigation to all recruiting games');


const guestGame={...eligibleGames[0],id:'guest-game',allowGuests:true};
const memberGame={...guestGame,id:'member-game',allowGuests:false};
const survey=[{id:'goal',label:'How did the controls feel?',type:'text',required:true}];
const participation={link:'https://example.com/guest-build',how:'Play the test build.',survey,playedBuild:'v1',bugs:[],applicants:1,submitted:false};
const guestActions=[];
const guestCloud={...cloud,hasGuest:()=>guestActions.includes('join'),requireUser(){throw Error('Guest flow invoked login');},
 async guest(action,testId,payload){
  if(testId!==guestGame.id)throw Error('Guest access used for a member-only game');
  guestActions.push(action);
  if(action==='join'&&payload.agreed!==true)throw Error('Consent was not sent');
  if(action==='feedback'){
   if(payload.answers.goal!=='The controls were clear.')throw Error('Guest feedback answer was lost');
   participation.submitted=true;
  }
  return {...participation};
 }
};
location.hash='#home';
const disposeGuest=initialize({cloud:guestCloud,initialState:{tests:[guestGame,memberGame]}});
const openGameDetail=id=>handlers.click({target:{closest:s=>s==='[data-act]'?{dataset:{act:'open',id}}:null}});
const mainHtml=()=>elements.get('#main').innerHTML;
await openGameDetail(memberGame.id);
if(!mainHtml().includes('data-form="apply"')||mainHtml().includes('data-form="guest-join"'))throw Error('Member-only game exposed anonymous joining');
if(mainHtml().includes('data-act="moderation-open"'))throw Error('Visitor can see the operator hide button');
await openGameDetail(guestGame.id);
if(!mainHtml().includes('data-form="guest-join"')||mainHtml().includes(participation.link))throw Error('Guest build was visible before consent');
const submitForm=(form)=>handlers.submit({target:{closest:()=>form},preventDefault(){}});
const submit={disabled:false};
elements.set('#ap-agree',{checked:true});
elements.set('#ap-err',{textContent:''});
await submitForm({dataset:{form:'guest-join',id:guestGame.id},querySelector:()=>submit});
if(!mainHtml().includes(participation.link)||!mainHtml().includes('data-form="feedback"')
   ||!mainHtml().includes('data-form="bug"')||mainHtml().includes('id="bug-file"'))throw Error('Guest play, survey or text-only bug form missing');
elements.set('#a-goal',{value:'The controls were clear.'});
elements.set('#feedback-build',{value:'v1'});
elements.set('#fb-err',{textContent:''});
await submitForm({dataset:{form:'feedback',id:guestGame.id},
 querySelector:selector=>selector==='[type="submit"]'?submit:{value:'none'},querySelectorAll:()=>[]});
if(!mainHtml().includes('설문을 제출했습니다')||mainHtml().includes('data-form="feedback"'))throw Error('Guest can still see the survey after submitting');
await openGameDetail(guestGame.id);
if(!mainHtml().includes('설문을 제출했습니다')||guestActions.join()!=='join,feedback,view')throw Error('Guest completion was not restored');
disposeGuest();
console.log('PASS opt-in guest consent, limited participation form, and survey completion restoration');

let isOperator=false;
const hideRequests=[];
const moderationCloud={
  ...cloud,user:{id:'moderation-user'},get canAdmin(){return isOperator;},
  requireUser(){return true;},
  async command(action,payload){
    hideRequests.push([action,payload]);
    return {tests:[{...memberGame,status:'hidden'},guestGame]};
  }
};
location.hash='#tester';
const disposeModeration=initialize({cloud:moderationCloud,initialState:{tests:[memberGame,guestGame]}});
await openGameDetail(memberGame.id);
await moderate('moderation-open',{id:memberGame.id,operation:'hide'});
if(mainHtml().includes('data-act="moderation-open"')||mainHtml().includes('id="moderation-reason"')||hideRequests.length)throw Error('Ordinary member gained access to inline moderation');
isOperator=true;
await openGameDetail(memberGame.id);
if(!/<div class="actions"><button [^>]*data-act="report-open"[^>]*>[^<]+<\/button><button [^>]*data-act="moderation-open"/.test(mainHtml()))throw Error('Operator hide button is not beside the report button');
await moderate('moderation-open',{id:memberGame.id,operation:'hide'});
if(!mainHtml().includes('id="moderation-reason"'))throw Error('Inline moderation reason field did not open');
await moderate('moderation-cancel');
if(mainHtml().includes('id="moderation-reason"')||hideRequests.length)throw Error('Cancelling inline moderation changed the game');
await moderate('moderation-open',{id:memberGame.id,operation:'hide'});
elements.set('#moderation-error',{textContent:''});
elements.set('#moderation-reason',{value:'   ',focus(){}});
await moderate('moderation-confirm',{id:memberGame.id});
if(!elements.get('#moderation-error').textContent||hideRequests.length)throw Error('Inline moderation accepted a blank reason');
elements.get('#moderation-reason').value=moderationReason;
await moderate('moderation-confirm',{id:memberGame.id});
if(JSON.stringify(hideRequests)!==JSON.stringify([['hide',{testId:memberGame.id,note:moderationReason}]]))throw Error('Inline moderation did not reuse the hide command with the supplied reason');
if(!mainHtml().includes('게임 둘러보기')||mainHtml().includes(`data-act="open" data-id="${memberGame.id}"`))throw Error('Inline moderation did not return to the updated list');
disposeModeration();
console.log('PASS operator-only inline hide, cancel, required reason, command, and return to the updated list');
