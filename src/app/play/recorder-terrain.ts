export const land='M316 155C376 124 469 128 524 153C570 173 589 212 587 248C584 286 561 312 568 345C584 403 562 435 535 468C502 507 504 547 488 585C468 634 420 664 361 685C283 713 196 719 134 693C82 670 52 636 55 596C58 561 83 523 93 492C108 446 78 424 82 382C87 329 124 301 157 281C201 255 207 215 254 183C269 173 294 164 316 155Z';
export const fair='M220 606C195 578 204 545 220 521C246 485 277 469 280 431C283 394 267 380 264 348C260 305 287 281 322 268C360 253 398 248 440 252C473 256 479 277 471 298C464 317 436 327 427 352C412 388 422 416 415 452C405 513 354 530 329 570C310 600 294 624 254 628C241 628 230 620 220 606Z';
const collar='M336 247C317 229 329 204 351 192C379 176 403 167 433 171C468 175 491 194 484 213C477 231 439 238 416 247C383 260 357 265 336 247Z';
export const greenShape='M348 240C333 230 343 207 363 197C385 185 407 179 431 181C455 184 476 195 470 209C464 224 436 226 410 237C384 248 366 253 348 240Z';
const teeShape='M229 624C235 611 267 606 285 611C299 615 296 627 280 635C264 643 232 644 228 635C227 632 227 628 229 624Z';
const water='M134 462C104 448 102 420 114 394C124 373 149 359 166 337C185 312 179 294 203 281C228 266 255 270 268 288C285 309 264 331 254 353C243 376 256 393 238 420C222 444 195 458 171 463C157 465 144 466 134 462Z';
const bunkers=[
  'M309 242C297 227 309 209 326 204C344 199 349 211 338 219C325 228 323 251 309 242Z',
  'M465 234C474 222 497 217 508 226C520 237 508 246 495 249C480 253 472 257 465 251C459 246 460 241 465 234Z',
  'M472 264C486 249 511 253 515 263C521 277 507 282 493 285C482 286 466 279 472 264Z',
  'M432 375C442 365 466 370 470 382C475 395 454 407 440 406C429 406 426 384 432 375Z',
  'M424 417C424 404 435 401 447 405C462 411 456 423 447 432C435 444 422 432 424 417Z',
  'M231 515C224 525 210 532 200 527C189 521 197 507 208 502C223 495 235 502 231 515Z',
  'M351 552C366 543 383 545 382 556C380 568 355 581 348 575C341 569 342 558 351 552Z'
];
const tones={
  light:{base:['#82a752','#577f45','#41634b'],lawn:['#bdd47d','#89ad56','#7ca553'],fringe:['#799a47','#66914f'],green:['#d3e08b','#9abe65'],water:['#87c2b8','#377b7a','#284e58'],sand:['#fbdfae','#ddba7c'],edge:['#8d885a','#4b5542'],tree:['#a9b772','#456943','#254d3d','#132f28'],ground:'#283e35'},
  dark:{base:['#547e5b','#366055','#21423f'],lawn:['#9bc467','#679957','#4f7b51'],fringe:['#749f64','#50784b'],green:['#adce78','#83ab60'],water:['#60969f','#325a70','#25384e'],sand:['#e9cd9f','#af8e61'],edge:['#5f6954','#263d3c'],tree:['#8cac79','#3a7058','#265347','#143932'],ground:'#091518'}
};
const seedRandom=(seed: number)=>()=>{seed=Math.imul(1664525,seed)+1013904223|0; return (seed>>>0)/4294967296;};
const treeAreas=[
  [282,183,83,28,25],[186,242,61,43,25],[515,182,59,33,29],[543,299,49,82,42],
  [519,438,48,88,46],[456,570,69,64,41],[355,655,123,36,59],[131,615,69,67,40],
  [113,534,37,54,24],[113,372,43,71,26],[183,481,59,33,25]
];
export function drawTerrain(canvas: HTMLCanvasElement, mode: "light" | "dark", hole: number, par: number | null, yardage: number | null) {
  const t = tones[mode], context = canvas.getContext("2d");
  if (!context) return;
  const ctx = context;
  const random = seedRandom(13821 + hole * 9689 + (par ?? 0) * 119 + (yardage ?? 0) * 47);
  const outline = new Path2D(land), lawn = new Path2D(fair), greenArea = new Path2D(greenShape);
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.scale(2,2);
  function wash(colors: string[],x=100,y=130,u=590,v=665) {
    const g=ctx.createLinearGradient(x,y,u,v);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    return g;
  }
  function fill(path: Path2D,paint: string | CanvasGradient,stroke?: string | null,line=1){
    ctx.fillStyle=paint;
    ctx.fill(path);
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke(path);}
  }
  function oval(x: number,y: number,w: number,h: number,slant: number,paint: string | CanvasGradient){
    ctx.beginPath();
    ctx.ellipse(x,y,w,h,slant,0,Math.PI*2);
    ctx.fillStyle=paint;
    ctx.fill();
  }
  ctx.save();
  ctx.translate(15,37);
  ctx.scale(.98,.992);
  ctx.filter='blur(30px)';
  fill(outline,mode==='dark'?'#020b14b8':'#36564d65');
  ctx.restore();
  ctx.save();
  for(let z=41;z>0;z--){
    ctx.save();
    ctx.translate(z*.26,z*.65);
    fill(outline,wash(z%8===1?['#a39869',t.edge[1]]:t.edge,95,710,500,480),z%8===1?'#d2c49988':null,.85);
    ctx.restore();
  }
  fill(outline,wash(t.base),'#ced99d',1.2);
  ctx.clip(outline);
  for(let j=0;j<78;j++){
    const x=random()*640,y=110+random()*610,r=17+random()*85;
    const fog=ctx.createRadialGradient(x,y,0,x,y,r);
    fog.addColorStop(0,j%3===1?'#dcdf6d27':'#163d4c26'); fog.addColorStop(1,'#00000000');
    oval(x,y,r,r,0,fog);
  }
  for(let i=0;i<15;i++){
    const y=175+i*38;
    notches(y,i);
  }
  function notches(y: number,i: number){
    ctx.beginPath();
    ctx.moveTo(28,y+70);
    ctx.bezierCurveTo(198,y+115,161,y-77,348,y-64);
    ctx.bezierCurveTo(480,y-56,475,y-118,619,y-134);
    ctx.strokeStyle=i%3===0?'#d3df8e3d':'#d3df8e1e';
    ctx.lineWidth=i%3===0?1.2:.75;
    ctx.stroke();
  }
  const bends=[
    water,
    'M112 386C120 353 149 332 181 310C209 291 232 269 250 283C269 299 235 322 225 346C214 370 211 397 172 410C145 419 103 423 112 386Z',
    'M97 499C141 519 151 476 160 458C186 445 218 442 233 417C253 382 250 347 259 326C282 296 258 273 231 279C204 287 203 321 174 346C152 366 115 369 106 404C94 436 111 438 99 460C92 479 83 491 97 499Z'
  ];
  const stream=bends[hole%bends.length];
  const bay=new Path2D(stream);
  fill(bay,wash(t.water,158,322,229,441),'#9dba83',5);
  fill(bay,wash(t.water,144,318,232,448),'#d1d9a976',1.3);
  ctx.save();
  ctx.clip(bay);
  for(let i=0;i<46;i++){
    const x=103+random()*151,y=275+random()*205,w=6+random()*35;
    ctx.beginPath(); ctx.moveTo(x,y); ctx.quadraticCurveTo(x+w*.4,y+2,x+w,y-1);
    ctx.strokeStyle=i%4===0?'#d0f5de62':'#cbeadd35'; ctx.lineWidth=.62;
    ctx.stroke();
  }
  ctx.restore();
  fill(lawn,wash(t.lawn,300,220,352,625),'#d4de9777',1.5);
  ctx.save();
  ctx.clip(lawn);
  ctx.translate(0,100);
  ctx.rotate(-.22);
  for(let y=-50;y<680;y+=18){
    ctx.fillStyle=y%36===4?'#1d50241d':'#d8e79619';
    ctx.fillRect(-180,y,870,8);
  }
  ctx.restore();
  fill(new Path2D(collar),wash(t.fringe,342,182,440,263),'#c4d58480',1);
  fill(greenArea,wash(t.green,365,192,435,240),'#cbdc93ad',1.3);
  const tee=new Path2D(teeShape);
  fill(tee,wash(t.green,235,610,291,642),'#d6e29ca3',1.1);
  const sandPlots=hole%3===0?bunkers:hole%3===1?bunkers.filter((_,i)=>i!==3&&i!==5):bunkers.filter((_,i)=>i!==0&&i!==2);
  sandPlots.forEach(d=>{
    const p=new Path2D(d);
    ctx.save();
    ctx.translate(1.5,3.5);
    fill(p,'#23352373');
    ctx.restore();
    fill(p,wash(t.sand,150,200,500,530),'#7b774f',1.2);
    ctx.save();
    ctx.clip(p);
    for(let j=0;j<390;j++){
      const x=175+random()*350,y=193+random()*391;
      ctx.fillStyle=j%2?'#6e644536':'#ffefc26c';
      ctx.fillRect(x,y,2,1);
    }
    ctx.restore();
  });
  const grit=seedRandom(28764);
  for(let i=0;i<38000;i++){
    const x=50+grit()*545,y=128+grit()*585;
    const palette=['#ffffc627','#1c34271c','#ffffcf14','#1a3c302c'];
    ctx.fillStyle=palette[i%4];
    ctx.fillRect(x,y,.45+grit()*1.5,.45+grit()*.9);
  }
  const shrubs: number[][]=[];
  ctx.save();
  ctx.resetTransform();
  for(const [cx,cy,w,h,count] of treeAreas) {
    for(let j=0;j<count;j++){
      const a=random()*Math.PI*2,r=Math.sqrt(random());
      const x=cx+Math.cos(a)*r*w,y=cy+Math.sin(a)*r*h;
      if(ctx.isPointInPath(outline,x,y)&&!ctx.isPointInPath(lawn,x,y)&&!ctx.isPointInPath(bay,x,y)){
        shrubs.push([x,y,12+random()*32,random(),random()]);
      }
    }
  }
  ctx.restore();
  shrubs.sort((a,b)=>a[1]-b[1]);
  for(const [x,y,h] of shrubs) oval(x+h*.26,y+2,h*.48,h*.135,.2,'#142d2c51');
  ctx.restore();
  for(const [x,y,h,kind,tilt] of shrubs){
    ctx.fillStyle='#34382c';
    ctx.fillRect(x-1,y-h*.28,2,h*.3);
    if(kind>.79){
      const foliage=ctx.createLinearGradient(x-h*.3,y-h,x+h*.3,y-h*.1);
      t.tree.slice(0,3).forEach((c,i)=>foliage.addColorStop(i/2,c));
      oval(x-2,y-h*.51,h*.30,h*.29,-.21,foliage);
      oval(x+3,y-h*.63,h*.26,h*.32,.34,foliage);
      oval(x-4,y-h*.72,h*.17,h*.21,.1,foliage);
      continue;
    }
    const w=h*(.25+kind*.19), lean=(tilt-.5)*h*.26;
    for(let z=0;z<4;z++){
      const bottom=y-h*(.07+z*.19), tip=bottom-h*(z===3?.34:.52), wide=w*(1-z*.18);
      ctx.beginPath();
      ctx.moveTo(x+lean*(z+1)/4,tip);
      ctx.bezierCurveTo(x+wide*.26,tip+h*.2,x+wide*.55,bottom-h*.06,x+wide,bottom);
      ctx.quadraticCurveTo(x+wide*.47,bottom+h*.035,x,bottom+h*.035);
      ctx.quadraticCurveTo(x-wide*.49,bottom+h*.042,x-wide,bottom-h*.02);
      ctx.bezierCurveTo(x-wide*.47,bottom-h*.1,x-wide*.21,tip+h*.17,x+lean*(z+1)/4,tip);
      const foliage=ctx.createLinearGradient(x-wide,tip,x+wide,bottom);
      foliage.addColorStop(0,t.tree[z>1?0:1]); foliage.addColorStop(.5,t.tree[1]); foliage.addColorStop(1,t.tree[z>0?2:3]);
      ctx.fillStyle=foliage;
      ctx.fill();
    }
  }
}
