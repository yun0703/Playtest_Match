import assert from 'node:assert/strict';
import {deadlineTime,deadlineState,deadlineNotifications,dateAfterDays,seoulDate,participationStep,bugValidation,migrateFeatures,capacityFull,remainingCapacity,capacityValidation,maximumDeadline,deadlineValidation,recruitmentOpen} from './src/playtest-features.js';
import {validateMedia,IMAGE_LIMIT,VIDEO_LIMIT} from './src/media-store.js';
import {initialShelfIndex} from './src/edition/shelf.js';
const due=deadlineTime('2026-11-16');
assert.equal(maximumDeadline('2026-11-21'),'2027-01-21');
assert.equal(maximumDeadline('2026-12-31'),'2027-02-28');
assert.equal(maximumDeadline('2023-12-31'),'2024-02-29');
assert.equal(maximumDeadline('2026-07-31'),'2026-09-30');
assert.equal(deadlineValidation('2027-01-21','2026-11-21','','2026-11-21'),'');
assert.ok(deadlineValidation('2027-01-22','2026-11-21','','2026-11-21'));
assert.ok(deadlineValidation('','2026-11-21','','2026-11-21'));
assert.ok(deadlineValidation('2026-02-30','2026-01-01','','2026-01-01'));
assert.ok(deadlineValidation('2026-11-20','2026-11-01','','2026-11-21'));
assert.equal(deadlineValidation('2026-11-20','2026-11-01','2026-11-20','2026-11-21'),'');
assert.ok(deadlineValidation('2027-02-01','2026-11-21','2027-01-21','2027-01-01'));
assert.equal(recruitmentOpen({status:'open',deadline:'2026-11-16'},due),true);
assert.equal(recruitmentOpen({status:'open',deadline:'2026-11-16'},due+1),false);
assert.equal(recruitmentOpen({status:'open',deadline:''},due),false);
assert.equal(recruitmentOpen({status:'closed',deadline:'2026-11-16'},due),false);
const shelfNow=new Date('2026-12-02T00:05:00+09:00');
const shelfGames=[
 {placeholder:true,status:'open',deadline:'2026-12-02'},
 {status:'closed',deadline:'2026-12-04'},
 {status:'open',deadline:'2026-12-01'},
 {status:'open',deadline:'2026-12-10'},
 {status:'open',deadline:'2026-12-02'},
 {status:'open',deadline:'2026-12-09'},
 {status:'open',deadline:'2026-12-15'}
];
assert.equal(initialShelfIndex(shelfGames,shelfNow,()=>0),4);
assert.equal(initialShelfIndex(shelfGames,shelfNow,()=>0.99),5);
assert.equal(initialShelfIndex(shelfGames.slice(0,4).concat(shelfGames[6]),shelfNow,()=>0),3);
assert.equal(initialShelfIndex(shelfGames.slice(0,4).concat(shelfGames[6]),shelfNow,()=>0.99),4);
assert.equal(initialShelfIndex(shelfGames.slice(0,3),shelfNow,()=>0),-1);
assert.equal(capacityValidation(1,''),'');
assert.equal(capacityValidation(50,''),'');
for(const slots of [0,-1,1.5,51,NaN,Infinity,undefined,'1'])assert.ok(capacityValidation(slots,''));
assert.equal(capacityValidation(null,'2026-11-16'),'');
assert.ok(capacityValidation(null,''));
assert.ok(capacityValidation(null,'2026-02-30'));
assert.ok(capacityValidation(1,'',2));
assert.equal(capacityValidation(null,'2026-11-16',200),'');
assert.equal(capacityFull({slots:1,applicants:1}),true);
assert.equal(capacityFull({slots:2,applicants:1}),false);
assert.equal(capacityFull({slots:null,applicants:10000}),false);
assert.equal(remainingCapacity({slots:null,applicants:10000}),Infinity);
assert.equal(deadlineState('2026-11-16',due+1),'overdue');
assert.equal(due,Date.parse('2026-11-16T14:59:59.999Z'));
assert.ok(Number.isNaN(deadlineTime('2026-02-30')));
assert.equal(deadlineState('',due),'none');
assert.equal(deadlineState('2026-11-16',due),'soon');
assert.equal(deadlineState('2026-11-16',due+1),'overdue');
assert.equal(deadlineState('2026-11-16',due-48*3600000),'soon');
assert.equal(deadlineState('2026-11-16',due-48*3600000-1),'open');
assert.equal(seoulDate(new Date('2026-11-16T16:00:00Z')),'2026-11-17');
assert.equal(dateAfterDays(1,new Date('2026-12-31T01:00:00Z')),'2027-01-01');
const state=migrateFeatures({tests:[{id:'a',deadline:'2026-11-16',status:'open'}],mine:{a:{status:'applied'}}});
assert.equal(deadlineNotifications(state,due).length,1);
assert.equal(deadlineNotifications(state,due)[0].id,deadlineNotifications(state,due-1)[0].id);
state.mine.a.status='done';assert.equal(deadlineNotifications(state,due).length,0);
state.mine.a.status='waiting';assert.equal(deadlineNotifications(state,due).length,0);
state.mine.a.status='applied';state.tests[0].status='hidden';assert.equal(deadlineNotifications(state,due).length,0);
assert.equal(participationStep({status:'waiting'}),1);
assert.equal(participationStep({status:'applied'}),2);
assert.equal(participationStep({status:'applied',startedAt:'date'}),3);
assert.equal(participationStep({status:'done'}),4);
const image={type:'image/png',size:IMAGE_LIMIT},video={type:'video/mp4',size:VIDEO_LIMIT};
assert.equal(validateMedia([], [image,video]),'');
assert.notEqual(validateMedia([], [{...image,size:IMAGE_LIMIT+1}]),'');
assert.notEqual(validateMedia([], [{...video,size:VIDEO_LIMIT+1}]),'');
assert.notEqual(validateMedia([], [{type:'image/svg+xml',size:100}]),'');
assert.notEqual(validateMedia(Array.from({length:6},()=>({kind:'image'})),[image]),'');
assert.notEqual(validateMedia([],[video],{imagesOnly:true,maxImages:1,maxVideos:0}),'');
assert.notEqual(validateMedia([{kind:'video'}],[video]),'');
assert.notEqual(validateMedia([], [{...image,size:0}]),'');
const bug={title:'Crash',description:'The game crashes on the title screen.',steps:'Start the game then press play.',device:'Windows 11',severity:'critical'};
assert.equal(bugValidation(bug),'');
assert.notEqual(bugValidation({...bug,steps:''}),'');
assert.notEqual(bugValidation({...bug,severity:'invalid'}),'');
console.log('PASS deadline boundaries and time zone, reminder eligibility, progress, upload limits and bug validation');

const {validateFeedbackIssue,isLegacyBugQuestion}=await import('./src/playtest-features.js');
const reports=[{id:'b1',testId:'t1',testerId:'me'},{id:'b2',testId:'t2',testerId:'me'},{id:'b3',testId:'t1',testerId:'other'}];
assert.equal(validateFeedbackIssue('none',[],reports,'t1'),'');
assert.equal(validateFeedbackIssue('reported',['b1'],reports,'t1'),'');
for(const ids of [[],['missing'],['b2'],['b3']])assert.notEqual(validateFeedbackIssue('reported',ids,reports,'t1'),'');
assert.notEqual(validateFeedbackIssue('new',[],reports,'t1'),'');
assert.notEqual(validateFeedbackIssue('',[],reports,'t1'),'');
assert.equal(isLegacyBugQuestion({type:'text',required:false,label:'발견한 버그가 있다면 적어 주세요.'}),true);
assert.equal(isLegacyBugQuestion({type:'text',required:true,label:'발견한 버그가 있다면 적어 주세요.'}),false);
assert.equal(isLegacyBugQuestion({type:'text',required:false,label:'커스텀 질문'}),false);
console.log('PASS issue linking ownership, wrong-test prevention, new-report gate and legacy question preservation');

const {bugListHtml}=await import('./src/feature-views.js');
const linkedBug={id:'linked',testId:'qa-test',testerId:'tester-account',title:'Linked tester issue',severity:'normal',status:'new',createdAt:'2026-11-21T00:00:00Z',attachments:[]};
assert.ok(!bugListHtml({id:'qa-test'},[linkedBug]).includes(linkedBug.title));
const developerSummary=bugListHtml({id:'qa-test'},[linkedBug],{ownOnly:false});
assert.ok(developerSummary.includes(linkedBug.title));
assert.ok(!developerSummary.includes('data-form="bug-status"'));
assert.ok(!bugListHtml({id:'different-test'},[linkedBug],{ownOnly:false}).includes(linkedBug.title));
console.log('PASS developer linked bug visibility, read-only summary and test isolation');
