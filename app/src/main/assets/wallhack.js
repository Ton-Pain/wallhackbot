(() => {
  if (window.__WALLHACK_EXT_LOADED__) return;
  window.__WALLHACK_EXT_LOADED__ = true;

  const DEFAULT_SERVER = "https://bot-1798095100-8754-qufpx.bothost.tech";
  const COLORS = ["blue", "red", "green", "yellow"];

  let authToken = "";
  let enabled = true;
  let lastSolvedSig = "";
  let lastMove = null;
  let lastGeom = null;
  let isFetching = false;
  let reqSeq = 0;
  let debounceTimer = null;

  function injectStyles() {
    if (document.getElementById("wh-ext-styles")) return;
    const st = document.createElement("style");
    st.id = "wh-ext-styles";
    st.textContent = `
      #wh-hl-layer{position:absolute;inset:0;pointer-events:none!important;z-index:45}
      .wh-hl-step{position:absolute;box-sizing:border-box;border-radius:10px;border:3px solid #39e0a1;background:rgba(57,224,161,.24);box-shadow:0 0 18px rgba(57,224,161,.72),inset 0 0 10px rgba(57,224,161,.35);display:flex;align-items:center;justify-content:center;animation:whPulse 1.15s ease-in-out infinite;pointer-events:none!important}
      .wh-hl-step::after{content:"";width:11px;height:11px;border-radius:50%;background:#d9fff0;box-shadow:0 0 10px #39e0a1}
      .wh-hl-wall{position:absolute;box-sizing:border-box;border-radius:999px;background:linear-gradient(90deg,#39e0a1,#8affd4);border:1.5px solid #e8fff6;box-shadow:0 0 18px rgba(57,224,161,.92),0 0 6px rgba(255,255,255,.7);animation:whPulse 1.15s ease-in-out infinite;pointer-events:none!important}
      .wh-quad .wh-hl-step{border-color:#ff2df0;background:rgba(255,45,240,.22);box-shadow:0 0 18px rgba(255,45,240,.78),inset 0 0 10px rgba(255,45,240,.35)}
      .wh-quad .wh-hl-step::after{background:#ffd9fc;box-shadow:0 0 10px #ff2df0}
      .wh-quad .wh-hl-wall{background:linear-gradient(90deg,#ff2df0,#ff99f8);border-color:#ffe8fe;box-shadow:0 0 18px rgba(255,45,240,.92),0 0 6px rgba(255,255,255,.7)}
      @keyframes whPulse{0%,100%{opacity:.96;transform:scale(1)}50%{opacity:.72;transform:scale(.97)}}
      @keyframes whSpin{to{transform:rotate(360deg)}}
      #wh-think-ring{position:absolute;pointer-events:none!important;z-index:46;border-radius:50%;border:3px solid transparent;border-top-color:#39e0a1;border-right-color:rgba(57,224,161,.5);animation:whSpin .7s linear infinite;box-shadow:0 0 16px rgba(57,224,161,.55)}
      #wh-pill{position:fixed;bottom:14px;left:14px;z-index:2147483640;display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:999px;background:rgba(13,21,38,.92);border:1px solid rgba(72,108,168,.55);box-shadow:0 8px 24px rgba(0,0,0,.45);color:#eef4ff;font:600 12px/1 Inter,system-ui,sans-serif;user-select:none;backdrop-filter:blur(8px);cursor:grab}
      #wh-pill:active{cursor:grabbing}
      #wh-dot{width:8px;height:8px;border-radius:50%;background:#64748b;flex:none}
      #wh-dot.ready{background:#39e0a1;box-shadow:0 0 8px #39e0a1}
      #wh-dot.busy{background:#fbbf24;box-shadow:0 0 8px #fbbf24}
      #wh-dot.err{background:#f87171;box-shadow:0 0 8px #f87171}
      #wh-status{max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#dbe7ff}
      .wh-btn{border:0;background:rgba(52,127,255,.22);color:#cfe0ff;border-radius:999px;padding:4px 8px;font:700 11px/1 Inter,system-ui,sans-serif;cursor:pointer}
      .wh-btn:hover{background:rgba(52,127,255,.42)}
      .wh-btn.off{background:rgba(100,116,139,.25);color:#94a3b8}
    `;
    document.head.appendChild(st);
  }

  let pillEl=null,dotEl=null,statusEl=null,toggleBtn=null;
  function ensurePill(){
    if(pillEl&&document.body.contains(pillEl))return;
    pillEl=document.createElement("div");pillEl.id="wh-pill";
    dotEl=document.createElement("span");dotEl.id="wh-dot";
    statusEl=document.createElement("span");statusEl.id="wh-status";statusEl.textContent="WallHack";
    const calcBtn=document.createElement("button");calcBtn.className="wh-btn";calcBtn.textContent="Ход";
    calcBtn.addEventListener("click",(e)=>{e.stopPropagation();lastSolvedSig="";evaluateBoard(true);});
    toggleBtn=document.createElement("button");toggleBtn.className="wh-btn";
    toggleBtn.addEventListener("click",(e)=>{
      e.stopPropagation();enabled=!enabled;try{localStorage.setItem("wh_enabled",enabled?"true":"false");}catch(e){}syncToggleBtn();
      if(!enabled){clearHighlight();hideThinking();setPillState("off","Пауза");}
      else{lastSolvedSig="";evaluateBoard(false);}
    });
    pillEl.appendChild(dotEl);pillEl.appendChild(statusEl);pillEl.appendChild(calcBtn);pillEl.appendChild(toggleBtn);
    document.body.appendChild(pillEl);syncToggleBtn();
    let dragging=false,sx=0,sy=0,ol=0,ot=0;
    pillEl.addEventListener("pointerdown",(e)=>{if(e.target.tagName==="BUTTON")return;dragging=true;const r=pillEl.getBoundingClientRect();sx=e.clientX;sy=e.clientY;ol=r.left;ot=r.top;pillEl.setPointerCapture(e.pointerId);});
    pillEl.addEventListener("pointermove",(e)=>{if(!dragging)return;pillEl.style.left=Math.max(6,Math.min(window.innerWidth-pillEl.offsetWidth-6,ol+(e.clientX-sx)))+"px";pillEl.style.top=Math.max(6,Math.min(window.innerHeight-pillEl.offsetHeight-6,ot+(e.clientY-sy)))+"px";pillEl.style.bottom="auto";});
    pillEl.addEventListener("pointerup",()=>{dragging=false;});
  }
  function syncToggleBtn(){if(!toggleBtn)return;toggleBtn.textContent=enabled?"ON":"OFF";toggleBtn.classList.toggle("off",!enabled);}
  function setPillState(s,t){ensurePill();dotEl.className=s==="ready"?"ready":s==="busy"?"busy":s==="err"?"err":"";statusEl.textContent=t;}

  function showThinking(board, myColor){
    hideThinking();
    if(!board||!myColor)return;
    const pawn=board.querySelector(".pawn."+myColor+":not(.ghost):not(.preview):not(.gone)");
    if(!pawn)return;
    const pl=parsePx(pawn,"left"),pt=parsePx(pawn,"top"),pw=parsePx(pawn,"width"),ph=parsePx(pawn,"height");
    const ring=document.createElement("div");
    ring.id="wh-think-ring";
    const size=Math.max(pw,ph)+18;
    ring.style.width=size+"px";ring.style.height=size+"px";
    ring.style.left=(pl+pw/2-size/2)+"px";
    ring.style.top=(pt+ph/2-size/2)+"px";
    board.appendChild(ring);
  }
  function hideThinking(){const el=document.getElementById("wh-think-ring");if(el)el.remove();}

  function parsePx(el,prop){const v=parseFloat(el.style[prop]);if(!Number.isNaN(v))return v;return parseFloat(getComputedStyle(el)[prop])||0;}
  function getColorClass(el){if(!el)return null;for(const c of COLORS){if(el.classList.contains(c)||el.classList.contains("my-"+c))return c;}return null;}
  function parseWallsNum(el,fb){if(!el)return fb;const m=(el.textContent||"").match(/(\d+)/);return m?parseInt(m[1],10):fb;}

  function isGameActive(){
    const screen=document.getElementById("screen-game");
    if(!screen||!screen.classList.contains("active"))return false;
    const go=document.getElementById("overlay-gameover");if(go&&!go.hidden)return false;
    const rp=document.getElementById("replay-bar");if(rp&&!rp.hidden)return false;
    return true;
  }

  function cellCW(r,c,n){return{r:c,c:n-1-r};}
  function wallCW(w,m){return{r:w.c,c:m-1-w.r,o:w.o==="h"?"v":"h"};}
  function spinWall(w,k,rows,cols){
    if(!k)return{r:w.r,c:w.c,o:w.o};
    const m=(k%2?Math.max(cols,rows):rows)-1;
    let p={r:w.r,c:w.c,o:w.o};for(let i=0;i<k;i++)p=wallCW(p,m);return p;
  }

  function readBoardGeometry(board){
    const cellEls=board.querySelectorAll(".cell[data-vr][data-vc]");
    if(!cellEls.length)return null;
    let maxR=0,maxC=0;const cells=new Map();
    for(const el of cellEls){
      const r=+el.dataset.vr,c=+el.dataset.vc;
      if(Number.isNaN(r)||Number.isNaN(c))continue;
      if(r>maxR)maxR=r;if(c>maxC)maxC=c;
      const left=parsePx(el,"left"),top=parsePx(el,"top"),w=parsePx(el,"width"),h=parsePx(el,"height");
      cells.set(r+","+c,{r,c,left,top,w,h,cx:left+w/2,cy:top+h/2});
    }
    const rows=maxR+1,cols=maxC+1;
    const c00=cells.get("0,0"),c11=cells.get("1,1");
    if(!c00||!c11||rows<5||cols<5)return null;
    const stepX=c11.left-c00.left,stepY=c11.top-c00.top;
    if(stepX<=1||stepY<=1)return null;
    return{rows,cols,cells,c00,stepX,stepY,cellW:c00.w,cellH:c00.h};
  }

  function detectViewTurns(board,geom){
    const{rows,cols,c00,stepX,stepY}=geom;
    const walls=[...board.querySelectorAll(".wall[data-w]:not(.ghost):not(.preview):not(.drag)")];
    if(!walls.length)return 0;
    let bestK=0,bestScore=-1;
    for(const k of [0,1,2,3]){
      let score=0;
      for(const el of walls.slice(0,8)){
        const parts=(el.dataset.w||"").split(",");
        if(parts.length!==3)continue;
        const logical={r:+parts[0],c:+parts[1],o:parts[2]==="v"?"v":"h"};
        if(Number.isNaN(logical.r))continue;
        const view=spinWall(logical,k,rows,cols);
        const expX=c00.cx+(view.c+0.5)*stepX;
        const expY=c00.cy+(view.r+0.5)*stepY;
        const cx=parsePx(el,"left")+parsePx(el,"width")/2;
        const cy=parsePx(el,"top")+parsePx(el,"height")/2;
        if(Math.hypot(cx-expX,cy-expY)<Math.max(stepX,stepY)*0.55)score++;
      }
      if(score>bestScore){bestScore=score;bestK=k;}
    }
    return bestK;
  }

  function readGameState(){
    if(!isGameActive())return null;
    const board=document.getElementById("board");
    if(!board)return null;
    const geom=readBoardGeometry(board);
    if(!geom)return null;
    const{rows,cols,cells,stepX,stepY}=geom;

    const quadRow=document.getElementById("quad-row");
    const isQuad=(rows===11&&cols===11)||(quadRow&&!quadRow.hidden&&quadRow.children.length>=3);
    const mode=isQuad?"quad":(rows===13||cols===13?"race":"duel");
    const viewTurns=detectViewTurns(board,geom);

    const chipMe=document.getElementById("chip-me");
    const chipOpp=document.getElementById("chip-opp");
    let myColor=getColorClass(board)||getColorClass(chipMe);
    if(!myColor)myColor=getColorClass(board.querySelector(".zone-band.bottom"));
    if(!myColor&&isQuad&&quadRow)myColor=getColorClass(quadRow.firstElementChild);
    if(!myColor)myColor="blue";

    const pawnsView={};
    for(const p of board.querySelectorAll(".pawn")){
      if(p.hidden||p.style.display==="none")continue;
      if(p.classList.contains("ghost")||p.classList.contains("preview")||p.classList.contains("gone"))continue;
      const col=getColorClass(p);if(!col)continue;
      const px=parsePx(p,"left")+parsePx(p,"width")/2;
      const py=parsePx(p,"top")+parsePx(p,"height")/2;
      let best=null,bestD=Infinity;
      for(const cell of cells.values()){const d=Math.hypot(cell.cx-px,cell.cy-py);if(d<bestD){bestD=d;best=cell;}}
      if(best&&bestD<Math.max(stepX,stepY)*0.8)pawnsView[col]={r:best.r,c:best.c};
    }
    if(!pawnsView[myColor])return null;

    const wallList=[];const seen=new Set();const placedByColor={};
    for(const w of board.querySelectorAll(".wall[data-w]")){
      if(w.classList.contains("ghost")||w.classList.contains("preview")||w.classList.contains("drag"))continue;
      const parts=(w.dataset.w||"").trim().split(",");
      if(parts.length!==3)continue;
      const logical={r:+parts[0],c:+parts[1],o:parts[2]==="v"?"v":"h"};
      if(Number.isNaN(logical.r)||Number.isNaN(logical.c))continue;
      const view=spinWall(logical,viewTurns,rows,cols);
      if(view.r<0||view.r>rows-2||view.c<0||view.c>cols-2)continue;
      const key=view.r+","+view.c+","+view.o;
      if(seen.has(key))continue;
      seen.add(key);wallList.push(key);
      const wCol=getColorClass(w);if(wCol)placedByColor[wCol]=(placedByColor[wCol]||0)+1;
    }
    wallList.sort();

    const initWalls=mode==="quad"?7:(mode==="race"?15:10);
    const meWallsEl=document.getElementById("me-walls")||document.getElementById("dock-walls");
    const oppWallsEl=document.getElementById("opp-walls");
    const meWalls=parseWallsNum(meWallsEl,Math.max(0,initWalls-(placedByColor[myColor]||0)));
    const players={me:{r:pawnsView[myColor].r,c:pawnsView[myColor].c,walls:meWalls,active:true}};

    if(mode==="quad"){
      const wallByColor={};
      if(quadRow){
        for(const card of quadRow.children){
          const cc=getColorClass(card)||getColorClass(card.querySelector(".q-dot"));
          if(!cc)continue;
          const wm=(card.querySelector(".q-walls")?.textContent||card.textContent||"").match(/(\d+)/);
          if(wm)wallByColor[cc]=+wm[1];
        }
      }
      const others=Object.entries(pawnsView).filter(([c])=>c!==myColor).map(([c,pos])=>({color:c,...pos}));
      const take=(fn)=>{let b=null,bs=-1/0;for(const o of others){if(o._u)continue;const s=fn(o);if(s>bs){bs=s;b=o;}}if(b)b._u=true;return b;};
      const put=(side,fn)=>{
        const o=take(fn);
        if(o)players[side]={r:o.r,c:o.c,walls:wallByColor[o.color]!==undefined?wallByColor[o.color]:Math.max(0,7-(placedByColor[o.color]||0)),active:true};
        else players[side]={r:0,c:0,walls:0,active:false};
      };
      put("top",(o)=>-o.r);put("left",(o)=>-o.c);put("right",(o)=>o.c);
      if(!players.left.active&&!players.top.active&&!players.right.active)return null;
    }else{
      let oppColor=getColorClass(chipOpp)||getColorClass(board.querySelector(".zone-band.top"));
      if(!oppColor)oppColor=Object.keys(pawnsView).find(c=>c!==myColor);
      if(!oppColor||!pawnsView[oppColor])return null;
      players.opp={r:pawnsView[oppColor].r,c:pawnsView[oppColor].c,walls:parseWallsNum(oppWallsEl,Math.max(0,initWalls-(placedByColor[oppColor]||0))),active:true};
    }

    const dragH=document.getElementById("drag-h"),dragV=document.getElementById("drag-v");
    const dockActive=(dragH&&!dragH.classList.contains("disabled"))||(dragV&&!dragV.classList.contains("disabled"));
    const chipMeActive=chipMe&&chipMe.classList.contains("turn-active");
    const chipOppActive=chipOpp&&chipOpp.classList.contains("turn-active");
    const hasLegal=!!board.querySelector(".cell.legal");
    const myPawn=board.querySelector(".pawn."+myColor);
    const myGlow=myPawn&&myPawn.classList.contains("glow");
    let myCardActive=false;
    if(mode==="quad"&&quadRow){
      for(const card of quadRow.children){
        const cc=getColorClass(card)||getColorClass(card.querySelector(".q-dot"));
        if(cc===myColor&&card.classList.contains("turn-active")){myCardActive=true;break;}
      }
    }

    let isMyTurn=false;
    if(chipOppActive&&!chipMeActive&&!dockActive&&!hasLegal)isMyTurn=false;
    else if(chipMeActive||dockActive||hasLegal||myGlow||myCardActive)isMyTurn=true;

    const sig=JSON.stringify({mode,rows,cols,players,wallList,viewTurns});
    return{board,geom,mode,rows,cols,players,wallList,isMyTurn,myColor,viewTurns,sig};
  }

  function clearHighlight(){lastMove=null;const o=document.getElementById("wh-hl-layer");if(o)o.remove();}

  function renderHighlight(board,geom,mode,move){
    if(!board||!geom||!move)return;
    let layer=document.getElementById("wh-hl-layer");
    if(!layer||layer.parentElement!==board){if(layer)layer.remove();layer=document.createElement("div");layer.id="wh-hl-layer";board.appendChild(layer);}
    layer.className=mode==="quad"?"wh-quad":"";layer.innerHTML="";
    const el=document.createElement("div");
    if(move.type==="step"){
      const cell=geom.cells.get(move.r+","+move.c);if(!cell)return;
      el.className="wh-hl-step";el.style.left=cell.left+"px";el.style.top=cell.top+"px";el.style.width=cell.w+"px";el.style.height=cell.h+"px";
    }else if(move.type==="wall"){
      const ax=geom.c00.cx+(move.c+0.5)*geom.stepX;
      const ay=geom.c00.cy+(move.r+0.5)*geom.stepY;
      const gap=Math.max(8,Math.min(geom.stepX-geom.cellW,geom.stepY-geom.cellH));
      const thick=Math.max(8,gap*0.82);
      el.className="wh-hl-wall";
      if(move.o==="h"){const w=geom.stepX*2;el.style.left=(ax-w/2)+"px";el.style.top=(ay-thick/2)+"px";el.style.width=w+"px";el.style.height=thick+"px";}
      else{const h=geom.stepY*2;el.style.left=(ax-thick/2)+"px";el.style.top=(ay-h/2)+"px";el.style.width=thick+"px";el.style.height=h+"px";}
    }else return;
    layer.appendChild(el);
  }

  function evaluateBoard(force){
    ensurePill();
    if(!enabled&&!force)return;
    if(!authToken){clearHighlight();hideThinking();setPillState("err","Нет ключа");return;}
    const state=readGameState();
    if(!state){clearHighlight();hideThinking();lastSolvedSig="";setPillState("idle","Ожидание партии");return;}
    lastGeom=state.geom;
    if(!state.isMyTurn&&!force){clearHighlight();hideThinking();setPillState("idle","Ход соперника");return;}
    if(state.sig===lastSolvedSig&&!force){
      if(lastMove&&!document.getElementById("wh-hl-layer"))renderHighlight(state.board,state.geom,state.mode,lastMove);
      return;
    }
    if(isFetching&&!force)return;
    isFetching=true;const mySeq=++reqSeq;const targetSig=state.sig;
    clearHighlight();showThinking(state.board,state.myColor);setPillState("busy","Считаю…");
    const payload={auth:authToken,mode:state.mode,rows:state.rows,cols:state.cols,players:state.players,wallList:state.wallList};
    const handleResp=function(resp){
      if(mySeq!==reqSeq)return;
      isFetching=false;hideThinking();
      if(!resp){setPillState("err","Нет связи");return;}
      if(!resp.ok||!resp.data||!resp.data.move){setPillState("err",(resp&&resp.error)||"Нет ответа");return;}
      const fresh=readGameState();
      if(!fresh||(!fresh.isMyTurn&&!force)){clearHighlight();return;}
      if(fresh.sig!==targetSig){lastSolvedSig="";scheduleEvaluate();return;}
      lastSolvedSig=targetSig;lastMove=resp.data.move;
      renderHighlight(fresh.board,fresh.geom,fresh.mode,lastMove);
      const sec=((resp.data.latencyMs||0)/1000).toFixed(2);
      const kind=lastMove.type==="wall"?(lastMove.o==="h"?"Стена —":"Стена |"):"Шаг";
      setPillState("ready",kind+" · "+sec+"s");
    };
    // Prefer native Android bridge (bypasses CSP), fallback to fetch
    if(window.WallHackAndroid&&WallHackAndroid.requestMove){
      try{
        WallHackAndroid.requestMove(JSON.stringify(payload));
        // Response comes via window.__WH_onMoveResult
        window.__WH_onMoveResult=function(jsonStr){
          try{handleResp(JSON.parse(jsonStr));}catch(e){handleResp({ok:false,error:"bad_json"});}
        };
      }catch(e){handleResp({ok:false,error:String(e)});}
    }else{
      fetch(DEFAULT_SERVER.replace(/\/+$/,"")+"/api/move",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify(payload)
      }).then(async function(r){
        const text=await r.text();
        let data={};try{data=JSON.parse(text);}catch(e){}
        if(r.status===401||r.status===403)return handleResp({ok:false,error:"Ключ недействителен"});
        if(!r.ok)return handleResp({ok:false,error:data.error||("HTTP "+r.status)});
        handleResp({ok:true,data:data});
      }).catch(function(){handleResp({ok:false,error:"Нет связи"});});
    }
  }

  function scheduleEvaluate(){if(debounceTimer)clearTimeout(debounceTimer);debounceTimer=setTimeout(()=>evaluateBoard(false),50);}

  function startObservers(){
    const mo=new MutationObserver((muts)=>{
      for(const m of muts){
        if(m.target&&(m.target.id==="wh-hl-layer"||m.target.id==="wh-think-ring"||m.target.id==="wh-pill"||(m.target.closest&&(m.target.closest("#wh-hl-layer")||m.target.closest("#wh-think-ring")||m.target.closest("#wh-pill")))))continue;
        scheduleEvaluate();return;
      }
    });
    mo.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class","style","hidden","data-w"]});
    window.addEventListener("resize",()=>{if(lastMove){const s=readGameState();if(s&&s.sig===lastSolvedSig)renderHighlight(s.board,s.geom,s.mode,lastMove);}});
    setInterval(()=>evaluateBoard(false),300);
  }

  // --- Android / WebView bootstrap ---
  function loadConfig(){
    try{
      if(window.WallHackAndroid&&WallHackAndroid.getToken){
        const t=WallHackAndroid.getToken();
        if(t)authToken=t;
      }
    }catch(e){}
    if(!authToken){
      try{authToken=localStorage.getItem("wh_token")||"";}catch(e){}
    }
    try{
      const en=localStorage.getItem("wh_enabled");
      enabled=en===null?true:en!=="false";
    }catch(e){}
  }

  function saveToken(t){
    authToken=t||"";
    try{localStorage.setItem("wh_token",authToken);}catch(e){}
    try{if(window.WallHackAndroid&&WallHackAndroid.saveToken)WallHackAndroid.saveToken(authToken);}catch(e){}
  }

  // Expose for Android settings UI
  window.__WH_setToken=function(t){saveToken(t);lastSolvedSig="";evaluateBoard(false);};
  window.__WH_setEnabled=function(v){enabled=!!v;try{localStorage.setItem("wh_enabled",enabled?"true":"false");}catch(e){}syncToggleBtn();if(!enabled){clearHighlight();hideThinking();setPillState("off","Пауза");}else{lastSolvedSig="";evaluateBoard(false);}};
  window.__WH_forceMove=function(){lastSolvedSig="";evaluateBoard(true);};

  loadConfig();
  injectStyles();ensurePill();startObservers();evaluateBoard(false);
})();
