// Motor del fluido de partículas: el mismo fluido.js de Plantilla Base, sin cambios salvo la última línea.
// Si se mejora, hacerlo allí y volver a copiarlo.
// Fluido de partículas en WebGL2: miles de trazos que arrastra un fluido de verdad, con espejos y resplandor.
// Es autónomo (no usa nada de la plantilla) para poder llevarlo a otra aplicación; en Node, Electron, navegador o iPhone.
//
//   const f=new Fluido();
//   const plan=Fluido.plan({golpes,fuerza:t=>0..1,...});      // qué ráfagas hay en la canción (una vez por canción)
//   contexto2d.drawImage(f.dibujar({W,H,t,plan,...ajustes}),0,0);
//
// Dentro de otro motor WebGL2 (Three.js…), sin lienzo propio: new Fluido({gl}) y dibujar({...,capas:true}), que devuelve las
// texturas de luz, halo y media (la luz de toda la imagen en muy pocos píxeles) para mezclarlas con un sombreador propio. Deja el estado de WebGL cambiado: hay que restablecerlo.
//
// Un fluido tiene memoria, pero aquí la imagen depende solo de t. La canción se corta en tramos que empiezan en una
// ráfaga: cada tramo se calcula desde cero, a 60 pasos por segundo, y el anterior sigue hasta apagarse. Avanzar
// cuesta un paso; saltar a otro punto repite como mucho dos tramos. Por eso la vista previa y el vídeo coinciden.
const Fluido=(()=>{
const ESCALERA=[68,34,17,9,5];
const PASOS=60,REJILLA=128,TINTA=256,LADO=200,MAXIMO=LADO*LADO,MANCHAS=8,TRAMOS=5;
const CINTAS=8,HILOS=64,PUNTOS=128; // seda: cada cinta es un haz de hilos, y cada hilo una fila de puntos que lleva la corriente
const al=(a,b,c=0)=>{const x=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return x-Math.floor(x);};

// ---------------------------------------------------------------- sombreadores
const PANTALLA=`#version 300 es
out vec2 u;void main(){u=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(u*2.-1.,0.,1.);}`;
// Lo mismo, y de paso la luz media de la imagen («media» tiene muy pocos píxeles): sirve para la exposición automática
const PANTALLAM=`#version 300 es
precision highp sampler2D;uniform sampler2D md;out vec2 u;flat out vec3 vm;void main(){u=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(u*2.-1.,0.,1.);
 vm=vec3(0);for(int i=0;i<9;i++)vm+=textureLod(md,(vec2(i%3,i/3)+.5)/3.,0.).rgb/9.;}`;
const CAB=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;in vec2 u;out vec4 o;`;
// Velocidad en lados cortos por segundo. uE la pasa a coordenadas de textura (0 a 1).
const AZAR=`float az(float a,float b){return fract(sin(a*12.9898+b*78.233)*43758.5453);}
// Casa de cada partícula: reparto uniforme con cualquier cantidad, y otra distinta en cada vida
// (i se parte en dos para no perder decimales con índices altos)
vec2 casa(float i,float v){float h=floor(i/64.),l=i-h*64.;return fract(vec2(.5)+fract(l*vec2(.7548776662,.5698402910))+fract(h*vec2(.3121706368,.4697786240))+vec2(az(v,3.1),az(v,7.7)));}
const float VIDA=100.;
float edad(float i,float paso){return paso+floor(az(i,1.7)*VIDA);}`;
// La foto de debajo, movida por la corriente
const FOTO=`// Corriente ya reflejada y suavizada (media de nueve puntos): si no, la foto se ondula con dientes
vec2 lee(sampler2D v,vec2 q){vec2 s=vec2(0),p=uE*.022;for(int i=0;i<9;i++)s+=texture(v,q+p*vec2(i%3-1,i/3-1)).xy;return s/9.;}
vec2 corre(sampler2D v,vec2 q){vec2 c=lee(v,q);
 if(uS.x>.5)c+=lee(v,vec2(1.-q.x,q.y))*vec2(-1,1);if(uS.y>.5)c+=lee(v,vec2(q.x,1.-q.y))*vec2(1,-1);if(uS.x>.5&&uS.y>.5)c-=lee(v,1.-q);return c;}
vec3 ondulada(){vec2 d=corre(v0,u);if(dos)d+=corre(v1,u);d*=uE*onda/(1.+length(d)*.8);vec2 w=u-d;w=1.-abs(1.-abs(w));return texture(foto,vec2(w.x,1.-w.y)).rgb;}
`;
const F={
 mancha:CAB+`uniform sampler2D a;uniform int n;uniform vec2 uL;uniform vec4 pos[${MANCHAS}];uniform vec4 val[${MANCHAS}];
void main(){vec4 c=texture(a,u);for(int i=0;i<n;i++){vec2 d=(u-pos[i].xy)*uL;c.rgb+=val[i].rgb*exp(-dot(d,d)*pos[i].z);}o=c;}`,
 rizo:CAB+`uniform sampler2D v;uniform vec2 p;void main(){
 o=vec4(.5*(texture(v,u+vec2(p.x,0)).y-texture(v,u-vec2(p.x,0)).y-texture(v,u+vec2(0,p.y)).x+texture(v,u-vec2(0,p.y)).x));}`,
 remolino:CAB+`uniform sampler2D v,r;uniform vec2 p;uniform float k;void main(){
 float L=abs(texture(r,u-vec2(p.x,0)).x),R=abs(texture(r,u+vec2(p.x,0)).x),B=abs(texture(r,u-vec2(0,p.y)).x),T=abs(texture(r,u+vec2(0,p.y)).x),c=texture(r,u).x;
 vec2 f=vec2(T-B,L-R);f*=k*c/(length(f)+1e-4);o=vec4(clamp(texture(v,u).xy+f,-6.,6.),0,1);}`,
 diverge:CAB+`uniform sampler2D v;uniform vec2 p;void main(){
 vec2 c=texture(v,u).xy;float L=texture(v,u-vec2(p.x,0)).x,R=texture(v,u+vec2(p.x,0)).x,B=texture(v,u-vec2(0,p.y)).y,T=texture(v,u+vec2(0,p.y)).y;
 if(u.x<p.x)L=-c.x;if(u.x>1.-p.x)R=-c.x;if(u.y<p.y)B=-c.y;if(u.y>1.-p.y)T=-c.y;o=vec4(.5*(R-L+T-B));}`,
 presion:CAB+`uniform sampler2D a,d;uniform vec2 p;void main(){
 o=vec4((texture(a,u-vec2(p.x,0)).x+texture(a,u+vec2(p.x,0)).x+texture(a,u-vec2(0,p.y)).x+texture(a,u+vec2(0,p.y)).x-texture(d,u).x)*.25);}`,
 gradiente:CAB+`uniform sampler2D a,v;uniform vec2 p;void main(){
 o=vec4(texture(v,u).xy-.5*vec2(texture(a,u+vec2(p.x,0)).x-texture(a,u-vec2(p.x,0)).x,texture(a,u+vec2(0,p.y)).x-texture(a,u-vec2(0,p.y)).x),0,1);}`,
 arrastra:CAB+`uniform sampler2D v,a;uniform vec2 uE;uniform float dt,queda;void main(){o=texture(a,u-dt*texture(v,u).xy*uE)*queda;}`,
 // Posición en dos mitades (gruesa y fina): con 16 bits por número un solo valor no llega a la precisión de un píxel
 mueve:CAB+AZAR+`uniform sampler2D v,a;uniform vec2 uE;uniform float dt,paso;void main(){
 ivec2 q=ivec2(gl_FragCoord.xy);float i=float(q.y*${LADO}+q.x),e=edad(i,paso),vida=floor(e/VIDA);vec2 x;
 if(paso<.5||mod(e,VIDA)<.5)x=casa(i,vida);
 else{vec4 s=texelFetch(a,q,0);x=s.xy+s.zw;vec2 m=x+.5*dt*texture(v,x).xy*uE;x+=dt*texture(v,m).xy*uE;}
 x=clamp(x,0.,1.);vec2 g=floor(x*256.)/256.;o=vec4(g,x-g);}`,
 // Seda: coloca una cinta estrecha, de lado a la corriente que la va a abrir
 siembra:CAB+`uniform vec2 centro,rumbo,uE;uniform float fila,largo,ancho,curva,fase;void main(){
 vec2 q=floor(gl_FragCoord.xy);float s=q.x/${(PUNTOS-1).toFixed(1)}*2.-1.,w=(q.y-fila)/${(HILOS-1).toFixed(1)}*2.-1.;
 vec2 x=centro+(vec2(-rumbo.y,rumbo.x)*s*largo+rumbo*(w*ancho*(.35+.65*cos(s*1.3))+curva*sin(s*2.6+fase)))*uE,g=floor(x*256.)/256.;o=vec4(g,x-g);}`,
 // ...y la lleva la corriente. Es tela: cada punto tira de sus vecinos y de otros más lejanos para conservar el ancho y no
// estirarse sin fin. Solo cuentan los de su cinta, así que puede plegarse y pasar por encima de sí misma. reposo: separación de los puntos de cada cinta cuando nadie tira
 flota:CAB+`uniform sampler2D v,a;uniform vec2 uE;uniform float dt,tira;uniform vec4 reposo[${CINTAS}];
vec2 P(ivec2 q){vec4 s=texelFetch(a,q,0);return s.xy+s.zw;}
vec2 muelle(ivec2 q,ivec2 d,vec2 x,float l,float aprieta,float suelta){vec2 e=(P(q+d)-x)/uE;float n=length(e);return n<1e-6?vec2(0):e/n*(n-l)*(n>l?aprieta:suelta)*uE;}
void main(){ivec2 q=ivec2(gl_FragCoord.xy);int h=q.y%${HILOS};vec4 l=reposo[q.y/${HILOS}];vec2 x=P(q),m=x+.5*dt*texture(v,x).xy*uE;m=x+dt*texture(v,m).xy*uE;
 if(q.x>0&&q.x<${PUNTOS-1})m+=tira*(P(q-ivec2(1,0))+P(q+ivec2(1,0))-2.*x);
 if(h>0&&h<${HILOS-1})m+=tira*(P(q-ivec2(0,1))+P(q+ivec2(0,1))-2.*x);
 for(int i=-1;i<2;i+=2){
  for(int j=5;j<60;j*=3)if(h+i*j>=0&&h+i*j<${HILOS})m+=muelle(q,ivec2(0,i*j),x,l.y*float(j),.04,.16);
  if(q.x+i*10>=0&&q.x+i*10<${PUNTOS})m+=muelle(q,ivec2(i*10,0),x,l.x*10.,.06,.0);}
 m=clamp(m,0.,1.);vec2 g=floor(m*256.)/256.;o=vec4(g,m-g);}`,
 // Junta lo que asoma por los ejes de los espejos y añade el fondo suave de tinta
 pliega:CAB+`uniform sampler2D l;uniform vec2 zona,g;void main(){
 vec2 q=u*zona,t=zona+g;vec3 c=texture(l,(q+g)/t).rgb;bool X=q.x<g.x,Y=q.y<g.y;
 if(X)c+=texture(l,(vec2(-q.x,q.y)+g)/t).rgb;if(Y)c+=texture(l,(vec2(q.x,-q.y)+g)/t).rgb;if(X&&Y)c+=texture(l,(g-q)/t).rgb;o=vec4(c,1);}`,
 velo:CAB+`uniform sampler2D a;uniform vec2 zona,lado,uS;uniform float k;void main(){
 vec2 q=u*zona/lado;vec3 c=vec3(0);
 if(uS.x+uS.y<.5)c=texture(a,u).rgb;
 else{vec2 r=uS.y<.5?vec2(.5+q.x,u.y):uS.x<.5?vec2(u.x,.5+q.y):.5+q;c=texture(a,r).rgb;
  if(uS.x>.5)c+=texture(a,vec2(1.-r.x,r.y)).rgb;if(uS.y>.5)c+=texture(a,vec2(r.x,1.-r.y)).rgb;if(uS.x>.5&&uS.y>.5)c+=texture(a,1.-r).rgb;}
 o=vec4(c*k,1);}`,
 // Humo: la corriente se riza donde hay tinta (ruido sin fuentes ni sumideros), y así el humo se deshilacha
 riza:CAB+`uniform sampler2D v,a;uniform vec2 uL;uniform float k,s;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float R(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float P(vec2 p){return R(p*7.+vec2(s*.9,-s*.7))+.5*R(p*15.+vec2(-s*1.3,s*1.1)+40.);}
void main(){vec2 p=u*uL+9.;float e=.012;vec3 c=texture(a,u).rgb;vec2 w=texture(v,u).xy;
 vec2 g=vec2(P(p+vec2(0,e))-P(p-vec2(0,e)),P(p-vec2(e,0))-P(p+vec2(e,0)))/(2.*e);
 o=vec4(clamp(w+g*k*smoothstep(.02,.9,max(c.r,max(c.g,c.b))),-6.,6.),0,1);}`,
 // Tinta a tamaño de imagen, suavizada (curva cúbica) y ya sumados los reflejos
 tinta:CAB+`uniform sampler2D a;uniform vec2 zona,lado,uS,uA;
vec3 T(vec2 q){vec2 x=q*uA-.5,f=fract(x);x-=f;vec2 f2=f*f,f3=f2*f,w0=(1.-3.*f+3.*f2-f3)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3,A=w0+w1,B=w2+w3,p=(x-.5+w1/A)/uA,z=(x+1.5+w3/B)/uA;
 return A.y*(A.x*texture(a,p).rgb+B.x*texture(a,vec2(z.x,p.y)).rgb)+B.y*(A.x*texture(a,vec2(p.x,z.y)).rgb+B.x*texture(a,z).rgb);}
void main(){vec2 q=u*zona/lado,r=mix(u,.5+q,uS);vec3 c=T(r);
 if(uS.x>.5)c+=T(vec2(1.-r.x,r.y));if(uS.y>.5)c+=T(vec2(r.x,1.-r.y));if(uS.x>.5&&uS.y>.5)c+=T(1.-r);o=vec4(c,1);}`,
 baja:CAB+`uniform sampler2D a;uniform vec2 p;uniform float tope;void main(){
 vec3 c=4.*min(texture(a,u).rgb,tope);for(int i=0;i<4;i++)c+=min(texture(a,u+p*(vec2(i&1,i>>1)*2.-1.)).rgb,tope);o=vec4(c/8.,1);}`,
 sube:CAB+`uniform sampler2D a;uniform vec2 p;uniform float k;void main(){vec3 c=vec3(0);
 for(int i=0;i<4;i++){vec2 s=vec2(i&1,i>>1)*2.-1.;c+=2.*texture(a,u+p*s*.5).rgb+texture(a,u+p*(i<2?vec2(s.x,0.):vec2(0.,s.x))).rgb;}o=vec4(c*k/12.,1);}`,
 // Resultado con alfa premultiplicado: lo negro es transparente y lo brillante tapa, así el color no se lava sobre una foto
 final:CAB+`uniform sampler2D l,b,foto,v0,v1;uniform vec2 uS,uE;uniform float halo,brillo,oscuro,dentro,onda,auto;uniform bool conFoto,dos;flat in vec3 vm;
`+FOTO+`void main(){vec2 q=mix(u,abs(u*2.-1.),uS);vec3 c=texture(l,q).rgb*brillo,h=texture(b,q).rgb*halo;
 c+=h/(1.+1.5*max(h.r,max(h.g,h.b))); // el halo tiene tope: si no, rellena los huecos entre los trazos
 c/=1.+auto*dot(vm,vec3(.2126,.7152,.0722)); // cuando se enciende media imagen a la vez, baja: así una ráfaga no es un destello
 c=min(c*c/(c+.035),1.);float a=max(c.r,max(c.g,c.b));
 if(conFoto){vec3 f=ondulada();c=mix(c,min(f*1.35+.08,1.)*a,dentro);o=vec4(c+f*(1.-a)*(1.-oscuro),1);}
 else o=vec4(c,a+(1.-a)*oscuro);}`,
 // Acabados de la tinta. Se dibujan en el trozo que no es reflejo; px: a qué distancia se mide el relieve.
 // Humo: el relieve sale de cómo cambia la densidad alrededor, y los bordes se encienden
 humo:CAB+`uniform sampler2D l,b;uniform vec2 px;uniform float gana;flat in vec3 vm;
float den(vec2 q){return log(1.+3.*length(texture(l,q).rgb));}
void main(){vec3 w=texture(l,u).rgb,h=texture(b,u).rgb;float d=length(w);
 vec2 g=vec2(den(u+vec2(px.x,0))-den(u-vec2(px.x,0)),den(u+vec2(0,px.y))-den(u-vec2(0,px.y)));
 vec3 n=normalize(vec3(-g*3.4,1)),c=w/max(max(w.r,max(w.g,w.b)),1e-4);float lado=max(0.,dot(n,vec3(.37,.56,.74))),borde=1.-n.z,m=length(vm);
 c*=c;c-=.85*min(c.r,min(c.g,c.b)); // color más puro donde se mezclan varios
 c=mix(c,vec3(.5,.75,1),clamp(1.5*(.2-dot(c,vec3(.2126,.7152,.0722))),0.,.3)); // azules y violetas: más claros, que el ojo apenas ve los puros
 d*=2.6/(1.+2.1*m); // exposición automática: sube en las partes flojas y evita destellos en las fuertes
 float k=1.-exp(-.55*d*d/(d+.9)); // lo tenue desaparece: quedan huecos negros entre las volutas
 o=vec4((c*k*(.06+.34*lado*lado+2.1*borde)*1.9+h*.02/(1.+10.*dot(vm,vec3(.2126,.7152,.0722))))*gana,min(1.,k*.9));}`,
 // Metal: la tinta es la altura de un cromo que refleja un estudio con luces de la paleta (C). Tapa lo que tiene detrás
 metal:CAB+`uniform sampler2D l;uniform vec2 px;uniform float gana;uniform vec4 C[3];flat in vec3 vm;
float fino; // cuánto cambia el reflejo de un píxel al siguiente: las luces se ensanchan eso y no salen líneas punteadas
float luz(float x,float en,float w){float z=sqrt(w*w+fino*fino);x=(x-en)/z;return exp(-x*x)*w/z;}
void main(){
 // Altura y pendiente suavizadas a la vez (dos anillos de ocho puntos): un líquido espeso no tiene arrugas finas
 vec3 w=texture(l,u).rgb;float h=length(w)*2.,t=2.;vec2 g=vec2(0);
 for(int i=0;i<16;i++){float y=(float(i)+(i>7?.5:0.))*.7853982,z=i>7?2.:1.,k=i>7?.45:.9;vec2 v=vec2(cos(y),sin(y));
  vec3 c=texture(l,u+v*px*2.5*z).rgb;float d=length(c);h+=d*k;t+=k;g+=v*d*k*z;w+=c*k;}
 h/=t;g*=6./(1.+3.*h)/14.4;h=log(1.+3.*h);
 float m=length(vm),orilla=.6+.35*m; // con mucha tinta sube el borde: nunca llena la imagen
 float s=clamp((h-orilla)/.9,0.,1.),a=smoothstep(0.,max(.03,.3*length(g)),h-orilla),cae=min((1.-s)/sqrt(max(1.-(1.-s)*(1.-s),.02)),5.); // canto redondo, como una gota
 vec3 n=normalize(vec3(-g*(2.+5.*cae),1)),r=2.*n.z*n-vec3(0,0,1);fino=.8*length(fwidth(r.xy));
 w=w*w/max(dot(w,w),1e-6);
 vec3 c=w*.1+vec3(.02,.022,.03);
 c+=C[0].rgb*(luz(r.y,.62,.2)+.5*luz(r.x,-.75,.16));
 c+=C[1].rgb*(luz(r.y,-.55,.22)+.5*luz(r.x,.72,.16));
 c+=C[2].rgb*(.8*luz(r.y+.5*r.x,.12,.1)+.7*luz(r.y-.4*r.x,-.22,.07));
 c+=vec3(.85,.92,1)*(.7*luz(r.y+.25*r.x,.36,.045)+1.1*pow(max(0.,dot(n,vec3(.3,.56,.772))),90./(1.+30.*fino*fino))/(1.+12.*fino));
 c+=w*.9*pow(1.-n.z,2.);c*=gana*.8/(1.+.5*m);
 o=vec4(c*a,max(a,.4*smoothstep(-.4,0.,h-orilla)));}`, // alrededor, una sombra suave: lo despega de la foto
 // Humo y metal terminados: resplandor, curva de película y foto
 une:CAB+`uniform sampler2D l,b,foto,v0,v1;uniform vec2 uS,uE;uniform float halo,oscuro,onda;uniform bool conFoto,dos;
`+FOTO+`void main(){vec2 q=mix(u,abs(u*2.-1.),uS);vec4 z=texture(l,q);vec3 c=(z.rgb+texture(b,q).rgb*halo)*1.1;
 c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);float a=max(z.a,max(c.r,max(c.g,c.b)));
 if(conFoto)o=vec4(c+ondulada()*(1.-a)*(1.-oscuro),1);else o=vec4(c,a+(1.-a)*oscuro);}`,
 pon:CAB+`uniform sampler2D a;void main(){o=texture(a,u);}`};
const CON_MEDIA=['final','humo','metal'],SOLO_LIENZO=['humo','metal','une']; // los segundos no hacen falta con «capas»: se preparan al usarlos
// Un trazo por partícula: una cinta de ${TRAMOS} cortes que sigue la corriente hacia atrás y hacia delante, y por eso se curva.
// Se dibuja una sola vez, ya plegada: los espejos salen después.
const TRAZO=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D x,v,a;uniform vec2 uE,lado,zona,g,uS;uniform float resto,paso,largo,ancho,corto;
out vec3 c;out vec2 k;flat out float pro;`+AZAR+`
vec2 V(vec2 p){return textureLod(v,p,0.).xy;}
void main(){int i=gl_InstanceID;vec4 s=texelFetch(x,ivec2(i%${LADO},i/${LADO}),0);vec2 p=s.xy+s.zw,w=V(p);p+=resto*w*uE;
 float f=float(i),e=mod(edad(f,paso),VIDA);
 c=textureLod(a,p,0.).rgb;c/=1.+.36*max(c.r,max(c.g,c.b)); // la tinta se frena para que en los golpes fuertes se sigan viendo los trazos
 vec2 borde=min(p,1.-p)/uE;c*=(.1+2.*pow(az(f,5.3),2.4))*min(1.,min(e/8.,(VIDA-e)/14.))*smoothstep(0.,.02,min(borde.x,borde.y));
 k=vec2(0);pro=1.;if(max(c.r,max(c.g,c.b))<.0025){gl_Position=vec4(2,2,2,1);return;}
 vec2 m=mix(vec2(1),sign(p-.5+1e-6),uS);float n=length(w),z=max(ancho,1.3),L=min(n*largo,.1);c*=ancho/z;pro=(L*corto+ancho)/z;c*=.4+.6/(1.+pro*.12);
 int j=gl_VertexID/2-${(TRAMOS-1)/2};float h=L/max(n,1e-4)/${(TRAMOS-1).toFixed(1)},sg=j<0?-1.:1.;
 for(int q=0;q<abs(j);q++)p+=sg*h*V(p+sg*h*.5*w*uE)*uE;
 vec2 t=V(p);t=(dot(t,t)>1e-9?normalize(t):vec2(1,0))*m;k=vec2(float(j)/${((TRAMOS-1)/2).toFixed(1)},float(gl_VertexID&1)*2.-1.);
 vec2 q=(p-.5)*lado*m+t*k.x*z*.9+vec2(-t.y,t.x)*k.y*z*.9;
 gl_Position=vec4((q+mix(.5*lado,g,uS))/(zona+g)*2.-1.,0,1);}`;
const LUZ=`#version 300 es
precision highp float;in vec3 c;in vec2 k;flat in float pro;out vec4 o;
void main(){float y=1.-k.y*k.y,f=min(1.,(1.-abs(k.x))*(pro+1.)*.5);o=vec4(c*y*y*f*(1.-.35*k.x*k.x),1);}`;

// Seda. Un hilo por copia, de punta a punta; con «tela», la franja entre un hilo y el siguiente. Brilla por zonas según hacia
// dónde va el hilo, como la seda de verdad, y reparte la luz: donde se abre se aclara y en los pliegues se junta.
const SEDA=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D x,v;uniform vec2 uE,lado;uniform vec4 uno,dos;uniform float resto,ancho,corto,luz,paso,giro;uniform int fila;uniform bool tela;
out vec3 c;out float k;
vec2 P(int i,int h){vec4 s=texelFetch(x,ivec2(clamp(i,0,${PUNTOS-1}),fila+clamp(h,0,${HILOS-1})),0);return s.xy+s.zw;}
void main(){int i=gl_VertexID/2,b=gl_VertexID&1,h=gl_InstanceID+(tela?b:0);vec2 p=P(i,h),d=(P(i+1,h)-P(i-1,h))*lado,e=(P(i,h+1)-P(i,h-1))*lado;
 float n=length(d),s=float(i)/${(PUNTOS-1).toFixed(1)}*2.-1.,w=float(h)/${(HILOS-1).toFixed(1)}*2.-1.;vec2 t=n>1e-6?d/n:vec2(1,0),m=min(p,1.-p)/uE;
 float a=atan(t.y,t.x),brillo=.5+.5*cos(2.*a+giro+1.5*w+2.2*s+paso*.9),otro=.5+.5*cos(2.*a-giro*1.7-2.3*w+3.1*s-paso*.6);
 float az=fract(sin(float(h)*12.9898+giro)*43758.5453),punta=smoothstep(0.,.3,1.-abs(s)+.12*(az-1.)),orilla=pow(abs(w),6.);
 float L=luz*punta*smoothstep(0.,.05,min(m.x,m.y))*min(1.6,corto*.0138/max(n,1e-3)+.25);
 c=mix(uno.rgb,dos.rgb,smoothstep(-.9,.9,s+.5*w))*L;p+=resto*textureLod(v,p,0.).xy*uE;vec2 q=p*lado;
 if(tela){float f=length(e)/corto*.5;c*=.001/(f+.002)*(.1+.85*pow(brillo,4.)+.4*pow(otro,7.));k=0.;}
 else{float z=max(ancho,1.1);c*=ancho/z*(.05+.22*az*az+.5*pow(brillo,6.)+.3*pow(otro,9.)+.5*orilla)*.62*min(1.,length(e)/corto*.5/.0019);k=float(b)*2.-1.;q+=vec2(-t.y,t.x)*k*z;}
 gl_Position=vec4(q/lado*2.-1.,0,1);}`;
const HEBRA=`#version 300 es
precision highp float;in vec3 c;in float k;out vec4 o;void main(){float y=1.-k*k;o=vec4(c*y*y,1);}`;

// ---------------------------------------------------------------- plan: qué ráfagas hay y dónde empieza cada tramo
// golpes: segundos. fuerza(t): 0 a 1, lo que suena en ese momento. cada: golpes por ráfaga. Sin golpes, una cada 1,5 s.
function plan({golpes=[],cada=4,fuerza=()=>.7,duracion=0,minimo=.34}){
 const r=[],poner=(t,f)=>{if(f>.02&&(!r.length||t-r.at(-1).t>=minimo))r.push({t,f,i:r.length});}; // nunca más de tres destellos por segundo
 const hueco=(a,z)=>{const n=Math.floor((z-a)/1.5);for(let j=1;j<n;j++)poner(a+(z-a)*j/n,fuerza(a+(z-a)*j/n)*.55);};
 if(!golpes.length)poner(-.3,fuerza(0)); // sin canción, el segundo 0 ya enseña una ráfaga
 let ant=0;for(let i=0;i<golpes.length;i+=cada){if(golpes[i]-ant>3)hueco(ant,golpes[i]);poner(golpes[i],fuerza(golpes[i]));ant=golpes[i];}
 if(duracion-ant>3)hueco(ant,duracion);
 return {rafagas:r,tramos:new Map()};}
// Cada tramo empieza tras la pausa más larga que haya entre «cola» y 1,7 veces «cola»: donde menos queda del anterior
function tramos(pl,cola){
 const k=cola.toFixed(3);let v=pl.tramos.get(k);if(v)return v;
 const r=pl.rafagas;v=r.length?[0]:[];
 for(let i=0;i<r.length;){
  let mejor=-1,hueco=0;for(let j=i+1;j<r.length;j++){const d=r[j].t-r[i].t;if(d<cola)continue;if(d>cola*1.7&&mejor>=0)break;const h=r[j].t-r[j-1].t;if(h>hueco+1e-3){hueco=h;mejor=j;}}
  if(mejor<0)break;v.push(mejor);i=mejor;}
 if(pl.tramos.size>8)pl.tramos.clear();pl.tramos.set(k,v);return v;}

// Las manchas de una ráfaga, al azar pero siempre las mismas: sitio, empuje y dos colores cada una
function manchas(raf,o){
 const s=raf.i*13.7+o.variacion*101.3,R=(k,j=0)=>al(s,k,j),n=Math.max(1,Math.min(MANCHAS/2,Math.round(o.num*(.55+.45*raf.f)+R(1)*.8-.4))),tono=R(2),v=[];
 const sx=o.sx?.5:1,sy=o.sy?.5:1;
 for(let j=0;j<n;j++){
  let x=.5,y=.5; // se prueban varios sitios y se queda el más alejado de las manchas anteriores
  for(let q=0,lejos=-1;q<4;q++){const a=(.03+.78*R(10+q,j))*sx,b=(.03+.85*R(20+q,j)**1.5)*sy,cerca=v.length?Math.min(...v.map(m=>Math.hypot((m.a-a)*o.lx,(m.b-b)*o.ly))):1;
   if(cerca>lejos){lejos=cerca;x=a;y=b;}}
  const g=R(3,j)*6.2832,f=o.fuerza*(.75+.6*R(4,j))*(.45+.55*raf.f),c=Math.cos(g),d=Math.sin(g),rad=.072*o.tam*(.75+.55*R(5,j));
  v.push({a:x,b:y,x:o.sx?.5+x:x,y:o.sy?.5+y:y,c,d,f,rad,uno:(tono+.16*(R(6,j)-.5)+1)%1,dos:(tono+.1+.22*R(7,j))%1,luz:.45+.55*raf.f,blanco:.02+.24*R(8,j)**3});}
 return v;}

// Seda: qué cintas salen en un tramo, una por mancha. Cuando no quedan sitios, la más antigua se apaga antes de ceder el suyo
function cintas(pl,ini,fin,o){
 const v=[],base=pl.rafagas[ini].t,vida=Math.round(o.tau*8.5*PASOS);
 for(let i=ini;i<fin;i++){const r=pl.rafagas[i],k=Math.round((r.t-base)*PASOS);manchas(r,o).forEach((s,j)=>{const R=q=>al(r.i*7.3+o.variacion*31.7,q,j);
  v.push({k,s,fila:v.length%CINTAS*HILOS,largo:s.rad*(2.8+1.8*R(1)),ancho:s.rad*(.4+.35*R(5)),curva:s.rad*(.5+1.1*R(2)),fase:R(3)*6.28,giro:R(4)*6.28});});}
 v.forEach((c,i)=>c.fin=Math.min(c.k+vida,v[i+CINTAS]?.k??Infinity));return v;}

// ---------------------------------------------------------------- motor
const hechos=new WeakMap(); // programas ya compilados en un WebGL compartido: otro Fluido en él no los repite
class Fluido{
 constructor({lienzo,gl:ajeno}={}){
  // Lienzo normal si hay página: Safari tardó en admitir WebGL2 fuera de pantalla
  this.ajeno=!!ajeno;this.c=ajeno?{width:0,height:0}:lienzo||(typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(4,4));
  const gl=this.gl=ajeno||this.c.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,powerPreference:'high-performance'});
  if(!gl||!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float')))throw Error('Esta escena necesita WebGL2 con color de 16 bits');
  this.vao=gl.createVertexArray();this.mundos=[null,null];this.forma='';this.tam='';
  this.pr={};const sh=(t,f)=>{const s=gl.createShader(t);gl.shaderSource(s,f);gl.compileShader(s);return s;},vs=sh(gl.VERTEX_SHADER,PANTALLA),vm=sh(gl.VERTEX_SHADER,PANTALLAM);
  const une=(n,v,f)=>{const p=gl.createProgram();gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);
   if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw Error(`Fluido, ${n}: ${gl.getProgramInfoLog(p)} ${gl.getShaderInfoLog(f)||''} ${gl.getShaderInfoLog(v)||''}`);
   const us={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const a=gl.getActiveUniform(p,i),m=a.name.replace('[0]','');us[m]={l:gl.getUniformLocation(p,a.name),t:a.type};}
   this.pr[n]={p,us};};
  const de=n=>une(n,CON_MEDIA.includes(n)?vm:vs,sh(gl.FRAGMENT_SHADER,F[n]));this.prepara=de;
  const ya=ajeno&&hechos.get(gl);if(ya&&gl.isProgram(ya.final.p)){this.pr=ya;return;}
  for(const n in F)if(!SOLO_LIENZO.includes(n))de(n);une('trazo',sh(gl.VERTEX_SHADER,TRAZO),sh(gl.FRAGMENT_SHADER,LUZ));une('seda',sh(gl.VERTEX_SHADER,SEDA),sh(gl.FRAGMENT_SHADER,HEBRA));
  if(ajeno)hechos.set(gl,this.pr);
 }
 perdido(){return this.gl.isContextLost();}
 textura(w,h,f=this.gl.RGBA16F,filtro=this.gl.LINEAR,bx=this.gl.CLAMP_TO_EDGE,by=bx){
  const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,f,w,h);
  for(const [k,v] of [['MIN_FILTER',filtro],['MAG_FILTER',filtro],['WRAP_S',bx],['WRAP_T',by]])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+k],v);
  const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);return {t,fb,w,h};}
 borrar(x){if(x){this.gl.deleteTexture(x.t);this.gl.deleteFramebuffer(x.fb);}}
 // Una pasada: programa, destino (null = lienzo) y valores. Las texturas se reconocen porque llevan .t
 pasa(n,destino,val,instancias=0,puntos=TRAMOS*2){
  if(!this.pr[n])this.prepara(n);const gl=this.gl,{p,us}=this.pr[n];gl.useProgram(p);gl.bindFramebuffer(gl.FRAMEBUFFER,destino?destino.fb:null);gl.viewport(0,0,destino?destino.w:this.c.width,destino?destino.h:this.c.height);
  let z=0;for(const k in val){const s=us[k];if(!s)continue;const v=val[k];
   if(s.t===gl.SAMPLER_2D){gl.activeTexture(gl.TEXTURE0+z);gl.bindTexture(gl.TEXTURE_2D,v.t);gl.uniform1i(s.l,z++);}
   else if(s.t===gl.FLOAT)gl.uniform1f(s.l,v);else if(s.t===gl.FLOAT_VEC2)gl.uniform2fv(s.l,v);else if(s.t===gl.FLOAT_VEC4)gl.uniform4fv(s.l,v);else gl.uniform1i(s.l,v);}
  instancias?gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,puntos,instancias):gl.drawArrays(gl.TRIANGLES,0,3);}

 mundo(){const gl=this.gl,f=this.f,t=(w,h)=>[this.textura(w,h),this.textura(w,h)],[a,b]=f.seda?[PUNTOS,HILOS*CINTAS]:[LADO,LADO];
  return {v:t(f.nx,f.ny),p:t(f.nx,f.ny),a:t(f.tx,f.ty),x:[0,1].map(()=>this.textura(a,b,gl.RGBA16F,gl.NEAREST)),clave:null,k:-1};}
 vaciar(m){const gl=this.gl;gl.clearColor(0,0,0,0);for(const s of [m.v,m.p,m.a])for(const t of s){gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.clear(gl.COLOR_BUFFER_BIT);}m.k=-1;}
 // Un paso de 1/60 s del tramo que empieza en la ráfaga «ini» y acaba antes de «fin»
 paso(m,pl,ini,fin,o){
  const gl=this.gl,f=this.f,k=++m.k,dt=1/PASOS,p=[1/f.nx,1/f.ny],gira=s=>{const q=s[0];s[0]=s[1];s[1]=q;},base=pl.rafagas[ini].t;
  const pv=[],vv=[],pa=[],va=[];
  for(let i=ini;i<fin;i++){const r=pl.rafagas[i],j=k-Math.round((r.t-base)*PASOS);if(j<0)break;if(j>=6*o.subida)continue;
   const e=j/o.subida,w=e*Math.exp(1-e)/(2.65*o.subida)+(j?0:.1/o.subida); // sube en «subida» pasos y se apaga en cinco veces más
   for(const s of manchas(r,o)){const q=1/(s.rad*s.rad);
    pv.push(s.x,s.y,q*.8,0);vv.push(s.c*s.f*w*5,s.d*s.f*w*5,0,0);
    const u=.55*s.rad,A=o.color(s.uno,s.blanco),B=o.color(s.dos,s.blanco*.3),L=s.luz*w;
    pa.push(s.x+s.c*u/f.lx,s.y+s.d*u/f.ly,q*1.15,0,s.x-s.c*u*1.5/f.lx,s.y-s.d*u*1.5/f.ly,q*1.5,0);
    va.push(...A.map(x=>x*L),0,...B.map(x=>x*L*.7),0);}}
  const L=[f.lx,f.ly];
  const echar=(s,P,V)=>{for(let i=0;i<P.length;i+=4*MANCHAS){const c=P.slice(i,i+4*MANCHAS);this.pasa('mancha',s[1],{a:s[0],n:c.length/4,uL:L,pos:c,val:V.slice(i,i+4*MANCHAS)});gira(s);}};
  echar(m.v,pv,vv);echar(m.a,pa,va);
  this.pasa('rizo',this.rz,{v:m.v[0],p});this.pasa('remolino',m.v[1],{v:m.v[0],r:this.rz,p,k:o.rizos*.2});gira(m.v);
  this.pasa('diverge',this.dv,{v:m.v[0],p});for(let i=0;i<14;i++){this.pasa('presion',m.p[1],{a:m.p[0],d:this.dv,p});gira(m.p);}
  this.pasa('gradiente',m.v[1],{a:m.p[0],v:m.v[0],p});gira(m.v);
  const riza=x=>{this.pasa('riza',m.v[1],{v:m.v[0],a:m.a[0],uL:L,k:x*.045,s:k/PASOS});gira(m.v);};
  if(o.seda){
   if(!k)m.cintas=cintas(pl,ini,fin,o);
   for(const c of m.cintas)if(c.k===k){gl.enable(gl.SCISSOR_TEST);gl.scissor(0,c.fila,PUNTOS,HILOS);this.pasa('siembra',m.x[0],{...c,centro:[c.s.x,c.s.y],rumbo:[c.s.c,c.s.d],uE:f.uE});gl.disable(gl.SCISSOR_TEST);}
   if(o.ondea>0)riza(o.ondea*.3);this.pasa('flota',m.x[1],{v:m.v[0],a:m.x[0],uE:f.uE,dt,tira:.16,reposo:o.reposo(m.cintas,k)});gira(m.x);}
  else if(o.humo>0)riza(o.humo);
  else{this.pasa('mueve',m.x[1],{v:m.v[0],a:m.x[0],uE:f.uE,dt,paso:k});gira(m.x);}
  this.pasa('arrastra',m.a[1],{v:m.v[0],a:m.a[0],uE:f.uE,dt,queda:Math.exp(-dt/o.tau)});gira(m.a);
  this.pasa('arrastra',m.v[1],{v:m.v[0],a:m.v[0],uE:f.uE,dt,queda:Math.exp(-dt*.9)});gira(m.v);
 }

 // o: W,H,t,plan y los ajustes. fondo: imagen o lienzo que hay debajo (opcional), para ondularlo o verlo dentro del fluido.
 // clave: texto que cambia si cambian la canción o sus ráfagas. limite: pasos como mucho en esta llamada (vista previa); si no
 // bastan, «atrasado» queda en true y la imagen se pone al día en las siguientes. Para exportar no se pone: siempre exacto.
 // subida: pasos que tarda en encenderse cada ráfaga (más = luz más gradual).
 // acabado: 'trazos', 'humo', 'metal' o 'seda'. El humo y el metal pintan la tinta (por defecto con humo=1 y humo=.08) y usan los mismos ajustes, menos particulas y trazo.
 // auto: exposición automática de los trazos (0 = no): baja la luz cuando se enciende mucha imagen a la vez. El humo y el metal la llevan siempre.
 // La seda son cintas de tela (una por mancha) que la corriente abre y pliega: usa los mismos ajustes, más ondea (cuánto ondula) e hilo (grosor).
 // humo: 0 = trazos; más de 0 = tinta suave sin trazos, y cuánto se deshilacha (1 es lo normal). Dura más y usa una tinta más fina.
 dibujar({W,H,t,plan:pl,clave='',paleta=['ff2a6d','2fd9f5'],espejo=4,num=3,tam=1,fuerza=1,rizos=1,rastro=1,variacion=1,particulas=20,trazo=1,brillo=1,resplandor=1,oscuro=0,fondo=null,onda=0,dentro=0,limite=Infinity,subida=2,acabado='trazos',humo=acabado==='humo'?1:acabado==='metal'?.08:0,ondea=1,hilo=1,auto=0,capas=false}){
  const gl=this.gl,c=this.c,seda=acabado==='seda',tinta=!capas&&!seda&&acabado!=='trazos';if(seda)humo=0;if(c.width!==W||c.height!==H){c.width=W;c.height=H;}
  // La proporción se redondea: la vista previa (304×540) y el vídeo (1080×1920) usan la misma rejilla y el mismo fluido
  const pro=Math.round(W/H*50)/50,lx=Math.max(1,pro),ly=Math.max(1,1/pro),sx=espejo>1?1:0,sy=espejo>2?1:0,uS=[sx,sy],forma=pro+(seda?'s':humo?'h':'');
  gl.bindVertexArray(this.vao);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.DITHER);
  if(this.ajeno){gl.disable(gl.STENCIL_TEST);gl.blendEquation(gl.FUNC_ADD);gl.colorMask(true,true,true,true);}
  if(this.forma!==forma){this.forma=forma;for(const m of this.mundos)if(m)for(const s of [m.v,m.p,m.a,m.x])s.forEach(x=>this.borrar(x));this.borrar(this.rz);this.borrar(this.dv);
   const r=(n,l)=>Math.round(n*l/4)*4;this.f={seda,lx,ly,uE:[1/lx,1/ly],nx:r(REJILLA,lx),ny:r(REJILLA,ly),tx:r(humo?TINTA*2:TINTA,lx),ty:r(humo?TINTA*2:TINTA,ly)};
   this.rz=this.textura(this.f.nx,this.f.ny);this.dv=this.textura(this.f.nx,this.f.ny);this.mundos=[this.mundo(),this.mundo()];}
  const f=this.f,tau=(humo?.6:.34)*rastro,cola=Math.max(3.2,tau*(humo?6.5:8.5)),ejes=paleta.map(h=>[0,2,4].map(i=>(parseInt(h.slice(i,i+2),16)/255)**2.2));
  const color=(x,blanco)=>{const p=x*(ejes.length-1),i=Math.min(ejes.length-2,Math.floor(p)),a=ejes[i],b=ejes[i+1],v=a.map((q,k)=>q+(b[k]-q)*(p-i)),z=Math.max(tinta?Math.hypot(...v):Math.max(...v),.05);return v.map(q=>(q/z+blanco)*4);};
  const o={sx,sy,lx,ly,num,tam,fuerza,rizos,variacion,tau,color,subida,humo,seda,ondea,reposo:(v,k)=>{const l=new Float32Array(CINTAS*4);for(const c of v)if(c.k<=k)l.set([2*c.largo/(PUNTOS-1),2*c.ancho/(HILOS-1)],c.fila/HILOS*4);return l;}},adelanto=subida/PASOS; // nace un poco antes: así el destello cae en el golpe y no después
  // --- avanzar el fluido hasta t
  const r=pl.rafagas,an=tramos(pl,cola),vivos=[],yo=[clave,paleta,espejo,num,tam,fuerza,rizos,rastro,variacion,subida,humo,tinta,seda&&ondea].join('|');
  let s=0;for(let a=0,z=an.length;a<z;){const q=(a+z)>>1;if(r[an[q]].t-adelanto<=t+1e-4){s=a=q+1;}else z=q;} // tramos ya empezados
  this.atrasado=false;let quedan=limite;
  for(const q of [s-1,s-2]){if(q<0)continue;const ini=an[q],fin=an[q+1]??r.length,d=(t-r[ini].t+adelanto)*PASOS+1e-3,k=Math.floor(d);
   // el tramo anterior se deja de calcular cuando su última ráfaga ya se ha apagado
   if(q===s-2&&t-r[fin-1].t>cola)continue;
   const m=this.mundos[q&1],cl=q+'|'+yo;if(m.clave!==cl||m.k>k){this.vaciar(m);m.clave=cl;}
   while(m.k<k&&quedan-->0){this.paso(m,pl,ini,fin,o);if(m.k%120===119)gl.flush();}
   if(m.k<k)this.atrasado=true;
   vivos.push([m,m.k<k?0:Math.max(0,d-k)]);}
  // --- dibujar: solo el trozo que no es reflejo, con un margen para lo que asoma por el eje
  const m=Math.min(W,H),mg=Math.ceil(m*.07),zw=sx?Math.ceil(W/2):W,zh=sy?Math.ceil(H/2):H,g=seda?[0,0]:[sx*mg,sy*mg],zona=[zw,zh],lado=[zw*(1+sx),zh*(1+sy)];
  const tamanos=[W,H,espejo,seda].join();
  if(this.tam!==tamanos){this.tam=tamanos;[this.l,this.q,this.z,...(this.b||[])].forEach(x=>this.borrar(x));this.z=null;
   const R=gl.MIRRORED_REPEAT,C=gl.CLAMP_TO_EDGE,bx=sx?R:C,by=sy?R:C;this.l=seda?this.textura(...lado):this.textura(zw+g[0],zh+g[1]);this.q=this.textura(zw,zh,gl.RGBA16F,gl.LINEAR,bx,by);this.orla=[bx,by];
   // Resplandor: se baja a mitades hasta una escalera de tamaño fijo, igual para cualquier resolución. Así brilla lo mismo en la vista previa que en el vídeo
   const nivel=(w,h)=>this.b.push(this.textura(Math.ceil(w),Math.ceil(h),gl.RGBA16F,gl.LINEAR,bx,by)),menor=Math.min(zw,zh);
   this.b=[];let d=2;for(;menor/d>ESCALERA[0];d*=2)nivel(zw/d,zh/d);this.fijo=this.b.length;for(const n of ESCALERA)nivel(zw*n/menor,zh*n/menor);this.luzEn=Math.min(1,this.fijo);}
  if(humo){
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.q.fb);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
   for(const [w] of vivos)this.pasa('tinta',this.q,{a:w.a[0],zona,lado,uS,uA:[f.tx,f.ty]});
  }else{
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.l.fb);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
   if(seda){
    for(const [w,resto] of vivos)for(const c of w.cintas||[]){const e=w.k+resto-c.k,u=e/(c.fin-c.k);if(e<0||u>=1)continue;
     const q=Math.max(0,(u-.3)/.7),luz=(1-Math.exp(-((e+1)**2)/(subida*subida)))*(1-q*q*(3-2*q))*(1+.9*Math.exp(-e/20))*c.s.luz*.3;
     const val={x:w.x[0],v:w.v[0],uE:f.uE,lado,uno:[...color(c.s.uno,c.s.blanco*.5),0],dos:[...color(c.s.dos,0),0],resto:resto/PASOS,ancho:m*.0017*hilo,corto:m,luz,paso:e/PASOS,giro:c.giro,fila:c.fila};
     this.pasa('seda',this.l,{...val,tela:1},HILOS-1,PUNTOS*2);this.pasa('seda',this.l,{...val,tela:0},HILOS,PUNTOS*2);}
    gl.disable(gl.BLEND);this.pasa('velo',this.q,{a:this.l,zona,lado,uS,k:1});
   }else{
   const n=Math.min(MAXIMO,Math.round(particulas*1000));
   for(const [w,resto] of vivos)this.pasa('trazo',this.l,{x:w.x[0],v:w.v[0],a:w.a[0],uE:f.uE,lado,zona,g,uS,resto:resto/PASOS,paso:w.k,largo:.05*trazo,ancho:m*.003,corto:m},n);
   gl.disable(gl.BLEND);this.pasa('pliega',this.q,{l:this.l,zona,g});}
   gl.enable(gl.BLEND);for(const [w] of vivos)this.pasa('velo',this.q,{a:w.a[0],zona,lado,uS,k:seda?.012:.03});
  }
  // --- resplandor: se reduce varias veces y se vuelve a subir sumando
  const brilla=(de,tope)=>{gl.disable(gl.BLEND);let a=de;for(const b of this.b){this.pasa('baja',b,{a,p:[1/a.w,1/a.h],tope:a===de?tope:1e4});a=b;}
   gl.enable(gl.BLEND);for(let i=this.b.length-1;i>this.luzEn;i--){const z=this.b[i],j=i-this.fijo;
    if(j===1)gl.disable(gl.BLEND); // de aquí hacia arriba ya no suma: solo agranda sin escalones
    this.pasa('sube',this.b[i-1],{a:z,p:[1/z.w,1/z.h],k:j>1?1.4+.22*j:1});}
   gl.disable(gl.BLEND);};
  brilla(this.q,3);
  if(capas)return {luz:this.q.t,halo:this.b[this.luzEn].t,media:this.b.at(-1).t,uS};
  const conFoto=!!fondo&&(onda>0||dentro>0);
  if(conFoto){if(!this.foto){this.foto={t:gl.createTexture()};gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.foto.t);for(const [k,v] of [['MIN_FILTER',gl.LINEAR],['MAG_FILTER',gl.LINEAR],['WRAP_S',gl.CLAMP_TO_EDGE],['WRAP_T',gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+k],v);}
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.foto.t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,fondo);}
  const v0=vivos[0]?.[0].v[0]||this.dv,v1=vivos[1]?.[0].v[0]||this.dv;
  const pie={foto:conFoto?this.foto:this.dv,v0,v1,dos:vivos.length>1?1:0,conFoto:conFoto?1:0,uS,uE:f.uE,oscuro,onda:onda*.07},b=this.b[this.luzEn];
  if(tinta){
   if(!this.z)this.z=this.textura(zw,zh,gl.RGBA16F,gl.LINEAR,...this.orla);
   const C=[0,.5,1].flatMap(x=>{let q=color(x,0);const n=.6*Math.min(...q);q=q.map(v=>v-n);const z=Math.max(...q,1e-3);return [...q.map(v=>v/z),0];});
   this.pasa(acabado,this.z,{l:this.q,b,md:this.b.at(-1),px:[(1+sx)*.004*Math.min(1,H/W),(1+sy)*.004*Math.min(1,W/H)],gana:brillo,C});
   brilla(this.z,4);this.pasa('une',null,{...pie,l:this.z,b,halo:.035*resplandor});
  }else this.pasa('final',null,{...pie,l:this.q,b,md:this.b.at(-1),auto,halo:.34*resplandor,brillo:1.6*brillo,dentro});
  return c;
 }
 liberar(){
  if(!this.ajeno){this.gl.getExtension('WEBGL_lose_context')?.loseContext();return;}
  for(const m of this.mundos)if(m)for(const s of [m.v,m.p,m.a,m.x])s.forEach(x=>this.borrar(x));
  [this.rz,this.dv,this.l,this.q,this.z,...(this.b||[])].forEach(x=>this.borrar(x));this.gl.deleteVertexArray(this.vao);
  if(this.foto)this.gl.deleteTexture(this.foto.t);this.mundos=[null,null];this.forma=this.tam='';this.b=[];this.rz=this.dv=this.l=this.q=this.z=this.foto=null;}
}
Fluido.plan=plan;Fluido.MAXIMO=MAXIMO;
return Fluido;
})();
export { Fluido };
