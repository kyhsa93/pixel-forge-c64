/* Local wall-clock calendar and game-duration helpers. No network time needed. */
(function(root){
"use strict";
const SECOND=1000,MINUTE=60000,HOUR=3600000,DAY=86400000,CATCHUP=72*HOUR;
const dayKey=ms=>{const d=new Date(ms);return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/DAY)};
const resetKey=ms=>{const d=new Date(ms);return dayKey(ms)-(d.getHours()<6?1:0)};
const weekKey=ms=>Math.floor(resetKey(ms)/7); // 1970-01-01 was Thursday.
function nextReset(ms,weekly=false){const d=new Date(ms);if(weekly){const days=(4-d.getDay()+7)%7;d.setDate(d.getDate()+days);d.setHours(6,0,0,0);if(+d<=ms)d.setDate(d.getDate()+7)}else{d.setHours(6,0,0,0);if(+d<=ms)d.setDate(d.getDate()+1)}return +d}
const nextMinute=ms=>(Math.floor(ms/MINUTE)+1)*MINUTE;
const hour=ms=>new Date(ms).getHours();
const format=ms=>{let s=Math.max(0,Math.ceil(ms/SECOND));if(s>=86400)return Math.floor(s/86400)+"일 "+Math.floor(s%86400/3600)+"시간";if(s>=3600)return Math.floor(s/3600)+"시간 "+Math.floor(s%3600/60)+"분";if(s>=60)return Math.floor(s/60)+"분 "+String(s%60).padStart(2,"0")+"초";return s+"초"};
const localDate=ms=>{const d=new Date(ms),pad=n=>String(n).padStart(2,"0");return d.getFullYear()+"."+pad(d.getMonth()+1)+"."+pad(d.getDate())};
const localTime=ms=>{const d=new Date(ms),pad=n=>String(n).padStart(2,"0");return pad(d.getHours())+":"+pad(d.getMinutes())+":"+pad(d.getSeconds())};
const timezone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||"기기 현지 시간";
const phase=ms=>{const h=hour(ms);return h>=6&&h<9?"아침":h>=9&&h<18?"낮":h>=18&&h<21?"저녁":"밤"};
const isReal=w=>!!w.clock;
const active=p=>!!p.pending;
const busy=p=>!!(p.pending||p.party||p.raid||p.pvp||p.travel);
const used=(w,p)=>w.clock?!!p.pending:p.lastActionDay===w.day;
const expiry=(w,l)=>w.clock?l.expiresAt<=w.clock.now:l.expires<=w.day;
const lotRemaining=(w,l)=>w.clock?format(l.expiresAt-w.clock.now):Math.max(0,l.expires-w.day)+"일";
const remaining=(w,record)=>w.clock?format((record.endsAt||record.deadlineAt||w.clock.now)-w.clock.now):Math.max(0,record.remaining)+"일";
const durations={solo:90*SECOND,gather:45*SECOND,gatherProf:30*SECOND,craft:30*SECOND,rest:60*SECOND,eventHelp:90*SECOND};
const labels={solo:"필드 사냥",gather:"채집·판매",gatherProf:"전문 채집",craft:"제작",rest:"여관 휴식",eventHelp:"월드 이벤트 대응"};
const clockState=now=>({version:1,now:Math.floor(now),nextPulse:nextMinute(now),dayKey:dayKey(now),dailyKey:resetKey(now),weekKey:weekKey(now),skipped:0});
const api={SECOND,MINUTE,HOUR,DAY,CATCHUP,dayKey,resetKey,weekKey,nextReset,nextMinute,hour,format,localDate,localTime,timezone,phase,isReal,active,busy,used,expiry,lotRemaining,remaining,durations,labels,clockState};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostClock=api;
})(typeof globalThis!=="undefined"?globalThis:this);
