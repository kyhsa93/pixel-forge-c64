(function(root){
  "use strict";
  const E=root.Frost,W=1000,H=650;
  const land=[
    [[80,383],[102,302],[142,284],[124,221],[166,157],[240,162],[279,105],[335,123],[390,72],[448,89],[478,46],[540,60],[570,87],[627,48],[683,75],[710,115],[770,130],[808,190],[824,233],[874,271],[907,331],[899,390],[850,417],[855,469],[808,532],[740,540],[685,581],[601,594],[537,562],[453,579],[418,546],[361,532],[320,557],[279,513],[233,534],[176,509],[136,499],[108,452]],
    [[53,512],[75,486],[97,514],[86,545],[59,542]],[[884,162],[906,140],[935,166],[926,190],[892,199]],
    [[318,46],[338,24],[373,35],[365,61],[343,70]],[[902,501],[932,487],[944,518],[921,535]]
  ];
  const peaks=[[215,212,114],[304,176,94],[353,151,86],[481,105,100],[560,121,96],[660,160,111],[765,204,100],[803,309,85],[713,379,72],[340,331,90],[292,373,70],[505,287,60]];
  const regionLabels=[
    ["철광 산맥",245,132],["백파해",80,411],["영구 동토",492,64],["빙하 해안",655,57],["적석 고원",836,231],["검은숲",485,398],["푸른 계곡",560,588],["바람 고원",786,517],["서리변경 해협",372,617]
  ];
  const hash=(x,y)=>{let h=Math.imul(x+257,374761393)+Math.imul(y+911,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295};
  const lerp=(a,b,t)=>a+(b-a)*t;
  function noise(x,y,scale){x/=scale;y/=scale;const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy,s=u*u*(3-2*u),t=v*v*(3-2*v);return lerp(lerp(hash(ix,iy),hash(ix+1,iy),s),lerp(hash(ix,iy+1),hash(ix+1,iy+1),s),t)}
  function inside(x,y,poly){let v=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])v=!v}return v}
  function distSeg(x,y,a,b){let dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(x-(a[0]+dx*t),y-(a[1]+dy*t))}
  const coast=(x,y)=>{let d=Infinity,is=false;for(const p of land){if(inside(x,y,p))is=true;for(let i=0;i<p.length;i++)d=Math.min(d,distSeg(x,y,p[i],p[(i+1)%p.length]))}return is?d:-d}
  function terrain(){
    const c=document.createElement("canvas");c.width=W/2;c.height=H/2;const g=c.getContext("2d"),im=g.createImageData(c.width,c.height);
    const ownerMask=new Int8Array(c.width*c.height).fill(-1);
    for(let yy=0;yy<c.height;yy++)for(let xx=0;xx<c.width;xx++){
      const x=xx*2,y=yy*2,i=yy*c.width+xx,j=i*4,d=coast(x,y)+(noise(x,y,26)-.5)*20+(noise(x,y,7)-.5)*7;
      const tex=(noise(x,y,10)-.5)*9+(hash(xx,yy)-.5)*4,large=noise(x,y,68);let col;
      if(d<0){const depth=Math.min(1,-d/62);const rings=Math.max(0,1-Math.abs(((-d)%13)-3)/1.2)*(1-depth);col=[lerp(48,20,depth)+rings*7,lerp(78,42,depth)+rings*9,lerp(90,56,depth)+rings*12]}
      else{
        let m=0;for(const [px,py,h] of peaks){const dist=Math.hypot(x-px,y-py);m=Math.max(m,Math.exp(-dist*dist/(h*h*.42)));}
        const ridge=m*(.63+.67*noise(x,y,35))+.14*large,ice=Math.max(0,Math.min(1,(300-y)/275+ridge*.57));
        const green=[73+large*28,102+large*26,85+large*20],snow=[147+large*45,170+large*40,181+large*34];
        col=green.map((v,k)=>lerp(v,snow[k],ice));
        const shade=(noise(x-4,y-4,19)-noise(x+4,y+4,19))*25+(noise(x-7,y-4,48)-noise(x+7,y+4,48))*52;
        if(ridge>.78)col=col.map((v,k)=>lerp(v,[175,193,201][k],Math.min(.75,(ridge-.78)*1.75)));
        col=col.map(v=>v+shade+tex);
        if(d<4)col=col.map((v,k)=>lerp([111,151,161][k],v,d/4));
        let best=Infinity,idx=0;E.CITIES.forEach((p,k)=>{const dx=(p.x-x),dy=(p.y-y),w=(dx*dx+dy*dy)*(1+(noise(x+p.x,y+p.y,48)-.5)*.22);if(w<best){best=w;idx=k}});ownerMask[i]=idx;
      }
      for(let k=0;k<3;k++)im.data[j+k]=Math.max(0,Math.min(255,col[k]+(d<0?tex*.45:0)));
      im.data[j+3]=255
    }
    g.putImageData(im,0,0);const base=document.createElement("canvas");base.width=W;base.height=H;const b=base.getContext("2d");b.imageSmoothingEnabled=true;b.drawImage(c,0,0,W,H);
    // Tiny ridge and pine glyphs form a legible atlas rather than a game asset.
    b.save();b.lineWidth=1.15;
    for(let k=0;k<235;k++){
      let x=25+hash(k,721)*950,y=25+hash(k,275)*600;if(coast(x,y)<13||E.CITIES.some(p=>Math.hypot(p.x-x,p.y-y)<25))continue;
      let m=Math.max(...peaks.map(([px,py,h])=>Math.exp(-((x-px)**2+(y-py)**2)/(h*h*.37))));
      if(m>.57){let size=5+hash(k,19)*9; b.beginPath();b.moveTo(x-size,y+size*.6);b.lineTo(x,y-size);b.lineTo(x+size,y+size*.6);b.strokeStyle="rgba(35,60,72,.45)";b.stroke();b.beginPath();b.moveTo(x-3,y-size+4);b.lineTo(x,y-size);b.lineTo(x+4,y-size+6);b.strokeStyle="rgba(239,248,251,.58)";b.stroke()}
      else if(y>280&&hash(k,111)>.31){let s=3+hash(k,99)*4;b.fillStyle="rgba(26,63,49,.48)";b.beginPath();b.moveTo(x,y-s);b.lineTo(x-s*.65,y+s*.55);b.lineTo(x+s*.65,y+s*.55);b.closePath();b.fill();b.fillRect(x-.7,y+s*.55,1.4,2);}
    }
    b.restore();
    return {base,ownerMask,width:c.width,height:c.height};
  }
  function hexRGB(v){return [parseInt(v.slice(1,3),16),parseInt(v.slice(3,5),16),parseInt(v.slice(5,7),16)]}
  function colorFor(w,i,layer){
    const c=w.cities[E.CITIES[i].id];
    if(layer==="economy"){let s=E.cityStats(w,c.id).foodDays;return s<1.5?[216,104,83]:s<4?[222,172,91]:[110,194,145]}
    return hexRGB(E.F[c.owner].color);
  }
  class Atlas{
    constructor(canvas){this.c=canvas;canvas.width=W;canvas.height=H;this.g=canvas.getContext("2d");this.t=terrain();this.overlay=document.createElement("canvas");this.overlay.width=this.t.width;this.overlay.height=this.t.height;this.cacheKey=""}
    tint(w,layer){
      if(layer==="terrain")return;
      const key=layer+E.CITIES.map(p=>layer==="economy"?w.cities[p.id].shortage:w.cities[p.id].owner).join("|");
      if(key!==this.cacheKey){
        this.cacheKey=key;const g=this.overlay.getContext("2d"),im=g.createImageData(this.t.width,this.t.height),mask=this.t.ownerMask,colors=E.CITIES.map((p,i)=>colorFor(w,i,layer));
        const edges=E.CITIES.map(p=>layer==="economy"?w.cities[p.id].shortage:w.cities[p.id].owner);
        for(let i=0;i<mask.length;i++){
          const id=mask[i];if(id<0)continue;
          im.data.set(colors[id],i*4);let j=mask[i+1],k=mask[i+this.t.width],boundary=(j>=0&&edges[id]!==edges[j])||(k>=0&&edges[id]!==edges[k]);im.data[i*4+3]=boundary?145:layer==="economy"?62:47
        }g.putImageData(im,0,0)
      }
      this.g.drawImage(this.overlay,0,0,W,H)
    }
    draw(w,layer,sel,showTravel=true,showPlayers=true){
      const g=this.g;g.clearRect(0,0,W,H);g.drawImage(this.t.base,0,0);this.tint(w,layer);
      // Coast and region names intentionally fade behind the live network.
      g.save();g.font='600 12px Georgia, "Noto Serif KR", serif';g.textAlign="center";g.textBaseline="middle";
      for(const [label,x,y] of regionLabels){g.fillStyle="rgba(29,49,57,.8)";g.strokeStyle="rgba(166,192,195,.48)";g.lineWidth=3;if(coast(x,y)<0){g.fillStyle="#7997a5";g.strokeStyle="rgba(20,42,56,.6)"}g.strokeText(label,x,y);g.fillText(label,x,y)}
      g.restore();
      for(const r of Object.values(w.routes)){
        const a=E.P[r.a],b=E.P[r.b],ca=w.cities[r.a],cb=w.cities[r.b],war=E.relation(w,ca.owner,cb.owner)<=-45;
        g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineWidth=3.6;g.strokeStyle="rgba(22,35,41,.45)";g.setLineDash([]);g.stroke();
        g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineWidth=war?2.3:1.45;g.strokeStyle=war?"#e68c75":"rgba(237,232,207,.68)";g.setLineDash(war?[6,6]:[3,4]);g.stroke();g.setLineDash([]);
      }
      if(showTravel)for(const n of w.npcs){
        if(!n.alive||!n.travel)continue;
        const t=n.travel,a=E.P[t.from],b=E.P[t.to],f=Math.max(.06,Math.min(.94,1-t.remaining/t.total)),lane=(Number(n.id.slice(1))%5-2)*3,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,x=lerp(a.x,b.x,f)-dy/len*lane,y=lerp(a.y,b.y,f)+dx/len*lane;
        g.beginPath();g.arc(x,y,t.kind==="trade"?3.8:2.3,0,Math.PI*2);g.fillStyle=t.kind==="trade"?"#ffdb8b":"#f1f5f4";g.shadowBlur=t.kind==="trade"?7:2;g.shadowColor=g.fillStyle;g.fill();g.shadowBlur=0;g.strokeStyle="#233643";g.lineWidth=.7;g.stroke()
      }
      if(showPlayers&&w.social)for(const p of w.social.players){
        if(!p.online)continue;
        const t=p.travel,id=p.id==="self"?99:Number(p.id.slice(2)),a=E.P[t?.from??p.city],b=E.P[t?.to??p.city];
        if(!a||!b)continue;
        let x,y;
        if(t){const f=Math.max(.06,Math.min(.94,1-t.remaining/t.total)),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,side=(id%5-2)*4+8;x=lerp(a.x,b.x,f)-dy/len*side;y=lerp(a.y,b.y,f)+dx/len*side}
        else {const angle=id*2.3999632,r=23+(id%4)*6;x=a.x+Math.cos(angle)*r;y=a.y+Math.sin(angle)*r}
        const size=p.id==="self"?6:3.8;
        g.beginPath();g.moveTo(x,y-size);g.lineTo(x+size,y);g.lineTo(x,y+size);g.lineTo(x-size,y);g.closePath();g.fillStyle=p.id==="self"?"#b2f6bf":"#cabbfa";g.shadowBlur=4;g.shadowColor=g.fillStyle;g.fill();g.shadowBlur=0;g.strokeStyle="#1b2c36";g.lineWidth=.9;g.stroke();
      }
      // A north arrow and scale bar are useful navigational annotations.
      g.save();g.translate(944,67);g.strokeStyle="#a7c4cd";g.fillStyle="#c7d6d7";g.lineWidth=1;g.beginPath();g.moveTo(0,-13);g.lineTo(8,11);g.lineTo(0,6);g.lineTo(-8,11);g.closePath();g.stroke();g.beginPath();g.moveTo(0,-13);g.lineTo(0,6);g.lineTo(-8,11);g.closePath();g.fill();g.font="11px Georgia";g.textAlign="center";g.fillText("N",0,-20);g.restore();
      g.fillStyle="#a5bec6";g.strokeStyle="#a5bec6";g.lineWidth=1;g.beginPath();g.moveTo(40,606);g.lineTo(110,606);g.moveTo(40,601);g.lineTo(40,611);g.moveTo(110,601);g.lineTo(110,611);g.stroke();g.font="10px sans-serif";g.textAlign="left";g.fillText("100 지도 단위",40,622);
    }
  }
  root.Atlas=Atlas;
})(window);
