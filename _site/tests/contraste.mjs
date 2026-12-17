// Mesure du contraste RÉEL dans le DOM (luminance WCAG), partagée par banc.mjs et comparer_fr.mjs.
// racine=true : les dégradés de <html>/<body> comptent aussi (démos) ; sur le portail ils sont décoratifs (grain).
// Contraste RÉEL : chaque élément qui porte du texte visible (nœuds texte et content:"…" des ::before/::after), couleur calculée vs fond effectif (fonds semi-opaques composés),
// pour les 23 thèmes. Texte sur image/dégradé : accepté seulement avec text-shadow ou voile (signalé à part).
export const contraste = (racine = false) => `
  const lum=(c)=>{const v=c.map(x=>{x/=255;return x<=0.03928?x/12.92:((x+0.055)/1.055)**2.4});return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2]};
  // rgb()/rgba() en 0–255 ; color(srgb …) (résultat de color-mix) en 0–1
  const rgba=(s)=>{const m=s.match(/[\\d.]+/g);if(!m)return [0,0,0,0];const k=/^color\\(srgb/.test(s)?255:1;return [m[0]*k,m[1]*k,m[2]*k,m[3]===undefined?1:+m[3]]};
  console.assert(rgba('color(srgb 1 0.5 0 / 0.7)').join()==='255,127.5,0,0.7'&&rgba('rgb(1, 2, 3)').join()==='1,2,3,1','contraste : couleurs');
  const melange=(h,b)=>[0,1,2].map(i=>h[i]*h[3]+b[i]*(1-h[3]));
  // Dégradé : chaque couleur d'arrêt (non transparente) est un fond possible → on garde le pire cas. Image (url) : il faut un text-shadow.
  // Couches de l'élément vers le haut jusqu'à un fond opaque ; puis on compose de bas en haut toutes les couleurs possibles
  // (chaque arrêt de dégradé, sous les voiles semi-opaques qui le recouvrent). Arrêts de 1–2 px (étoiles) : négligés.
  function fond(el){const couches=[];let surImage=false,iImage=-1,opaque=false;
    for(let e=el;e;e=e.parentElement){const cs=getComputedStyle(e);const c=rgba(cs.backgroundColor);const bi=cs.backgroundImage;let stops=null,couvrant=false;
      if(bi!=='none'&&${racine ? "" : "e!==document.body&&e!==document.documentElement&&"}c[3]<0.99){
        if(/url\\(/.test(bi)&&!/^url\\("data:image\\/svg/.test(bi)){if(!surImage){surImage=true;iImage=couches.length}}
        else {const parts=bi.split(/,(?![^(]*\\))(?=\\s*(?:radial|linear|repeating|conic))/).filter(g=>!/transparent \\d(\\.\\d+)?px/.test(g));
          const tous=parts.flatMap(g=>(g.match(/rgba?\\([^)]*\\)/g)||[]).map(rgba));stops=tous.filter(s=>s[3]>0.3);
          couvrant=stops.length>0&&stops.length===tous.length&&!parts.some(g=>/transparent/.test(g));}}
      couches.push({c,stops,couvrant});if(c[3]>=0.99||(couvrant&&stops.every(x=>x[3]>=0.99))){opaque=true;break}} // dégradé tout opaque = fond plein
    const composer=(base,n)=>{let cand=base; // n couches du haut composées sur la base
      for(let i=n-1;i>=0;i--){const L=couches[i];
        if(L.stops&&L.stops.length){const neufs=[];for(const s of L.stops)for(const b of cand)neufs.push(melange(s,b));cand=(L.couvrant?[]:cand).concat(neufs)}
        if(L.c[3]>0)cand=cand.map(b=>melange(L.c,b));}
      return cand};
    const cand=composer([[255,255,255]],couches.length);
    // image posée SOUS le texte sans en être l'ancêtre (calque positionné : diaporama, carte) : visible via la pile des éléments
    if(!surImage&&!opaque){const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(x>=0&&y>=0&&x<innerWidth&&y<innerHeight){const pile=document.elementsFromPoint(x,y);let i=pile.indexOf(el);
        if(i>=0)for(const e of pile.slice(i+1)){const ce=getComputedStyle(e); // ordre de peinture : un ancêtre positionné passe avant ses frères
          if(!e.contains(el)&&(/^(IMG|VIDEO|PICTURE|CANVAS)$/.test(e.tagName)||/url\\(/.test(ce.backgroundImage))){surImage=true;break}
          if(rgba(ce.backgroundColor)[3]>=0.99)break}}} // calque opaque : rien ne transparaît dessous
    // pire cas sous le voile : image toute noire ou toute blanche, sous les seules couches qui la recouvrent
    return {fonds:cand,surImage,extremes:surImage?composer([[0,0,0],[255,255,255]],iImage>=0?iImage:couches.length):null}}
  const echecs=[],images=[];let n=0;
  const hex=(v)=>'#'+v.slice(0,3).map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
  // emoji = image en couleur (sa couleur CSS ne compte pas) ; symbole sans lettre ni chiffre = icône (seuil 3:1)
  const EMOJI=/^[\\p{Extended_Pictographic}\\u{1F1E6}-\\u{1F1FF}\\u{1F3FB}-\\u{1F3FF}\\uFE0F\\u200D\\s]+$/u, LETTRE=/[\\p{L}\\p{N}]/u;
  console.assert(EMOJI.test('😊 ') && !EMOJI.test('50') && !LETTRE.test('✦') && LETTRE.test('é'), 'contraste : classes de caractères');
  const anime=(as)=>as.some(a=>{try{return a.effect.getKeyframes().some(k=>'opacity' in k)}catch(e){return false}});
  function mesurer(el,cs,texte,o,pseudo){
    const c=rgba(cs.color);c[3]*=o; // opacité cumulée : le texte se fond dans son fond
    const f=fond(el);
    let pire=null;const ratio=Math.min(...f.fonds.map(b=>{const L1=lum(melange(c,b)),L2=lum(b);const r=(Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);if(!pire||r<pire[0])pire=[r,b];return r}));
    const gros=!LETTRE.test(texte)||parseFloat(cs.fontSize)>=24||(parseFloat(cs.fontSize)>=18.66&&+cs.fontWeight>=700);
    n++;
    if(f.surImage){ // accepté : ombre portée, ou voile assez opaque pour tenir le seuil sur une image noire comme blanche
      if(cs.textShadow!=='none')return;
      const rI=Math.min(...f.extremes.map(b=>{const L1=lum(melange(c,b)),L2=lum(b);return (Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05)}));
      if(rI<(gros?3:4.5))images.push(el.className+pseudo+' '+texte.slice(0,20)+' '+rI.toFixed(2));return}
    if(ratio<(gros?3:4.5))echecs.push((el.id?'#'+el.id:el.tagName.toLowerCase()+'.'+String(el.className).split(' ')[0])+pseudo+' «'+texte.slice(0,18)+'» '+ratio.toFixed(2)+' ('+hex(melange(c,pire[1]))+'/'+hex(pire[1])+')');
  }
  for(const el of document.querySelectorAll('body *')){
    if(el.closest('svg,canvas,script,style,[hidden],.pied-piste ul[aria-hidden]'))continue; // copies de la pellicule : doublons aria-hidden
    if(el.matches('details:not([open]) > :not(summary), details:not([open]) > :not(summary) *'))continue; // replié : Chrome lui garde une géométrie
    const cs=getComputedStyle(el);const r=el.getBoundingClientRect();
    if(!r.width||!r.height||cs.visibility==='hidden'||cs.display==='none')continue;
    let o=1;for(let e=el;e;e=e.parentElement)o*=anime(e.getAnimations())?1:+getComputedStyle(e).opacity;if(o<0.15)continue; // opacité animée (apparition) : état final ; quasi invisible : ignoré
    const t=[...el.childNodes].filter(x=>x.nodeType===3).map(x=>x.textContent).join('').trim();
    // calque posé PAR-DESSUS le texte (fondu décoratif, bandeau) : voile → échec ; fenêtre modale plein écran ou calque opaque → texte caché, ignoré
    const nom=(e)=>e.tagName.toLowerCase()+'.'+String(e.className).split(' ')[0];
    if(r.left+r.width/2>=0&&r.top+r.height/2>=0&&r.left+r.width/2<innerWidth&&r.top+r.height/2<innerHeight){
      const pile=document.elementsFromPoint(r.left+r.width/2,r.top+r.height/2),i=pile.indexOf(el);let cache=false;
      for(const e of i>0?pile.slice(0,i):[]){if(el.contains(e)||e.contains(el))continue;const ce=getComputedStyle(e);
        const af=rgba(ce.backgroundColor)[3],st=(ce.backgroundImage.match(/rgba?\\([^)]*\\)/g)||[]).map(x=>rgba(x)[3]);
        const a=Math.max(af,...st);if(a<0.3)continue;const plein=af>=0.85||(st.length>0&&Math.min(...st)>=0.99); // fond uni ≥ 0,85 = cache (fenêtre) ; dégradé en partie transparent = voile
        const re=e.getBoundingClientRect();if(plein||re.width*re.height>=0.9*innerWidth*innerHeight){cache=true;break}
        if(t&&!EMOJI.test(t))echecs.push(nom(el)+' «'+t.slice(0,18)+'» voilé par '+nom(e)+' (opacité '+a.toFixed(2)+')');cache=true;break}
      if(cache)continue}
    if(t&&!EMOJI.test(t))mesurer(el,cs,t,o,'');
    for(const p of ['::before','::after']){const ps=getComputedStyle(el,p);const m=/^"([\\s\\S]*)"$/.exec(ps.content); // texte écrit en CSS (content:"…")
      if(m&&m[1].trim()&&!EMOJI.test(m[1])&&ps.display!=='none'&&ps.visibility!=='hidden'&&+ps.opacity>0)mesurer(el,ps,m[1].trim(),o*(anime(el.getAnimations({subtree:true}).filter(a=>a.effect&&a.effect.pseudoElement===p))?1:+ps.opacity),p);}
  }
  return {n,echecs:[...new Set(echecs)],images:[...new Set(images)]};`;
export const CONTRASTE = contraste();
