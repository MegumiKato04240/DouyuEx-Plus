const fs = require('node:fs');
const [input, output] = process.argv.slice(2);
let code = fs.readFileSync(input, 'utf8');
const nl = code.includes('\r\n') ? '\r\n' : '\n';
function replace(old, next, count = 1) {
  if (code.split(old).length !== count + 1) throw Error(`Unexpected occurrence count: ${String(old).slice(0, 110)}`);
  code = code.split(old).join(next.replace(/\n/g, nl));
}

replace('"use strict";' + nl + '// ==UserScript==', '// ==UserScript==');
replace('// ==/UserScript==', '// @downloadURL  none\n// @updateURL    none\n// ==/UserScript==\n"use strict";');
const version = '2026.12.04.05';
replace('// @version      2026.06.03.01', `// @version      ${version}`);
replace('P="2026.06.03.01"', `P="${version}"`);
// Prevent the built-in updater from offering the upstream script over this local adaptation.
replace('async function di(t=!1){let o=[];', `async function di(t=!1){if(P==="${version}"){if(t)T("DouyuEx " + P + "（本地适配版）");return}let o=[];`);

const start = code.indexOf('var o=document.getElementsByTagName("html")[0].innerHTML,n="$ROOM.room_id ="');
const end = code.indexOf(',W="",m=x("acf_uid")', start);
if (start < 0 || end < 0) throw Error('Missing room ID initializer');
replace(code.slice(start, end), String.raw`
function douyuExRoomId(value){
    if(typeof value!=="number"&&typeof value!=="string")return "";
    const raw=String(value).trim();
    if(!/^\d+$/.test(raw))return "";
    const id=Number(raw);
    return Number.isSafeInteger(id)&&id>0?String(id):"";
}
function douyuExRoomIdFromHtml(html){
    const legacy=html.match(/\$ROOM\.room_id\s*=\s*["']?(\d+)["']?\s*;/);
    const next=html.match(/(?:^|[\s,{])(?:["']roomID["']|roomID)\s*:\s*["']?(\d+)["']?\s*(?=[,}])/);
    return douyuExRoomId(legacy?.[1])||douyuExRoomId(next?.[1]);
}
function douyuExCurrentRoomId(){
    return douyuExRoomId(unsafeWindow.room_id)||douyuExRoomId(unsafeWindow.$ROOM?.room_id)||douyuExRoomIdFromHtml(document.documentElement.innerHTML);
}
function douyuExMainVideo(){
    return document.querySelector('#js-player-video-first [data-role="video-protal-node"] video, #js-player-video-first video#__video2')
        || document.querySelector('.layout-Player-videoEntity video, #videobox video');
}
function douyuExMountTitleControl(control, legacy){
    if(legacy&&legacy.children.length>1)legacy.insertBefore(control,legacy.children[1]);
    else (document.querySelector('[class^="subTitleContainer__"], [class*=" subTitleContainer__"]')||legacy)?.appendChild(control);
}
function douyuExSetupSidebarAds(){
    const setting="Ex_HideSidebarAds",style="Ex_Style_SidebarAds";
    const apply=hide=>{
        if(!hide){U(style);return}
        tl(style,'#js-player-asideTopSuspension, #js-player-asideMain #js-room-activity, '+
            '#js-room-activity > .ActivityQiyuGift, '+
            '#js-player-asideMain .layout-Player-effect, '+
            '#js-player-barrage :is(.BarrageBanner, #js-aside-gift-barrage-banner, .GiftEffect-box, .AsideEffectPlayerDom, .SvgaConfigEffect, .DiamondsFansSvgaPlayerDom, .SysSign-Ad, .ex_giftAnimation)'+
            '{display:none!important}');
    };
    apply(GM_getValue(setting,true));
    GM_registerMenuCommand("切换右侧去广告",()=>{
        const hide=!GM_getValue(setting,true);
        GM_setValue(setting,hide);
        apply(hide);
        T(hide?"右侧去广告：已开启":"右侧去广告：已关闭");
    });
}
var B=douyuExCurrentRoomId(),I=x("acf_uid")`);
replace('t&&(e||o)&&(setTimeout(()=>{y(),d(),c()},1500),clearInterval(n))', 't&&(e||o)&&document.querySelector(".layout-Player-chat")&&(B=douyuExRoomId(unsafeWindow.room_id)||B||douyuExCurrentRoomId())&&(setTimeout(()=>{y(),d(),c()},1500),clearInterval(n))');

replace('function d(){var i=document.createElement', 'function d(){douyuExSetupSidebarAds();var i,l;{const tailBar=document.querySelector(".ChatToolBar__left"),tailChat=document.querySelector(".layout-Player-chat");if(tailBar&&tailChat){i=document.createElement');
replace('l=(i.className="ChatToolBar-DanmakuTail",i.innerHTML=\'<div class="ChatToolBar-DanmakuTail-tip" title="弹幕小尾巴" ></div>\',document.getElementsByClassName("ChatToolBar__left")[0]);', 'l=(i.className="ChatToolBar-DanmakuTail",i.innerHTML=\'<div class="ChatToolBar-DanmakuTail-tip" title="弹幕小尾巴" ></div>\',tailBar);');
replace('(i=document.getElementsByClassName("layout-Player-chat")[0]).insertBefore(l,i.childNodes[0]),window.location.href', '(i=tailChat).prepend(l),window.location.href');
replace('addEventListener("input",function(){Ue()}),(l=!!document.getElementsByClassName', 'addEventListener("input",function(){Ue()})}}(l=!!document.getElementsByClassName');
replace('var l="#DanmakuTail-checkbox",i="#DanmakuTail-input"', 'let l="#DanmakuTail-checkbox",i="#DanmakuTail-input"');

replace('(t=document.querySelector(".ToolbarGiftArea-container")).appendChild(e)', '(t=document.querySelector(".ToolbarGiftArea-container")||document.querySelector("#js-backpack-enter")?.parentElement||document.querySelector("#js-player-toolbar, .PlayerToolbar")||document.querySelector(".layout-Player-chat")).appendChild(e)');
replace('(l=E([".layout-Player-announce",".layout-Player-rankAll"])).insertBefore(i,l.childNodes[0])}document.getElementsByClassName("real-audience")[0].addEventListener', '(l=E([".layout-Player-announce",".layout-Player-rankAll"]))?.prepend(i)}document.getElementsByClassName("real-audience")[0]?.addEventListener');
replace('null!=i&&(l=i.href+"?type=video"', 'null!=i&&document.querySelector(".Title-anchorPicBack")&&(l=i.href+"?type=video"');
replace('t&&1<t.childNodes.length?t.insertBefore(e,t.childNodes[1]):(t=E([".subTitleContainer__-vzhr"])).appendChild(e)', 'douyuExMountTitleControl(e,t)', 2);
replace('document.getElementById("copy-real-live").addEventListener', 'document.getElementById("copy-real-live")?.addEventListener');
replace('document.getElementById("ex-audio-line").addEventListener', 'document.getElementById("ex-audio-line")?.addEventListener');
replace('document.getElementById("js-barrage-list").parentNode.id="js-barrage-list-parent"', '(()=>{const list=document.getElementById("js-barrage-list");if(list?.parentElement)list.parentElement.id="js-barrage-list-parent"})()');

const fansStart=code.indexOf('(async()=>{var t=[],e=await fetch("https://www.douyu.com/member/cp/getFansBadgeList"');
const fansEnd=code.indexOf(',document.createElement("div"))',fansStart);
if(fansStart<0||fansEnd<0)throw Error('Missing badge list initializer');
replace(code.slice(fansStart,fansEnd), `(async()=>{
        if(!I)return;
        try{
            const response=await fetch("https://www.douyu.com/member/cp/getFansBadgeList",{credentials:"include"});
            if(!response.ok)return;
            const page=new DOMParser().parseFromString(await response.text(),"text/html");
            const rooms=page.querySelectorAll(".fans-badge-list [data-fans-room]");
            To=Array.from(rooms,node=>node.getAttribute("data-fans-room"));
        }catch(error){console.debug("[DouyuEx] 粉丝牌列表暂不可用",error)}
    })()`);

replace('j.isShow=e.data.show_status,dn(),setInterval(dn,15e4),setInterval(cn,5e3)', 'j.isShow=e.data.show_status,document.getElementById("real-audience__total")&&(douyuExRefreshAudience(),setInterval(douyuExRefreshAudience,15e4),setInterval(cn,5e3))');
replace('async function dn(){', 'function douyuExRefreshAudience(){if(document.getElementById("real-audience__total"))dn().catch(error=>console.debug("[DouyuEx] 直播统计暂不可用",error))}\nasync function dn(){');
replace('t=document.getElementById("real-audience__watchtime");"none"==e.style.display', 't=document.getElementById("real-audience__watchtime");if(!e||!t)return;"none"==e.style.display');
replace('async function Qt(){e=B;', 'async function Qt(){if(!I||!B)return;e=B;');
replace('e=e.data.taskIds.join(",");t(e)', 't(Array.isArray(e?.data?.taskIds)?e.data.taskIds.join(","):"")');
replace('o=(n=t,await new Promise', 'o=t?(n=t,await new Promise');
replace('t(e.data.list)}).catch(e=>{console.log("请求失败!",e),o(e)})}));for(let e=0;e<o.length;e++)', 't(Array.isArray(e?.data?.list)?e.data.list:[])}).catch(e=>{console.log("请求失败!",e),o(e)})})):[];for(let e=0;e<o.length;e++)');
replace('(async()=>{Qt(),setInterval(Qt,35e3)})()', 'I&&(()=>{const run=()=>Qt().catch(error=>console.debug("[DouyuEx] 等级任务暂不可用",error));run();setInterval(run,35e3)})()');

replace('document.getElementById("js-player-toolbar").addEventListener("mouseover",o),document.getElementById("js-player-asideMain").addEventListener("mouseover",o),E([".inputView-2a65aa",".inputView-620ab7"]).addEventListener("focus",()=>{_r=!0}),E([".inputView-2a65aa",".inputView-620ab7"]).addEventListener("blur",()=>{_r=!1})', 'document.getElementById("js-player-toolbar")?.addEventListener("mouseover",o),document.getElementById("js-player-asideMain")?.addEventListener("mouseover",o),E([".inputView-2a65aa",".inputView-620ab7","#js-player-video-first [class^=inputView-]",".ChatSend-txt"])?.addEventListener("focus",()=>{_r=!0}),E([".inputView-2a65aa",".inputView-620ab7","#js-player-video-first [class^=inputView-]",".ChatSend-txt"])?.addEventListener("blur",()=>{_r=!1})');
replace('document.getElementsByClassName("disable-23f484")[0].innerHTML="DouyuEx_"+P', 'document.getElementsByClassName("disable-23f484")[0]&&(document.getElementsByClassName("disable-23f484")[0].textContent="DouyuEx_"+P)');
replace('document.getElementById("__video2")||document.querySelector(".layout-Player-videoEntity video")', 'douyuExMainVideo()');
replace('document.querySelector(".layout-Player-videoEntity video")', 'douyuExMainVideo()', 2);
replace('document.getElementById("__video2")', 'douyuExMainVideo()', 11);
replace('n=document.querySelector("video");Ja?', 'n=douyuExMainVideo();if(!n)return;V=n;Ja?');

// The player control bar can render before its context menu in Tampermonkey.
replace('if(E([".right-e7ea5d",".right-17e251"])){clearInterval(s),V=douyuExMainVideo()', 'if(E([".right-e7ea5d",".right-17e251"])&&document.querySelector(".menu-da2a9e")){clearInterval(s),V=douyuExMainVideo()');
replace('if(E([".right-e7ea5d",".right-17e251"])){clearInterval(d);{let e=document.createElement("li")', 'if(E([".right-e7ea5d",".right-17e251"])&&document.querySelector(".menu-da2a9e")){clearInterval(d);{let e=document.createElement("li")');
replace('(e=document.getElementsByClassName("menu-da2a9e")[0]).insertBefore(t,e.childNodes[1])', '(e=document.querySelector(".menu-da2a9e"))?.insertBefore(t,e.childNodes[1]||null)');
replace('function K(){return new Promise(t=>{fetch("https://www.douyu.com/member/cp",{method:"GET",mode:"no-cors",credentials:"include"}).then(e=>e.text()).then(e=>{e=(e=(new DOMParser).parseFromString(e,"text/html")).getElementsByClassName("uname_con")[0].title;t(e)}).catch(e=>{console.error("请求失败",e)})})}', `async function K(){
    if(!I)return "";
    try{
        const response=await fetch("https://www.douyu.com/member/cp",{credentials:"include"});
        if(!response.ok)return "";
        return new DOMParser().parseFromString(await response.text(),"text/html").querySelector(".uname_con")?.title||"";
    }catch{return ""}
}`);

// Next also reserves space inside the hovered fullscreen controls and dialog.
replace('function fn(){return"hidden"==document.getElementsByClassName("PlayerToolbar-ContentRow")[0].style.visibility}', `const douyuExNextGiftStyle="Ex_Style_HideGiftNext";
const douyuExNextControls='#js-player-main [class^="stream__"] :has(> #js-player-controlbar)';
function douyuExUsesNextGiftLayout(){return !!document.querySelector(".live-next-body")}
function fn(){
    return douyuExUsesNextGiftLayout()?!!document.getElementById(douyuExNextGiftStyle):document.querySelector(".PlayerToolbar-ContentRow")?.style.visibility==="hidden";
}
function douyuExSetGiftLayout(hidden,row,video){
    if(douyuExUsesNextGiftLayout()){
        if(hidden){
            Ft();
            tl(douyuExNextGiftStyle,'#js-player-main [class^="interactive__"]:has(> #js-player-toolbar){display:none!important}'+
                '#js-player-main [class^="stream__"]:has(#js-player-video-case):has(#js-player-controlbar),#js-player-main #js-player-dialog{bottom:0!important}'+
                douyuExNextControls+'{padding-bottom:0!important}');
            zt();
        }else{
            U(douyuExNextGiftStyle);
            Ht();
        }
    }else if(hidden){
        row.style.visibility="hidden";
        Ft();
        video.style.setProperty("bottom","0");
        video.style.setProperty("z-index","25");
    }else{
        row.style.removeProperty("visibility");
        Ht();
        video.style.removeProperty("bottom");
        video.style.removeProperty("z-index");
    }
}`);
replace(`function Dt(){var e=document.getElementsByClassName("PlayerToolbar-ContentRow")[0];return e&&"hidden"===e.style.visibility}`, 'function Dt(){return fn()}');
replace('n&&(e=document.getElementById("js-player-toolbar"),o=document.getElementById("ex-vtoolbar-menu"),e?', 'n&&(e=douyuExUsesNextGiftLayout()?document.getElementById("js-player-controlbar"):document.getElementById("js-player-toolbar"),o=document.getElementById("ex-vtoolbar-menu"),e?');
replace('}{function a(){let e=!1;var t=!!(document.fullscreenElement', '}{function a(){if(douyuExUsesNextGiftLayout())return;let e=!1;var t=!!(document.fullscreenElement');
replace('new q(".right-e7ea5d",!0,()=>{a()}),new q(".right-17e251",!0,()=>{a()}),new q(".video__VfhVg",!0,e=>{for(var t of e)t.target.className.includes("toggle__P8TKM")&&a()});', 'douyuExUsesNextGiftLayout()?tl("Ex_Style_NextControls",douyuExNextControls+":not(:has(> #js-player-controlbar [class^=ControlBar-].is-hidden)){bottom:0!important}"):(new q(".right-e7ea5d",!0,()=>{a()}),new q(".right-17e251",!0,()=>{a()}));');
replace('e&&t&&o&&("hidden"==e.style.visibility?(e.style.visibility="visible",Ht(),t.style="",', 'e&&t&&o&&(fn()?(douyuExSetGiftLayout(!1,e,t),');
replace('(e.style.visibility="hidden",Ft(),t.style="bottom:0;z-index:25",o.innerText=', '(douyuExSetGiftLayout(!0,e,t),o.innerText=');
replace('o=document.getElementById("refresh-video3"),n=document.getElementById("js-player-toolbar"),i.style.visibility="hidden",e.style="bottom:0;z-index:25",n.style="z-index:30",null!=(i=localStorage.getItem("ExSave_FullScreen"))&&JSON.parse(i).isFullScreen&&(n.style="z-index:20"),document.getElementsByClassName("live-next-body")[0]&&(n.parentElement.style="z-index:20"),', 'o=document.getElementById("refresh-video3"),n=document.getElementById("js-player-toolbar"),i&&e&&douyuExSetGiftLayout(!0,i,e),!douyuExUsesNextGiftLayout()&&n&&n.style.setProperty("z-index",localStorage.getItem("ExSave_FullScreen")&&JSON.parse(localStorage.getItem("ExSave_FullScreen")).isFullScreen?"20":"30"),');

fs.writeFileSync(output,code);
