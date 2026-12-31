/* Bebo Cut render core - the single compositor used by the preview AND the export worker.
   Generated from the app bundle; do not edit by hand, edit the app and re-extract. */
function W(e){return e.type==="image"||e.type==="text"||e.type==="sticker"?Math.max(.05,e.dur):Math.max(.05,(e.out-e.in)/(e.speed||1))}function R(e){return e.start+W(e)}
var Zt={none:{labelAr:"\u0628\u062F\u0648\u0646",labelEn:"None",css:""},cinematic:{labelAr:"\u0633\u064A\u0646\u0645\u0627\u0626\u064A",labelEn:"Cinematic",css:"contrast(1.12) saturate(.92) brightness(.98) sepia(.08)"},warm:{labelAr:"\u062F\u0627\u0641\u0626",labelEn:"Warm",css:"sepia(.18) saturate(1.15) contrast(1.04)"},cool:{labelAr:"\u0628\u0627\u0631\u062F",labelEn:"Cool",css:"hue-rotate(-8deg) saturate(1.05) contrast(1.06) brightness(1.02)"},mono:{labelAr:"\u0623\u0628\u064A\u0636 \u0648\u0623\u0633\u0648\u062F",labelEn:"Mono",css:"grayscale(1) contrast(1.12)"},vivid:{labelAr:"\u062D\u064A\u0648\u064A",labelEn:"Vivid",css:"saturate(1.5) contrast(1.12)"},fade:{labelAr:"\u0628\u0627\u0647\u062A",labelEn:"Faded",css:"contrast(.88) brightness(1.06) saturate(.82)"}},Qt={none:{labelAr:"\u0628\u062F\u0648\u0646",labelEn:"None"},fade:{labelAr:"\u062A\u0644\u0627\u0634\u064A",labelEn:"Fade"},slideUp:{labelAr:"\u0645\u0646 \u0627\u0644\u0623\u0633\u0641\u0644",labelEn:"Slide up"},slideRight:{labelAr:"\u0645\u0646 \u0627\u0644\u064A\u0645\u064A\u0646",labelEn:"Slide from right"},pop:{labelAr:"\u0646\u0628\u0636",labelEn:"Pop"}},Hn={none:{labelAr:"\u0628\u062F\u0648\u0646",labelEn:"None"},dissolve:{labelAr:"\u062A\u0644\u0627\u0634\u064A \u0645\u062A\u0642\u0627\u0637\u0639",labelEn:"Cross dissolve"},slide:{labelAr:"\u0627\u0646\u0632\u0644\u0627\u0642",labelEn:"Slide"},zoom:{labelAr:"\u062A\u0643\u0628\u064A\u0631",labelEn:"Zoom"}},Ye=[{id:"circle",kind:"shape",label:"\u062F\u0627\u0626\u0631\u0629"},{id:"rect",kind:"shape",label:"\u0645\u0631\u0628\u0639"},{id:"triangle",kind:"shape",label:"\u0645\u062B\u0644\u062B"},{id:"star",kind:"shape",label:"\u0646\u062C\u0645\u0629"},{id:"arrow",kind:"shape",label:"\u0633\u0647\u0645"},{id:"heart",kind:"shape",label:"\u0642\u0644\u0628"},{id:"\u{1F525}",kind:"emoji",label:"\u{1F525}"},{id:"\u2B50",kind:"emoji",label:"\u2B50"},{id:"\u2764\uFE0F",kind:"emoji",label:"\u2764\uFE0F"},{id:"\u{1F602}",kind:"emoji",label:"\u{1F602}"},{id:"\u{1F44D}",kind:"emoji",label:"\u{1F44D}"},{id:"\u{1F3AC}",kind:"emoji",label:"\u{1F3AC}"},{id:"\u{1F3A7}",kind:"emoji",label:"\u{1F3A7}"},{id:"\u{1F680}",kind:"emoji",label:"\u{1F680}"},{id:"\u2728",kind:"emoji",label:"\u2728"},{id:"\u{1F4A1}",kind:"emoji",label:"\u{1F4A1}"}],ce=(e,t,n)=>Math.min(n,Math.max(t,e)),Ke=e=>1-Math.pow(1-e,3),Ci=e=>e<.5?2*e*e:1-Math.pow(-2*e+2,2)/2,qn=e=>1+2.2*Math.pow(e-1,3)+1.2*Math.pow(e-1,2);function ie(e,t,n,i){let r=e.kf&&e.kf[t];if(!r||!r.length)return i;if(r.length===1)return r[0].v;let s=r;if(n<=s[0].t)return s[0].v;if(n>=s[s.length-1].t)return s[s.length-1].v;for(let a=0;a<s.length-1;a+=1){let o=s[a],l=s[a+1];if(n>=o.t&&n<=l.t){let d=(n-o.t)/Math.max(1e-4,l.t-o.t);return o.v+(l.v-o.v)*Ci(d)}}return i}function Ti(e){let t=e.adjust||{},n=[],i=Zt[e.filter||"none"];return i&&i.css&&n.push(i.css),t.brightness&&n.push(`brightness(${1+t.brightness/100})`),t.contrast&&n.push(`contrast(${1+t.contrast/100})`),t.saturation&&n.push(`saturate(${1+t.saturation/100})`),n.join(" ")||"none"}function Ei(e){return/[\u0600-\u06FF\u0750-\u077F]/.test(e||"")}function Mi(e,t,n,i,r,s,a,o,l){let d=t.videoWidth||t.naturalWidth||t.displayWidth||t.width||16,c=t.videoHeight||t.naturalHeight||t.displayHeight||t.height||9;if(!d||!c)return;let g=(r.fit||"contain")==="cover"?Math.max(n/d,i/c):Math.min(n/d,i/c);g*=(r.scale||1)*s;let p=d*g,m=c*g;e.globalAlpha=l,e.save(),r.rotation&&(e.translate(a,o),e.rotate(r.rotation*Math.PI/180),e.translate(-a,-o)),e.drawImage(t,a-p/2,o-m/2,p,m),e.restore(),e.globalAlpha=1}function Ai(e,t,n,i){if(e.beginPath(),t==="circle")e.ellipse(0,0,n/2,i/2,0,0,Math.PI*2);else if(t==="rect")e.roundRect(-n/2,-i/2,n,i,Math.min(n,i)*.12);else if(t==="triangle")e.moveTo(0,-i/2),e.lineTo(n/2,i/2),e.lineTo(-n/2,i/2),e.closePath();else if(t==="star"){let s=Math.min(n,i)/2,a=s*.45;for(let o=0;o<10;o+=1){let l=o%2===0?s:a,d=o*Math.PI/5-Math.PI/2,c=Math.cos(d)*l,y=Math.sin(d)*l;o===0?e.moveTo(c,y):e.lineTo(c,y)}e.closePath()}else if(t==="arrow")e.moveTo(-n/2,-i*.12),e.lineTo(n*.12,-i*.12),e.lineTo(n*.12,-i/2),e.lineTo(n/2,0),e.lineTo(n*.12,i/2),e.lineTo(n*.12,i*.12),e.lineTo(-n/2,i*.12),e.closePath();else if(t==="heart"){let r=Math.min(n,i)/2;e.moveTo(0,r*.75),e.bezierCurveTo(-r*1.4,-r*.2,-r*.6,-r*1.1,0,-r*.45),e.bezierCurveTo(r*.6,-r*1.1,r*1.4,-r*.2,0,r*.75),e.closePath()}e.closePath()}function Ii(e,t,n,i,r,s,a){let o=(t.text||"").trim();if(!o)return;let l=Math.max(8,(t.fontSize||64)*(i/720)),c=`${t.bold===!1?"400":"700"} ${l}px ${t.fontFamily||"Cairo"}, system-ui, sans-serif`;e.save(),e.font=c,e.textBaseline="middle";let y=Ei(o);e.direction=y?"rtl":"ltr";let g=n*.86,p=o.split(/\s+/),m=[],v="";for(let fe of p){let Fe=v?`${v} ${fe}`:fe;e.measureText(Fe).width>g&&v?(m.push(v),v=fe):v=Fe}v&&m.push(v);let T=l*(t.lineHeight||1.28),j=m.length*T,C=Math.max(...m.map(fe=>e.measureText(fe).width)),A=1,P=0,H=0,Y=1,Z=t.anim||"none",we=ce(r/.55,0,1),lt=ce((s-r)/.35,0,1);Z==="fade"?A=we:Z==="slideUp"?(A=we,H=(1-Ke(we))*i*.1):Z==="slideRight"?(A=we,P=(1-Ke(we))*n*.16):Z==="pop"&&(A=ce(we*1.6,0,1),Y=.8+.2*qn(we)),A=Math.min(A,lt)*a;let L=ie(t,"x",r,t.x??.5)*n,se=ie(t,"y",r,t.y??.5)*i;Y*=ie(t,"scale",r,1),e.translate(L+P,se+H),t.rotation&&e.rotate(t.rotation*Math.PI/180),e.scale(Y,Y),e.globalAlpha=ce(A,0,1);let Q=t.align||"center",dt=Q==="right"?C/2:Q==="left"?-C/2:0,ct=Q==="right"?"right":Q==="left"?"left":"center";if(t.bg){let fe=l*.42,Fe=l*.3;e.fillStyle=Gt(t.bgColor||"#000000",.62);let ut=Q==="right"?C/2:Q==="left"?-C/2:0;e.beginPath();let qt=C+fe*2,Bn=j+Fe*2;e.roundRect(ut-(Q==="right"?qt:Q==="left"?0:qt/2),-Bn/2,qt,Bn,l*.22),e.fill()}("letterSpacing" in e)&&(e.letterSpacing=(t.letterSpacing||0)+"px"),m.forEach((fe,Fe)=>{let ut=-j/2+T/2+Fe*T;t.stroke&&(e.lineWidth=Math.max(2,l*.08),e.strokeStyle=t.strokeColor||"rgba(0,0,0,.72)",e.lineJoin="round",e.textAlign=ct,e.strokeText(fe,dt,ut)),e.shadowColor=t.shadowColor||"rgba(0,0,0,.45)",e.shadowBlur=l*(t.shadowSize==null?.18:t.shadowSize),e.shadowOffsetY=l*(t.shadowSize==null?.04:t.shadowSize*.22),e.fillStyle=t.color||"#FFFFFF",e.textAlign=ct,e.fillText(fe,dt,ut),e.shadowBlur=0,e.shadowOffsetY=0}),e.restore()}function Pi(e,t,n,i,r,s,a){let o=t.words;if(!o||!o.length)return;let l=t.start+r,d=Math.max(8,(t.fontSize||58)*(i/720)),c=t.captionStyle||"karaoke";e.save(),e.font=`700 ${d}px Cairo, system-ui, sans-serif`,e.textBaseline="middle",e.textAlign="left",e.direction="rtl";let y=e.measureText(" ").width,g=o.map(C=>e.measureText(C.w).width),T=ie(t,"scale",r,1);let safe=Math.max(d*1.6,n*.86),mw=Math.max(d*1.2,safe/Math.max(.2,T)),lines=[],cur=[],cw=0;for(let k=0;k<o.length;k+=1){let w=g[k]+(cur.length?y:0);if(cur.length&&cw+w>mw){lines.push({idx:cur,w:cw});cur=[k];cw=g[k]}else{cur.push(k);cw+=w}}if(cur.length)lines.push({idx:cur,w:cw});let lineH=d*1.3,totalH=(lines.length-1)*lineH,m=ie(t,"x",r,t.x??.5)*n,v=ie(t,"y",r,t.y??.5)*i;let vy=i*.06,vt=totalH/2;if(v<vy+vt)v=vy+vt;if(v>i-vy-vt)v=i-vy-vt;e.globalAlpha=ce(a*(t.opacity??1),0,1);lines.forEach((line,li)=>{let ly=v-totalH/2+li*lineH,j=m+Math.min(line.w*T,safe)/2;line.idx.forEach(k=>{let C=o[k],P=l>=C.start-.01&&l<=C.end+.06,H=g[k]*T;if(j-=H,c==="boxed"){let Y=d*.22,Z=d*.2;e.fillStyle=P?Gt(t.highlight||"#3ECF8E",.92):Gt(t.bgColor||"#000000",.62),e.beginPath(),e.roundRect(j-Y,ly-d*.62-Z,H+Y*2,d*1.24+Z*2,d*.18),e.fill(),e.fillStyle=P?"#08110C":t.color||"#FFFFFF",e.fillText(C.w,j,ly)}else c==="pop"&&P?(e.save(),e.translate(j+H/2,ly),e.scale(1.12,1.12),e.fillStyle=t.highlight||"#3ECF8E",e.textAlign="center",e.shadowColor="rgba(0,0,0,.5)",e.shadowBlur=d*.25,e.fillText(C.w,0,0),e.restore(),e.textAlign="left"):(t.stroke&&(e.lineWidth=Math.max(2,d*.1),e.strokeStyle="rgba(0,0,0,.8)",e.lineJoin="round",e.strokeText(C.w,j,ly)),e.shadowColor="rgba(0,0,0,.45)",e.shadowBlur=d*.16,e.fillStyle=P&&c==="karaoke"?t.highlight||"#3ECF8E":t.color||"#FFFFFF",e.fillText(C.w,j,ly),e.shadowBlur=0);j-=y*T})});e.restore()}function ji(e,t,n,i,r,s,a){let o=(t.stickerSize||.22)*Math.min(n,i)*(t.scale||1),l=ie(t,"x",r,t.x??.5)*n,d=ie(t,"y",r,t.y??.5)*i,c=t.anim||"none",y=ce(r/.45,0,1),g=a,p=1;c==="fade"?g*=y:c==="pop"?(g*=ce(y*1.6,0,1),p=.6+.4*qn(y)):c==="slideUp"&&(g*=y),e.save(),e.globalAlpha=ce(g*(t.opacity??1),0,1);let m=c==="slideUp"?(1-Ke(y))*i*.08:0;e.translate(l,d+m),e.rotate((t.rotation||0)*Math.PI/180),e.scale(p,p);let v=Ye.find(T=>T.id===t.sticker);v&&v.kind==="emoji"?(e.font=`${o}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`,e.textAlign="center",e.textBaseline="middle",e.fillText(v.id,0,0)):(e.fillStyle=t.color||"#3ECF8E",Ai(e,t.sticker||"circle",o,o),e.fill()),e.restore()}function Le(e,t,n={}){let{width:i,height:r}=e.settings,s=[],a={video:0,overlay:1,sticker:2,text:3,audio:9};for(let o of e.tracks){if(o.hidden||o.kind==="audio")continue;let l=e.clips.filter(d=>d.trackId===o.id).sort((d,c)=>d.start-c.start);for(let d=0;d<l.length;d+=1){let c=l[d],y=R(c),g=l[d+1],p=g&&g.transition&&g.transition.type&&g.transition.type!=="none"?g.transition:null,m=p?Math.max(y,g.start+p.dur):y;if(t<c.start-1e-4||t>=m)continue;let v=1,T=0,j=0,C=1,A=c.transition&&c.transition.type&&c.transition.type!=="none"?c.transition:null;if(A&&t<c.start+A.dur){let P=ce((t-c.start)/A.dur,0,1);A.type==="dissolve"?v*=P:A.type==="slide"?T+=(1-Ke(P))*i:A.type==="zoom"&&(C*=.84+.16*Ke(P),v*=ce(P*1.6,0,1))}if(p&&t>=g.start){let P=ce((t-g.start)/p.dur,0,1);p.type==="dissolve"?v*=1-P:p.type==="slide"?T+=-P*i:p.type==="zoom"&&(C*=1+P*.22,v*=1-P)}v<=.001||s.push({clip:c,track:o,alphaMul:v,dx:T,dy:j,scaleMul:C,frozen:t>y,order:(a[o.kind]??5)*1e3+d})}}return s.sort((o,l)=>o.order-l.order),s}function kt(e,t,n){let i=Math.max(0,t-e.start),r=e.speed||1;return e.type==="image"||e.type==="text"||e.type==="sticker"?i:n?e.reverse?e.in:e.out-.001:e.reverse?Math.max(e.in,e.out-i*r):e.in+i*r}function Ge(e,t,n,i,r={}){let{width:s,height:a,bg:o}=t.settings;e.save(),e.clearRect(0,0,s,a),e.fillStyle=o||"#000000",e.fillRect(0,0,s,a);let l=Le(t,n,r);for(let d of l){let{clip:c}=d,y=W(c),g=Math.max(0,n-c.start);if(e.save(),(d.dx||d.dy)&&e.translate(d.dx,d.dy),c.type==="text"&&c.words&&c.words.length)Pi(e,c,s,a,g,y,d.alphaMul);else if(c.type==="text")Ii(e,c,s,a,g,y,d.alphaMul);else if(c.type==="sticker")ji(e,c,s,a,g,y,d.alphaMul);else{let p=c.type==="video"?i.videos.get(c.assetId):i.images.get(c.assetId);if(p&&(p.readyState===void 0||p.readyState>=2||p.complete)){e.filter=Ti(c);let m=c.fadeIn||0,v=c.fadeOut||0,T=1;m>0&&g<m&&(T=Math.min(T,g/m)),v>0&&g>y-v&&(T=Math.min(T,Math.max(0,(y-g)/v)));let j=ce(d.alphaMul*(c.opacity??1)*T,0,1),C=ie(c,"x",g,c.x??.5)*s,A=ie(c,"y",g,c.y??.5)*a,P=ie(c,"scale",g,1);if(c.type==="video"&&globalThis.BeboChroma&&BeboChroma.enabled(c)){let kc=BeboChroma.key(p,c.chroma);if(kc)p=kc;}Mi(e,p,s,a,c,d.scaleMul*P,C,A,j),e.filter="none"}}e.restore()}e.restore()}
function Jt(e,t,n){let{width:i,height:r}=t.settings,s=Math.max(0,n-e.start),a=ie(e,"x",s,e.x??.5)*i,o=ie(e,"y",s,e.y??.5)*r,l=ie(e,"scale",s,e.scale??1),d=(e.rotation||0)*Math.PI/180;if(e.type==="text"){let c=(e.fontSize||64)*(r/720)*l,y=e.words?e.words.map(v=>v.w).join(" "):e.text||"",g=Math.max(1,Math.ceil(y.length/Math.max(8,Math.floor(i*.86/(c*.52))))),p=Math.min(i*.9,Math.max(c*2,y.length*c*.52)),m=c*1.32*g;return{x:a-p/2,y:o-m/2,w:p,h:m,cx:a,cy:o,rot:d}}if(e.type==="sticker"){let c=(e.stickerSize||.22)*Math.min(i,r)*l;return{x:a-c/2,y:o-c/2,w:c,h:c,cx:a,cy:o,rot:d}}if(e.type==="video"||e.type==="image"){let y=e.fit||"contain",g=i,p=r,m=e.aw||16,v=e.ah||9,T=y==="cover"?Math.max(i/m,r/v):Math.min(i/m,r/v);return g=m*T*l,p=v*T*l,{x:a-g/2,y:o-p/2,w:g,h:p,cx:a,cy:o,rot:d}}return null}
function Gt(e,t){let n=e.replace("#",""),i=n.length===3?n.split("").map(o=>o+o).join(""):n,r=parseInt(i.slice(0,2),16)||0,s=parseInt(i.slice(2,4),16)||0,a=parseInt(i.slice(4,6),16)||0;return`rgba(${r},${s},${a},${t})`}
globalThis.BeboRender={Ge:Ge,Le:Le,Jt:Jt,Mi:Mi,Ti:Ti,ie:ie,Pi:Pi,Ii:Ii,ji:ji,Ai:Ai,Gt:Gt,kt:kt,W:W,R:R,Zt:Zt,Ye:Ye,Ei:Ei};

/* ---- clip transitions (dissolve / slide / zoom) ----
   The inspector and the assistant have always stored clip.transition, but nothing drew it.
   This wraps the compositor so the preview and the export worker both blend the frame
   before the cut with the frame after it, over the transition window at the clip's start. */
(function () {
  var base = Ge;
  var pair = null;

  function makeCanvas(w, h) {
    var c;
    if (typeof OffscreenCanvas !== 'undefined') c = new OffscreenCanvas(w, h);
    else { c = document.createElement('canvas'); c.width = w; c.height = h; }
    return c;
  }

  function surfaces(w, h) {
    if (!pair || pair.w !== w || pair.h !== h) pair = { w: w, h: h, a: makeCanvas(w, h), b: makeCanvas(w, h) };
    return pair;
  }

  function activeTransition(project, t) {
    if (!project || !project.clips) return null;
    var clips = project.clips;
    var best = null;
    for (var i = 0; i < clips.length; i += 1) {
      var c = clips[i];
      var tr = c.transition;
      if (!tr || !tr.type || tr.type === 'none') continue;
      var prev = null;
      for (var j = 0; j < clips.length; j += 1) {
        var o = clips[j];
        if (o.id === c.id || o.trackId !== c.trackId || o.type === 'audio') continue;
        var end = o.start + W(o);
        if (end <= c.start + 0.02 && (!prev || end > prev.start + W(prev))) prev = o;
      }
      if (!prev) continue;
      var d = Math.min(tr.dur || 0.6, W(c), W(prev));
      if (!(d > 0.05)) continue;
      if (t >= c.start && t < c.start + d) {
        best = { clip: c, prev: prev, p: (t - c.start) / d, dur: d, type: tr.type };
      }
    }
    return best;
  }

  function drawTransition(ctx, project, t, pool, opts, tx) {
    var w = project.settings.width;
    var h = project.settings.height;
    var s = surfaces(w, h);
    var ca = s.a.getContext('2d');
    var cb = s.b.getContext('2d');
    var tPrev = Math.max(tx.prev.start, tx.clip.start - 1 / 60);
    base(ca, project, tPrev, pool, opts || {});
    base(cb, project, t, pool, opts || {});
    var p = Math.max(0, Math.min(1, tx.p));
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.drawImage(s.a, 0, 0, w, h);
    if (tx.type === 'slide') {
      ctx.drawImage(s.b, (1 - p) * w, 0, w, h);
    } else if (tx.type === 'zoom') {
      var z = 1.15 - 0.15 * p;
      ctx.globalAlpha = Math.min(1, p * 1.4);
      ctx.drawImage(s.b, (w - w * z) / 2, (h - h * z) / 2, w * z, h * z);
    } else {
      ctx.globalAlpha = p;
      ctx.drawImage(s.b, 0, 0, w, h);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  Ge = function (ctx, project, t, pool, opts) {
    var tx = (opts && opts.noTransition) ? null : activeTransition(project, t);
    if (!tx) return base.apply(this, arguments);
    return drawTransition(ctx, project, t, pool, opts, tx);
  };

  globalThis.BeboRender.Ge = Ge;
  globalThis.BeboRender.transitionAt = activeTransition;
})();
