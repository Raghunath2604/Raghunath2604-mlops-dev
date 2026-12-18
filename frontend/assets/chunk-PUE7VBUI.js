import{b as S,c as E}from"./chunk-FL25FHM5.js";import{a as V,b}from"./chunk-7HLIF35Q.js";import{c as w}from"./chunk-E6PAVYKE.js";var u=w(V(),1);var e=w(b(),1),k=`
  varying vec2 vUv;
  uniform float uTime;
  uniform float uScroll;
  uniform float uVelocity;

  void main() {
    vUv = uv;
    vec3 p = position;
    float harmonic = sin(uv.x * 10.0 + uTime * 0.9 + uScroll * 14.0) * 0.14;
    float velBoost = cos(uv.x * 18.0 - uScroll * 20.0) * (abs(uVelocity) * 0.22);
    p.y += (harmonic + velBoost) * (0.35 + sin(uv.y * 3.14159) * 0.65);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`,C=`
  varying vec2 vUv;
  uniform float uTime;
  uniform float uScroll;
  uniform float uVelocity;
  uniform vec2 uPointer;

  void main() {
    float x = vUv.x;
    float y = vUv.y;

    float wave1 = 0.5 + 0.26 * sin(x * 8.0 + uScroll * 18.0 + uTime * 0.75);
    float wave2 = 0.5 + 0.19 * cos(x * 14.0 - uScroll * 12.0 + uTime * 1.1) + abs(uVelocity) * 0.08 * sin(x * 26.0);
    float wave3 = 0.5 + 0.14 * sin(x * 22.0 + uPointer.x * 2.5 - uTime * 0.6);

    float d1 = 1.0 - smoothstep(0.0, 0.018, abs(y - wave1));
    float d2 = 1.0 - smoothstep(0.0, 0.012, abs(y - wave2));
    float d3 = 1.0 - smoothstep(0.0, 0.010, abs(y - wave3));

    // Hairline vertical oscilloscope tick marks
    float ticks = 1.0 - smoothstep(0.0, 0.04, abs(fract(x * 48.0) - 0.5));
    float bandMask = smoothstep(0.18, 0.5, y) * smoothstep(0.82, 0.5, y);

    vec3 bg = vec3(0.043, 0.047, 0.059);
    vec3 orange = vec3(1.0, 0.353, 0.122);
    vec3 emerald = vec3(0.082, 0.725, 0.494);
    vec3 chalk = vec3(0.95, 0.94, 0.92);

    vec3 col = bg;
    col += ticks * bandMask * 0.055 * chalk;
    col += d1 * orange * (0.82 + min(0.5, abs(uVelocity)));
    col += d2 * emerald * 0.55;
    col += d3 * chalk * 0.25;

    gl_FragColor = vec4(col, 1.0);
  }
`;function H(){let m=(0,u.useRef)(null),{progress:F,smoothVelocity:M}=E();(0,u.useEffect)(()=>{let t=m.current;if(!t||window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;let i,v,l,s,p,f,c,d,r=!1,a={uTime:{value:0},uScroll:{value:0},uVelocity:{value:0},uPointer:{value:{x:0,y:0}}};return(async()=>{let o;try{o=await import("./chunk-N3DOD3KR.js")}catch{return}if(r||!m.current)return;try{i=new o.WebGLRenderer({antialias:!0,alpha:!1,powerPreference:"low-power"})}catch{return}let N=t.clientWidth||1200,T=t.clientHeight||88;i.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),i.setSize(N,T),t.innerHTML="",t.appendChild(i.domElement),v=new o.Scene;let x=new o.OrthographicCamera(-1,1,1,-1,.1,10);x.position.z=1,a.uPointer.value=new o.Vector2(0,0),s=new o.PlaneGeometry(2,2,64,4),l=new o.ShaderMaterial({vertexShader:k,fragmentShader:C,uniforms:a}),v.add(new o.Mesh(s,l)),f=S(n=>{a.uScroll.value=n.progress,a.uVelocity.value=n.smoothVelocity}),c=n=>{let h=t.getBoundingClientRect();!h.width||r||(a.uPointer.value.x=(n.clientX-h.left)/h.width*2-1)},window.addEventListener("pointermove",c,{passive:!0}),d=new ResizeObserver(()=>{!t||r||!i||i.setSize(t.clientWidth||1200,t.clientHeight||88)}),d.observe(t);let y=performance.now(),g=n=>{r||(a.uTime.value=(n-y)*.001,i.render(v,x),p=window.requestAnimationFrame(g))};g(y)})(),()=>{r=!0,p&&window.cancelAnimationFrame(p),f&&f(),c&&window.removeEventListener("pointermove",c),d&&d.disconnect(),s&&s.dispose(),l&&l.dispose(),i&&i.dispose()}},[]);let R=Math.round(F*100),L=Math.abs(M).toFixed(2);return(0,e.jsx)("section",{"aria-label":"Live GLSL Scroll Shader Telemetry Stream",className:"relative bg-[#0B0C0F] text-[#F5F4F0] border-y border-white/10 overflow-hidden",children:(0,e.jsxs)("div",{className:"max-w-[1340px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch divide-y lg:divide-y-0 lg:divide-x divide-white/10",children:[(0,e.jsxs)("div",{className:"lg:col-span-4 px-5 md:px-10 py-4 flex flex-col justify-center gap-1",children:[(0,e.jsx)("div",{className:"font-mono-tech text-[10px] tracking-[0.14em] uppercase text-[#FF5A1F]",children:"GLSL SCROLL SHADER \xB7 STREAM 01"}),(0,e.jsxs)("div",{className:"font-mono-tech text-[12px] text-white/90 flex items-center gap-3",children:[(0,e.jsxs)("span",{children:["DEPTH ",String(R).padStart(2,"0"),"%"]}),(0,e.jsx)("span",{className:"text-white/30",children:"/"}),(0,e.jsxs)("span",{children:["VEL ",L]}),(0,e.jsx)("span",{className:"text-white/30",children:"/"}),(0,e.jsx)("span",{className:"text-[#34D399]",children:"294ms LOCKED"})]})]}),(0,e.jsxs)("div",{className:"lg:col-span-8 relative min-h-[80px] bg-[#0B0C0F]",children:[(0,e.jsx)("div",{ref:m,className:"absolute inset-0 w-full h-full pointer-events-none"}),(0,e.jsxs)("div",{className:"relative z-10 px-4 md:px-6 py-2 h-full min-h-[80px] flex items-end justify-between pointer-events-none font-mono-tech text-[10px]",children:[(0,e.jsx)("span",{className:"px-2 py-0.5 bg-[#0B0C0F]/82 border border-white/10 text-white/75 tracking-wider",children:"KL-DIVERGENCE FIELD SHADER"}),(0,e.jsx)("span",{className:"hidden sm:inline px-2 py-0.5 bg-[#0B0C0F]/82 border border-white/10 text-white/85 tracking-wider",children:"BSDIFF4 -97.1% \xB7 ED25519"})]})]})]})})}export{H as ScrollShaderInterlude};
