import { PN, WN } from './noise';
export const VERT_PARS = /* glsl */`
varying vec4 vFP; varying vec3 vFN; varying mat3 vFR;
`;
export const VERT_MAIN = /* glsl */`
{
  mat3 fm = mat3( modelMatrix ); vFP.w = 0.0;
  #ifdef USE_BATCHING
    fm = fm * mat3( batchingMatrix );
  #endif
  #ifdef USE_INSTANCING
    fm = fm * mat3( instanceMatrix ); vFP.w = float( gl_InstanceID );
  #endif
  // metrik nesne uzayı: konum en büyük eksen ölçeğiyle çarpılır; gradyan M^-T ile görüş uzayına taşınır
  vec3 fs = max( vec3( length( fm[0] ), length( fm[1] ), length( fm[2] ) ), 1e-6 ); float fk = max( fs.x, max( fs.y, fs.z ) );
  vFP.xyz = position * fk; vFN = normal * fs / fk;
  vFR = mat3( viewMatrix ) * mat3( fm[0] * fk / ( fs.x * fs.x ), fm[1] * fk / ( fs.y * fs.y ), fm[2] * fk / ( fs.z * fs.z ) );
}
`;
export const FRAG_PARS = /* glsl */`
varying vec4 vFP; varying vec3 vFN; varying mat3 vFR;
uniform highp sampler3D uNP, uNW, uNE;
uniform vec4 uFA; // bake, raw, gloss, scale
uniform vec4 uFB; // dust, sss, crack, top
uniform vec4 uFC; // depth, glint, seed, -
uniform vec3 uC2, uDC, uTint; uniform int uPat; uniform float uFQ;
// ── (değer, gradyan) ikili sayıları: bütün yükseklik matematiği gradyanı da taşır, ekran türevi gerekmez
const mat3 RA = mat3( 0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6 );
const mat3 RB = mat3( 0.2857, -0.8571, 0.4286, 0.8571, 0.4286, 0.2857, -0.4286, 0.2857, 0.8571 );
vec4 nP( vec3 p, float s ) { vec4 t = texture( uNP, RA * p / ( s * ${PN}.0 ) ); return vec4( t.x, ( t.yzw * RA ) / s ); }
vec4 nW( vec3 p, float s ) { vec4 t = texture( uNW, RB * p / ( s * ${WN}.0 ) ); return vec4( t.x, ( t.yzw * RB ) / s ); }
vec4 nE( vec3 p, float s ) { vec4 t = texture( uNE, RB * p / ( s * ${WN}.0 ) ); return vec4( t.x, ( t.yzw * RB ) / s ); }
vec4 dS( float a, float b, vec4 v ) { float t = saturate( ( v.x - a ) / ( b - a ) ); return vec4( t * t * ( 3.0 - 2.0 * t ), 6.0 * t * ( 1.0 - t ) / ( b - a ) * v.yzw ); }
vec4 dM( vec4 a, vec4 b ) { return vec4( a.x * b.x, a.x * b.yzw + b.x * a.yzw ); }
vec4 dK( float k ) { return vec4( k, 0.0, 0.0, 0.0 ); }
vec4 dSin( vec4 a ) { return vec4( sin( a.x ), cos( a.x ) * a.yzw ); }
// pcg3d — M. Jarzynski, M. Olano, "Hash Functions for GPU Rendering", JCGT 9(3) 2020 (yayımlanmış algoritma)
vec3 h33( ivec3 i ) { uvec3 v = uvec3( i ) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3( v ) / 4294967295.0; }
// Maillard eğrisi: çiğ → altın → koyu → yanık. golden: .5'teki renk
vec3 fBake( vec3 c, float b ) {
  vec3 raw, gold;
  if ( uFA.y > 0.5 ) { raw = c; gold = c * vec3( 0.74, 0.43, 0.2 ); }
  else { gold = c; float l = saturate( dot( c, vec3( 0.3, 0.6, 0.1 ) ) * 2.5 ); raw = pow( c, vec3( mix( 0.74, 0.52, l ) ) ) * mix( vec3( 1.0 ), vec3( 1.0, 0.98, 0.86 ), l ); float sat = saturate( ( c.r - c.b ) * 2.0 - 0.3 ); raw = mix( raw, vec3( 0.88, 0.73, 0.47 ), 0.6 * l * sat ); }
  vec3 straw = mix( raw, gold, 0.45 ) * vec3( 1.04, 1.0, 0.86 ), dark = mix( gold * vec3( 0.40, 0.24, 0.14 ), vec3( 0.20, 0.072, 0.02 ) * saturate( dot( gold, vec3( 0.3, 0.6, 0.1 ) ) * 3.0 ), 0.6 ) + vec3( 0.004, 0.0015, 0.0 ), burnt = vec3( 0.011, 0.0075, 0.006 );
  vec3 o = mix( raw, straw, smoothstep( 0.0, 0.3, b ) ); o = mix( o, gold, smoothstep( 0.22, 0.5, b ) ); o = mix( o, dark, smoothstep( 0.5, 0.8, b ) ); return mix( o, burnt, smoothstep( 0.78, 1.0, b ) );
}
struct Food { vec3 c; float r; vec4 H; vec4 Hc; float ao; float cc; float b; float sss; vec3 inner; };
vec3 fSSScol = vec3( 0.0 ), fLit = vec3( -1.0 ), fGlN = vec3( 0.0 ), fInner = vec3( 0.0 ), fVC = vec3( 1.0 ); float fPale = 0.0, fUp = 1.0, fSSS = 0.0, fGl = 0.0, fAO = 1.0, fDust = 0.0, fCC = 1.0;
`;
/** Köşe/örnek rengi pişme ve desenden SONRA doğrusal çarpan olarak uygulanır */
export const FRAG_COLOR = /* glsl */`
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
  fVC = vColor.rgb; diffuseColor.a *= vColor.a;
#endif
`;
/** RE_Direct sarmalayıcı + ince gölge örneği (lights_physical_pars ve shadowmap_pars'tan SONRA eklenir) */
export const FRAG_LIGHT = /* glsl */`
// Yüzey altı saçılım: Barré-Brisebois & Bouchard, GDC 2011 "Approximating Translucency…";
// three.js examples/jsm/shaders/SubsurfaceScatteringShader.js (MIT, three.js authors) RE_Direct_Scattering'den uyarlandı.
// Değişiklik: doku yerine sabit kalınlık + sarmalı difüz + kalınlık ofsetli gölge örneği (arkadan ışık kendi gölgesinde kaybolmasın).
void RE_Direct_Food( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  vec3 lit = fLit.x < 0.0 ? directLight.color : fLit;
  float nl = dot( geometryNormal, directLight.direction );
  float w = 0.55 * fSSS, wrap = saturate( ( nl + w ) / ( ( 1.0 + w ) * ( 1.0 + w ) ) );
  vec3 sh = normalize( directLight.direction + geometryNormal * 0.35 );
  float tr = pow( saturate( dot( geometryViewDir, - sh ) ), 3.0 ) * 1.15 + 0.22 * saturate( 0.4 - nl );
  reflectedLight.directDiffuse += lit * RECIPROCAL_PI * fSSS * ( fSSScol * tr * 0.9 + sqrt( fSSScol * material.diffuseColor ) * max( wrap - saturate( nl ), 0.0 ) * 1.2 );
  if ( fGl > 0.0 ) { vec3 h = normalize( directLight.direction + geometryViewDir ); reflectedLight.directSpecular += directLight.color * fGl * smoothstep( 0.965, 0.998, dot( fGlN, h ) ) * step( 0.0, nl ); }
  fLit = vec3( -1.0 );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Food
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
#ifdef SHADOWMAP_TYPE_PCF
float fTap( sampler2DShadow m, vec3 c ) { return texture( m, c ); }
#define F_SMP sampler2DShadow
#else
float fTap( sampler2D m, vec3 c ) { return step( c.z, texture2D( m, c.xy ).r ); }
#define F_SMP sampler2D
#endif
float fThin( F_SMP m, vec4 c, mat4 M ) {
  c.xyz /= c.w; if ( any( lessThan( c.xy, vec2( 0.0 ) ) ) || any( greaterThan( c.xy, vec2( 1.0 ) ) ) || c.z > 1.0 ) return 1.0;
  float k = length( vec3( M[0].z, M[1].z, M[2].z ) );
  #ifdef USE_REVERSED_DEPTH_BUFFER
    k = - k;
  #endif
  // kalınlık bilinmediği için ışık yönünde titretilmiş 1–3 örnek: ince yerler aydınlık, kalınlaştıkça yumuşakça söner
  float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  if ( uFQ < 1.5 ) return 0.75 * fTap( m, vec3( c.xy, c.z - ( 0.014 + 0.022 * n ) * k ) );
  float a = 0.0; for ( int i = 0; i < 3; i ++ ) a += fTap( m, vec3( c.xy, c.z - ( 0.006 + 0.014 * ( float( i ) + n ) ) * k ) ); return a / 3.0;
}
#endif
`;
/** Desenler: normal kurulduktan sonra, ışıktan önce */
export const FRAG_MAIN = /* glsl */`
{
  vec3 fNo = normalize( vFN ) * ( gl_FrontFacing ? 1.0 : -1.0 );
  float up = dot( normal, viewMatrix[1].xyz ), side = 1.0 - abs( up );
  vec3 q = vFP.xyz / uFA.w, p = q + vFP.w * vec3( 0.0131, 0.0173, 0.0117 ) + uFC.z * vec3( 0.0371, 0.0193, 0.0277 );
  float bake = uFA.x, crackA = uFB.z, bk = smoothstep( 0.0, 0.35, bake ) * ( 1.0 - 0.6 * smoothstep( 0.85, 1.0, bake ) );
  vec3 Vo = normalize( normalize( vViewPosition ) * vFR );
  Food f; f.c = diffuseColor.rgb; f.r = roughnessFactor; f.H = dK( 0.0 ); f.Hc = dK( 0.0 ); f.ao = 1.0; f.cc = 1.0; f.b = 0.0; f.sss = 1.0; f.inner = vec3( 0.0 );
  vec4 L = nP( p, 0.016 ), M = nP( p + 0.05, 0.0035 );
#if FOOD_G == 0
  crackA *= smoothstep( 0.04, 0.32, bake ); float inner = 0.0; // çatlak/gözenek içi: açık kalan hamur
  if ( uPat == 0 ) { // kurabiye
    vec4 E = nE( p + L.yzw * 0.00004 + M.yzw * 0.0000016, 0.0165 ), G = nP( p, 0.0011 );
    float cm = crackA * ( 0.55 + 0.45 * smoothstep( -0.4, 0.3, L.x ) ) * smoothstep( 0.0, 0.5, up ); vec4 k = dK( 1.0 ) - dS( 0.01, 0.04 + 0.2 * cm, E ); k *= min( cm * 1.5, 1.0 );
    f.H = 0.0007 * L + 0.00036 * M + 0.00008 * G - 0.0013 * k; inner = k.x; f.ao = ( 1.0 - 0.55 * k.x ) * ( 0.9 + 0.1 * saturate( M.x + 1.0 ) );
    f.b = 0.09 * M.x + 0.05 * G.x + 0.12 * L.x; f.r += 0.08 * M.x;
  } else if ( uPat == 1 || uPat == 7 || uPat == 5 ) { // sponge kabuğu · ekmek kabuğu · hamur
    float d = uPat == 5 ? 1.0 : 0.0; vec4 W = nW( p, uPat == 7 ? 0.0042 : 0.0024 ), G = nP( p, 0.0009 );
    vec4 po = dM( dK( 1.0 ) - dS( 0.12, 0.42, W ), dS( 0.0, 0.5, L + dK( uPat == 1 ? 0.35 : 0.05 ) ) );
    vec4 E = nE( p + L.yzw * 0.00004, 0.02 ), k = ( dK( 1.0 ) - dS( 0.0, 0.16, E ) ) * crackA * smoothstep( 0.0, 0.5, L.x );
    f.H = 0.0009 * L + 0.00018 * M + 0.00004 * G * ( 1.0 - d * 0.6 ) - 0.00035 * po - 0.0011 * k; inner = max( k.x, po.x * 0.5 );
    f.ao = 1.0 - 0.35 * po.x - 0.5 * k.x; f.b = 0.1 * L.x + 0.05 * M.x + 0.03 * G.x;
  } else if ( uPat == 2 ) { // gözenekli iç
    vec3 a = p * vec3( 1.0, 0.8, 1.0 ); vec4 W = nW( a + M.yzw * 0.0000022, 0.0027 ), W2 = nW( a + 0.03 + M.yzw * 0.0000008, 0.00115 ), G = nP( p, 0.0007 );
    vec4 b1 = dM( dK( 1.0 ) - dS( 0.12, 0.52, W ), dS( -0.6, 0.5, 0.5 * L + 0.8 * M ) ), b2 = dK( 1.0 ) - dS( 0.1, 0.58, W2 );
    f.H = -0.00085 * b1 - 0.0003 * b2 + 0.0001 * M + 0.00003 * G; f.ao = ( 1.0 - 0.55 * b1.x ) * ( 1.0 - 0.4 * b2.x );
    f.c = mix( f.c, f.c * mix( vec3( 1.0 ), uC2, 0.6 ), 0.55 * b1.x + 0.25 * b2.x ) * ( 1.0 + 0.05 * M.x + 0.05 * L.x ); f.b = 0.02 * L.x; f.r += 0.05 * G.x;
  } else if ( uPat == 3 ) { // brownie: kâğıt inceliğinde parlak kabuk
    vec4 E = nE( p + L.yzw * 0.00006, 0.015 ), E2 = nE( p + 0.04 + M.yzw * 0.000004, 0.0055 ), G = nP( p, 0.0012 ); float t = smoothstep( 0.25, 0.75, up );
    vec4 k = ( dK( 1.0 ) - dS( 0.0, 0.2, E ) ) * crackA * t * smoothstep( -0.5, 0.2, L.x ), k2 = ( dK( 1.0 ) - dS( 0.0, 0.12, E2 ) ) * crackA * t * smoothstep( 0.0, 0.5, M.x + L.x );
    vec4 W = nW( p, 0.0026 ), po = ( dK( 1.0 ) - dS( 0.15, 0.5, W ) ) * ( 1.0 - t );
    f.H = 0.0009 * L * t + 0.0002 * M - 0.0012 * k - 0.00045 * k2 - 0.0007 * po + 0.00006 * G * ( 2.0 - t ); f.ao = 1.0 - 0.6 * k.x - 0.35 * k2.x - 0.5 * po.x;
    float skin = t * ( 1.0 - k.x ); f.c = mix( f.c * 0.72, mix( f.c, uC2 * 0.55, 0.28 + 0.14 * L.x ), skin ) + uC2 * 0.10 * smoothstep( 0.2, 0.6, k.x ) * ( 1.0 - smoothstep( 0.6, 1.0, k.x ) );
    f.r = mix( 0.85, f.r + 0.12 * M.x + 0.06 * L.x, skin ); f.b = 0.05 * M.x;
  } else if ( uPat == 4 ) { // cheesecake
    vec4 W = nW( p, 0.003 ), G = nP( p, 0.0014 ); vec4 po = dM( dK( 1.0 ) - dS( 0.05, 0.22, W ), dS( 0.1, 0.5, L ) );
    f.H = 0.0006 * L + 0.00008 * M + 0.000012 * G - 0.00025 * po; f.ao = 1.0 - 0.3 * po.x;
    float hot = smoothstep( 0.45, 0.7, bake ); f.b = 0.05 * L.x + 0.02 * M.x + hot * max( up, 0.0 ) * ( 0.17 * L.x + 0.08 * M.x + 0.05 ) - hot * 0.25 * smoothstep( 0.6, 0.1, up ); f.r += 0.08 * L.x - 0.1 * hot;
  } else if ( uPat == 6 ) { // sıvı hamur
    vec4 W = nW( p, 0.0045 ), po = dM( dK( 1.0 ) - dS( 0.08, 0.2, W ), dS( 0.2, 0.55, L ) ); f.H = 0.0005 * L + 0.00004 * M + 0.00035 * po; f.b = 0.06 * L.x + 0.03 * M.x; f.c = mix( f.c, uC2, 0.3 * po.x ); f.r += 0.35 * bk;
  } else if ( uPat == 8 ) { // kruvasan: kat kat yaprak
    vec4 y = vec4( q.y, 0.0, 1.0, 0.0 ), s = ( y + 0.0021 * L + 0.00042 * M ) * ( 6.2832 / 0.0017 ), s1 = dSin( s + 1.5 * L ), s2 = dSin( s * 0.37 + 2.0 * L );
    float sd = smoothstep( 0.05, 0.6, 1.0 - up * up ) * ( 0.5 + 0.5 * smoothstep( 0.05, 0.4, bake ) ) * ( 0.65 + 0.35 * M.x ); vec4 W = nW( p * vec3( 1.0, 1.6, 1.0 ), 0.008 ), bl = dK( 1.0 ) - dS( 0.1, 0.75, W ), G = nP( p * vec3( 1.0, 3.0, 1.0 ), 0.0012 );
    vec4 E = nE( p + L.yzw * 0.00003, 0.011 ), k = ( dK( 1.0 ) - dS( 0.0, 0.07, E ) ) * crackA * smoothstep( 0.05, 0.6, L.x );
    f.H = sd * ( 0.0001 * s1 + 0.00026 * s2 ) + 0.00035 * bl + 0.00006 * M + 0.00003 * G - 0.0004 * k; float v = sd * ( 0.5 - 0.25 * s1.x - 0.25 * s2.x ); inner = 0.45 * smoothstep( 0.45, 0.95, v ) + 0.5 * k.x;
    f.ao = 1.0 - 0.3 * v * v - 0.25 * k.x; f.b = 0.05 * ( bl.x - 0.45 ) + 0.1 * L.x + 0.05 * M.x + 0.04 * G.x - 0.06 * v; f.r += 0.1 * M.x - 0.1 * bl.x;
  } else if ( uPat == 9 ) { // choux: iri kabarcık + çatlak
    vec4 W = nW( p + L.yzw * 0.00003, 0.0105 ), bl = dK( 1.0 ) - dM( W, W ), W2 = nW( p, 0.0034 ), b2 = dK( 1.0 ) - dS( 0.0, 0.6, W2 ), G = nP( p, 0.001 );
    vec4 E = nE( p + L.yzw * 0.00003, 0.0105 ), k = ( dK( 1.0 ) - dS( -0.02, 0.17, E ) ) * crackA * smoothstep( -0.1, 0.6, M.x * 0.3 + L.x );
    f.H = ( 0.6 + 1.8 * smoothstep( 0.0, 0.3, bake ) ) * 0.001 * bl + 0.0003 * b2 + 0.00015 * M + 0.00005 * G - 0.0009 * k; inner = 0.5 * k.x; f.ao = 1.0 - 0.55 * k.x - 0.12 * ( 1.0 - b2.x ); f.b = 0.2 * ( bl.x - 0.6 ) + 0.05 * M.x + 0.04 * G.x;
  } else if ( uPat == 10 ) { // tart hamuru: kumsu
    vec4 G = nP( p, 0.0008 ), W = nW( p, 0.0019 ), po = dM( dK( 1.0 ) - dS( 0.08, 0.36, W ), dS( -0.1, 0.4, M ) ), E = nE( p + L.yzw * 0.00004, 0.017 ), k = ( dK( 1.0 ) - dS( 0.0, 0.07, E ) ) * crackA * smoothstep( 0.1, 0.5, L.x );
    f.H = 0.0004 * L + 0.00016 * M + 0.00009 * G - 0.0003 * po - 0.0006 * k; f.ao = 1.0 - 0.4 * po.x - 0.4 * k.x; inner = k.x; f.b = 0.09 * L.x + 0.07 * M.x + 0.05 * G.x; f.c = mix( f.c, uC2, 0.16 * smoothstep( 0.2, 0.7, G.x ) );
  } else if ( uPat == 11 ) { // irmik: ıslak taneler
    vec4 W = nW( p, 0.0013 ), gr = dK( 1.0 ) - dM( W, W ), W3 = nW( p, 0.0045 ), po = dM( dK( 1.0 ) - dS( 0.1, 0.34, W3 ), dS( 0.0, 0.4, L + 0.4 * M ) );
    f.H = 0.0005 * L + 0.00026 * gr + 0.00012 * M - 0.0008 * po; f.ao = ( 0.72 + 0.28 * smoothstep( 0.3, 0.9, gr.x ) ) * ( 1.0 - 0.5 * po.x ); f.c = mix( f.c * 0.88, uC2 * 0.9, 0.3 * smoothstep( 0.55, 1.0, gr.x ) ); f.b = 0.08 * L.x + 0.1 * ( gr.x - 0.6 ); f.r += 0.15 * M.x;
  } else if ( uPat == 12 ) { // makaron: ipek kabuk, yan yüzeyde (etek) pütür
    float ft = smoothstep( 0.42, 0.12, abs( up ) );
    vec4 W = nW( p + M.yzw * 0.0000015, 0.0017 ), ru = dK( 1.0 ) - dM( W, W ), G = nP( p, 0.0016 ); vec4 W2 = nW( p, 0.0032 ), pi = dM( dK( 1.0 ) - dS( 0.02, 0.1, W2 ), dS( 0.25, 0.6, L ) );
    f.H = mix( 0.00025 * L + 0.000014 * G - 0.00006 * pi, 0.00085 * ru + 0.0003 * M, ft ); f.ao = mix( 1.0, 0.55 + 0.45 * smoothstep( 0.35, 0.95, ru.x ), ft ); f.c = mix( f.c * ( 1.0 + 0.03 * L.x ), mix( f.c, uC2, 0.45 ), ft ); f.r = mix( f.r + 0.04 * G.x, 0.8, ft ); f.b = 0.05 * L.x;
  } else { // beze
    vec4 G = nP( p, 0.0018 ), E = nE( p + L.yzw * 0.00004, 0.018 ), k = ( dK( 1.0 ) - dS( 0.0, 0.05, E ) ) * crackA * smoothstep( 0.0, 0.4, L.x ) * smoothstep( 0.05, 0.3, bake );
    f.H = 0.0005 * L + 0.00005 * M + 0.000015 * G - 0.0006 * k; f.ao = 1.0 - 0.5 * k.x; inner = k.x; f.b = 0.03 * L.x + 0.02 * M.x; f.r = mix( 0.3, f.r, smoothstep( 0.0, 0.3, bake ) );
  }
  float ed = uFB.w > 0.0 ? uFB.w * ( up * 0.16 - 0.05 ) : - uFB.w * ( side * 0.22 - 0.04 );
  float bl = saturate( bake + ( vFP.w > 0.0 ? 0.05 * sin( vFP.w * 12.9898 ) * bk : 0.0 ) + bk * ( f.b + ed ) - 0.34 * bk * inner * ( 1.0 - 0.8 * smoothstep( 0.75, 1.0, bake ) ) );
  f.c = fBake( f.c, bl ); f.r = mix( f.r, 0.9, smoothstep( 0.82, 1.0, bl ) ); f.sss *= 1.0 - 0.85 * smoothstep( 0.45, 0.9, bl );
  f.r = clamp( f.r - 0.45 * uFA.z * ( 1.0 - inner ), 0.12, 1.0 );
#elif FOOD_G == 1
  if ( uPat <= 4 ) { // krema · tereyağlı krema · şeker hamuru · tereyağı · krem peynir
    vec4 G = nP( p, 0.0012 ), W = nW( p, 0.0036 ), po = dM( dK( 1.0 ) - dS( 0.05, 0.16, W ), dS( 0.0, 0.5, L ) );
    vec4 k = uPat == 0 ? vec4( 0.35, 0.05, 0.008, 0.12 ) : uPat == 1 ? vec4( 0.3, 0.10, 0.02, 0.2 ) : uPat == 2 ? vec4( 0.12, 0.006, 0.006, 0.0 ) : uPat == 3 ? vec4( 0.35, 0.14, 0.012, 0.05 ) : vec4( 0.55, 0.22, 0.02, 0.18 );
    f.H = 0.001 * ( k.x * L + k.y * M + k.z * G - k.w * po ); f.ao = 1.0 - 1.4 * k.w * po.x; f.c = mix( f.c, uC2, saturate( 0.12 * L.x + 0.08 * M.x ) ); f.r += 0.07 * M.x + 0.05 * L.x + ( uPat == 2 ? 0.05 * G.x : 0.0 );
  } else if ( uPat == 5 ) { // toz şeker
    vec4 W = nW( p, 0.0008 ), E = nE( p, 0.0008 ), gr = dS( 0.0, 0.35, E ); f.H = 0.0006 * L + 0.0003 * M + 0.00022 * gr + 0.00015 * ( dK( 1.0 ) - W ); f.ao = 0.78 + 0.22 * gr.x; f.r += 0.2 * W.x;
  } else if ( uPat == 6 ) { // un · kakao
    vec4 G = nP( p, 0.0009 ), W = nW( p + M.yzw * 0.000003, 0.0042 ), cl = dK( 1.0 ) - dS( 0.1, 0.8, W ); f.H = 0.0009 * L + 0.0005 * cl + 0.00018 * M + 0.00008 * G; f.ao = 0.74 + 0.26 * saturate( cl.x + 0.4 + 0.3 * M.x ); f.c = mix( f.c * 0.94, uC2, saturate( 0.15 + 0.2 * cl.x + 0.12 * G.x ) * 0.6 );
  } else if ( uPat == 7 || uPat == 8 ) { // kuruyemiş · Antep fıstığı
    vec4 A = nP( p * vec3( 1.0, 0.3, 1.0 ), 0.0011 ), G = nP( p, 0.0007 ); A.z *= 0.3; float sk = uPat == 7 ? smoothstep( 0.05, 0.4, L.x * 0.7 + M.x * 0.5 ) : smoothstep( 0.18, 0.42, L.x * 0.8 + M.x * 0.45 );
    f.H = 0.0003 * L + 0.00018 * A + 0.00012 * M + 0.00003 * G; f.ao = 0.88 + 0.12 * A.x; f.c = mix( f.c * ( 1.0 + 0.12 * A.x + 0.1 * M.x ), uC2 * ( 1.0 + 0.3 * A.x ), sk * ( uPat == 7 ? 0.45 : 0.55 ) ); f.r += 0.12 * M.x + 0.15 * sk; f.sss *= 1.0 - 0.7 * sk;
  } else if ( uPat == 9 ) { // hindistan cevizi
    vec4 A = nP( p * vec3( 1.0, 0.22, 1.0 ), 0.0013 ), E = nE( p * vec3( 1.0, 0.45, 1.0 ), 0.0024 ), k = dS( 0.0, 0.3, E ); A.z *= 0.22; k.z *= 0.45; f.H = 0.0004 * k + 0.00018 * A; f.ao = 0.6 + 0.4 * k.x; f.r += 0.1 * A.x;
  } else if ( uPat == 10 ) { // yumurta kabuğu
    vec4 G = nP( p, 0.0009 ), W = nW( p, 0.0021 ); f.H = 0.00003 * G - 0.00004 * ( dK( 1.0 ) - dS( 0.0, 0.25, W ) ); f.c = mix( f.c * ( 1.0 + 0.08 * L.x ), uC2, 0.5 * smoothstep( 0.17, 0.08, W.x ) * smoothstep( 0.0, 0.5, L.x + 0.5 * M.x ) );
  } else if ( uPat == 11 ) { // kâğıt kap
    vec4 A = nP( p * vec3( 1.0, 0.4, 1.0 ), 0.0009 ); A.z *= 0.4; f.H = 0.00003 * A + 0.00004 * M; float oil = smoothstep( 0.1, 0.7, L.x + 0.3 * M.x ); f.c = mix( f.c * ( 1.0 + 0.04 * A.x ), f.c * uC2, 0.35 * oil ); f.r -= 0.15 * oil;
  } else { // muz
    vec4 W = nW( p, 0.0044 ), G = nP( p, 0.0012 ); f.H = 0.0003 * L + 0.00004 * M + 0.00001 * G; float s = smoothstep( 0.2, 0.08, W.x + 0.05 * G.x ) * smoothstep( 0.05, 0.4, L.x ); f.c = mix( f.c * vec3( 1.0, 1.0 + 0.06 * L.x, 1.0 ), uC2, saturate( 0.85 * s + 0.12 * smoothstep( 0.4, 0.9, L.x ) ) );
  }
  f.c = fBake( f.c, saturate( bake + bk * ( 0.1 * L.x + 0.08 * M.x ) ) ); f.sss *= 1.0 - 0.8 * smoothstep( 0.4, 0.9, bake );
  f.r = clamp( f.r - 0.4 * uFA.z, 0.14, 1.0 );
#else
  float NV = saturate( dot( normal, normalize( vViewPosition ) ) ), dep = uFC.x;
  // kırılan bakış yönünde kayan iç katman → derinlik hissi (paralaks)
  vec3 Rf = refract( - Vo, fNo, 0.72 ), pi = p + Rf * 0.003 * dep;
  if ( uPat <= 3 ) { // çikolata · ganaj · ayna · icing
    vec2 k = uPat == 0 ? vec2( 0.28, 0.05 ) : uPat == 1 ? vec2( 0.45, 0.03 ) : uPat == 2 ? vec2( 0.22, 0.0 ) : vec2( 0.3, 0.03 );
    f.H = 0.001 * ( k.x * L + k.y * M ); f.Hc = 0.001 * ( 0.8 * k.x * L + 0.4 * k.y * M ); f.r += 0.08 * M.x + 0.06 * L.x; f.c = mix( f.c, uC2, 0.18 * smoothstep( -0.2, 0.8, L.x ) );
  } else if ( uPat <= 12 ) { // yarı saydam jeller ve sıvılar
    vec4 I = nP( pi, 0.007 ), W = nW( pi, 0.006 ); float amp = uPat == 7 ? 0.8 : uPat == 5 || uPat == 6 ? 0.4 : uPat >= 10 ? 0.12 : 0.25;
    f.H = 0.001 * ( amp * L + ( uPat == 7 ? 0.09 : 0.02 ) * M ); f.Hc = f.H * 0.85;
    if ( uPat == 7 ) { vec4 S = nW( pi + 0.02, 0.0036 ); f.c *= 1.0 + 0.35 * I.x; f.c = mix( f.c, vec3( 0.75, 0.42, 0.16 ), 0.6 * smoothstep( 0.2, 0.14, S.x ) * smoothstep( -0.3, 0.2, I.x ) ); }
    else if ( uPat == 4 || uPat == 8 ) f.c = mix( f.c, uC2, 0.5 * smoothstep( 0.13, 0.09, W.x ) * smoothstep( 0.15, 0.5, I.x ) );
    // Beer-Lambert benzeri: kalın yer koyu/doygun, kenar ve ince yer açık
    float path = mix( 0.4, 1.45, NV * NV ) + 0.14 * I.x; f.c = pow( max( f.c, 0.002 ), vec3( mix( 1.0, path, dep ) ) ); f.inner = uC2 * f.c * dep * 0.22 * pow( 1.0 - NV, 1.5 );
  } else if ( uPat == 13 ) { // çilek: çekirdekler Y ekseni etrafında satır satır (satır yarıçapı normalden kestirilir)
    vec3 bc = f.c * fVC; float red = smoothstep( 0.1, 0.35, bc.r - bc.g ), rr = length( q.xz ), rs = 0.0036, row = floor( q.y / rs ), best = 9.0, hz = max( length( fNo.xz ), 0.25 ), slope = clamp( - fNo.y / hz, -2.5, 2.5 ), an = atan( q.z, q.x ); vec2 bd = vec2( 0.0 );
    for ( int i = -1; i <= 1; i ++ ) { float R = row + float( i ), yc = ( R + 0.5 ) * rs, r0 = max( rr + ( yc - q.y ) * slope, 0.0004 ), n = max( 2.0 * floor( 3.14159 * r0 / 0.0041 + 0.5 ), 1.0 ), st = 6.28318 / n, a = an / st + 0.5 * mod( R, 2.0 ), id = floor( a ); vec3 h = h33( ivec3( int( R ) + 99, int( mod( id, n ) ), 5 ) ); vec2 d = vec2( ( a - id - 0.5 - 0.22 * ( h.x - 0.5 ) ) * st * max( rr, 0.0004 ), ( q.y - yc - 0.0008 * ( h.y - 0.5 ) ) / hz ); float l = length( d * vec2( 1.35, 0.85 ) ); if ( l < best ) { best = l; bd = d; } }
    vec3 tA = vec3( -sin( an ), 0.0, cos( an ) ), tB = normalize( cross( tA, fNo ) + 1e-6 ); if ( tB.y < 0.0 ) tB = -tB; vec3 gd = ( tA * bd.x * 1.82 + tB * bd.y * 0.72 ) / max( best, 1e-5 ); float fade = red * smoothstep( 0.0015, 0.0035, rr ) * smoothstep( 0.9, 0.72, abs( fNo.y ) ) * smoothstep( 0.35, 0.7, dot( q.xz, fNo.xz ) / max( rr * hz, 0.00001 ) ); // kesit yüzünde (normal ışınsal değil) çekirdek yok
    vec4 dd = vec4( best, gd ), pit = ( dK( 1.0 ) - dS( 0.0005, 0.0016, dd ) ) * fade, sd = ( dK( 1.0 ) - dS( 0.00035, 0.00068, dd ) ) * fade;
    f.H = 0.0004 * L + 0.00006 * M - 0.0006 * pit + 0.0004 * sd; f.Hc = f.H * 0.7; f.ao = 1.0 - 0.45 * pit.x * ( 1.0 - sd.x );
    f.c *= 1.0 + 0.18 * L.x * red; f.c = mix( f.c, f.c * vec3( 0.75, 0.5, 0.5 ), pit.x * 0.6 ); f.c = mix( f.c, uC2, sd.x * 0.85 ); f.sss *= 1.0 - 0.6 * sd.x; f.cc = 1.0 - 0.5 * sd.x;
  } else if ( uPat == 14 ) { // ahududu
    vec4 W = nW( p, 0.0044 ), dm = dK( 1.0 ) - dM( W, W ), E = nE( p, 0.0044 ), cr = dS( 0.0, 0.42, E ); f.H = 0.0030 * dm + 0.0003 * cr; f.Hc = f.H * 0.8; f.ao = 0.4 + 0.6 * cr.x; f.c = mix( f.c * 0.55, mix( f.c, uC2, 0.25 * smoothstep( 0.7, 1.0, dm.x ) ), cr.x ); f.r += 0.1 * M.x;
  } else if ( uPat == 15 ) { // yaban mersini: mumsu buğu
    float bloom = smoothstep( -0.45, 0.5, L.x + 0.35 * M.x + 0.25 * up ); f.H = 0.00025 * L + 0.00002 * M; f.Hc = f.H; f.c = mix( f.c * 0.55, mix( f.c, uC2, 0.5 ), bloom * 0.75 ); f.r = mix( 0.32, 0.72, bloom ); f.cc = 1.0 - 0.8 * bloom;
  } else if ( uPat == 16 ) { // limon kabuğu
    vec4 W = nW( p + M.yzw * 0.000001, 0.0017 ), po = dK( 1.0 ) - dS( 0.05, 0.62, W ); float pw = 0.6 + 0.4 * saturate( M.x + 0.5 ); f.H = 0.0006 * L + 0.00012 * M - 0.00024 * po * pw; f.Hc = f.H * 0.85; f.ao = 1.0 - 0.22 * po.x; f.c = mix( f.c, f.c * vec3( 0.93, 0.8, 0.5 ), 0.45 * po.x ) * vec3( 1.0, 1.0 + 0.05 * L.x, 1.0 );
  } else { // yaprak
    vec4 E = nE( p, 0.0036 ), E2 = nE( p + 0.01, 0.0012 ), v = dK( 1.0 ) - dS( 0.0, 0.14, E ), v2 = dK( 1.0 ) - dS( 0.0, 0.2, E2 ); f.H = 0.0002 * L - 0.00016 * v - 0.00004 * v2; f.Hc = f.H * 0.6; f.c = mix( f.c * ( 1.0 + 0.2 * L.x ), uC2, 0.16 * v.x + 0.05 * v2.x );
  }
  f.c = fBake( f.c, saturate( bake + bk * 0.1 * L.x ) ); f.r = clamp( f.r - 0.3 * uFA.z, 0.08, 1.0 );
  f.cc *= 1.0 - 0.7 * smoothstep( 0.6, 1.0, bake );
#endif
  f.c *= fVC; f.inner *= fVC; f.c = max( mix( vec3( dot( f.c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), f.c, 1.14 ), 0.0 );
  if ( uFB.x > 0.0 ) { // pudra: yukarı bakan yüzeye, ince tane + topak
    vec4 G = nP( p + 0.02, 0.0007 ), T = nP( p + 0.07, 0.006 ), m = dS( 0.0, 0.55, 0.42 * G + 0.4 * T + dK( uFB.x * 2.1 - 1.15 + 0.55 * smoothstep( 0.0, 0.75, up ) - 1.2 * smoothstep( 0.35, -0.1, up ) - 0.5 * ( 1.0 - f.ao ) ) );
    fDust = m.x; f.H = f.H * ( 1.0 - 0.6 * m.x ) + 0.00022 * m + 0.00005 * G * m.x; f.Hc = mix( f.Hc, f.H, m.x ); f.c = mix( f.c, uDC * ( 0.95 + 0.05 * G.x ), m.x * 0.96 ); f.r = mix( f.r, 0.95, m.x ); f.cc *= 1.0 - m.x; f.ao = mix( f.ao, 1.0, m.x * 0.6 ); f.inner *= 1.0 - m.x;
  }
  float gl = max( uFC.y, fDust * step( 0.45, min( uDC.r, uDC.b ) ) * 0.35 );
  if ( gl > 0.0 && uFQ > 0.5 ) { // mikro parıltı: ayak izine göre büyüyen hücrelerde rastgele aynacıklar
    float fw = length( fwidth( vFP.xyz ) ), cs = 0.0004 * exp2( ceil( max( log2( max( fw, 1e-7 ) * 1.4 / 0.0004 ), 0.0 ) ) ); vec3 h = h33( ivec3( floor( p / cs ) ) + 4096 ); fGlN = normalize( vFR * ( h * 2.0 - 1.0 ) ); fGlN *= sign( dot( fGlN, normal ) ); fGl = gl * 5.0 * smoothstep( 0.006, 0.001, fw );
  }
  vec3 g = f.H.yzw; g -= dot( g, fNo ) * fNo; g *= 1.0 / max( 1.0, length( g ) / 1.6 ); vec3 fV = normalize( vViewPosition ); normal = normalize( normal - vFR * g ); normal = normalize( normal + fV * max( 0.08 - dot( normal, fV ), 0.0 ) );
  #ifdef USE_CLEARCOAT
    vec3 gc = f.Hc.yzw; gc -= dot( gc, fNo ) * fNo; gc *= 1.0 / max( 1.0, length( gc ) / 1.6 ); clearcoatNormal = normalize( clearcoatNormal - vFR * gc ); clearcoatNormal = normalize( clearcoatNormal + fV * max( 0.1 - dot( clearcoatNormal, fV ), 0.0 ) );
  #endif
  fPale = smoothstep( 0.4, 0.85, dot( f.c, vec3( 0.2126, 0.7152, 0.0722 ) ) ) * ( 1.0 - 0.5 * fDust ); fUp = 0.5 + 0.5 * dot( normal, viewMatrix[1].xyz ); f.c *= 1.0 - fPale * vec3( 0.05, 0.065, 0.085 ); f.ao = mix( f.ao, f.ao * f.ao, fPale );
  diffuseColor.rgb = clamp( f.c, 0.0, 1.0 ); roughnessFactor = f.r; fAO = clamp( f.ao, 0.15, 1.0 ); fCC = saturate( f.cc ); fInner = f.inner;
  fSSS = uFB.y * f.sss * ( 1.0 - 0.5 * fDust ); fSSScol = uTint * mix( diffuseColor.rgb, sqrt( diffuseColor.rgb ), 0.5 );
}
`;
export const FRAG_AO = /* glsl */`
{
  // çok sekmeli AO: açık renkli yüzeyde boşluklar renkli kalır; saçan yüzey ortam ışığını içeri taşır
  vec3 aoC = pow( vec3( fAO ), 1.0 - 0.45 * diffuseColor.rgb ); reflectedLight.indirectDiffuse *= aoC * ( 1.0 + 0.65 * fSSS * fSSScol ) * mix( vec3( 1.0 ), mix( vec3( 0.93, 0.87, 0.79 ), vec3( 1.0 ), smoothstep( 0.0, 0.6, fUp ) ), fPale ); reflectedLight.indirectDiffuse += fInner * ( irradiance + iblIrradiance ) * RECIPROCAL_PI;
  reflectedLight.directDiffuse *= mix( vec3( 1.0 ), aoC, 0.45 ); reflectedLight.indirectSpecular *= fAO * fAO; reflectedLight.directSpecular *= fAO;
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= mix( fAO, 1.0, 0.4 );
  #endif
}
`;
