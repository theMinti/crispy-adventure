// Modül sözleşmeleri. Her ajan kendi klasöründeki index.ts'i BU imzalarla doldurur (iskeletler çalışan yer tutucudur).
import type * as THREE from 'three';
import type { BakeState, Decor, Filling, FormId, BaseKind, PackLook, Placed, Stroke, ToolId, VesselKind, CustomerSpec, Service, Weather } from '../core/types';
import type { Ctx, Quality, RenderModule } from './shared/env';
// ── food ── MeshPhysicalMaterial tabanlı (onBeforeCompile); gölge/IBL/tonlama three'den gelir. Desen NESNE uzayından türetilir (UV gerekmez).
export type FoodKind = 'cookie' | 'sponge' | 'crumb' | 'brownie' | 'cheesecake' | 'dough' | 'batter' | 'crust' | 'laminated' | 'choux' | 'shortcrust' | 'semolina' | 'macaron' | 'meringue' | 'cream' | 'buttercream' | 'fondant' | 'chocolate' | 'ganache' | 'mirror' | 'icing' | 'caramel' | 'curd' | 'custard' | 'jam' | 'honey' | 'butter' | 'cheese' | 'sugar' | 'flour' | 'cocoa' | 'strawberry' | 'raspberry' | 'blueberry' | 'lemon' | 'banana' | 'nut' | 'pistachio' | 'coconut' | 'egg-yolk' | 'egg-white' | 'egg-shell' | 'leaf' | 'coffee' | 'liquid' | 'paper';
export interface FoodParams { color?: THREE.ColorRepresentation; color2?: THREE.ColorRepresentation; /** 0 çiğ, .5 altın, .75 koyu, 1 yanık */ bake?: number; /** 0 mat, 1 ıslak parlak */ gloss?: number; /** desen ölçeği çarpanı */ scale?: number; seed?: number; /** üst yüzeylere pudra: 0..1 */ dust?: number; dustColor?: THREE.ColorRepresentation; /** 0..1 yüzey altı saçılım */ sss?: number; crack?: number; opacity?: number; vertexColors?: boolean }
export type FoodMaterial = THREE.MeshPhysicalMaterial & { food: { kind: FoodKind; set(p: FoodParams): void } };
// ── products ──
export interface ProductLook { form: FormId; base: BaseKind; color: string; filling?: Filling; stage: 'raw' | 'baked'; bake?: Partial<BakeState>; seed: number; /** dilim / kesit göster */ cut?: boolean }
export interface DecorSurface { /** süslenebilir gövde: r yarıçap, w×d dikdörtgen */ shape: 'round' | 'rect' | 'dome'; r: number; w?: number; d?: number; /** üst yüzey yüksekliği */ top: number; /** kenar yuvarlaması */ bevel: number; /** üst yüzey yüksekliği (yerel x,z) */ heightAt(x: number, z: number): number; /** kaplama (coat) uygulanır mı */ coatable: boolean }
export interface BaseModel { group: THREE.Group; surface: DecorSurface; /** pişerken her karede çağrılabilir, ucuz olmalı */ setBake(b: Partial<BakeState>, stage: 'raw' | 'baked'): void; dispose(): void }
export interface ProductModel extends BaseModel { decor?: DecorModel; pickMeshes: THREE.Mesh[] }
// ── decor ──
export interface DecorModel { group: THREE.Group; set(d: Decor): void; /** canlı çizgi: sona nokta ekle, ucuz */ live(s: Stroke | null): void; ghost(p: Placed | null): void; dispose(): void }
// ── vessels ──
export interface VesselContents { items: { ing: string; g: number }[]; homog: number; air: number; gluten: number; over: number; /** 0..1 pişirme */ heat: number; boil: number; goal?: string; /** krem/çikolata… sonuç rengi hesaplanır */ scorched?: number }
export interface Vessel { group: THREE.Group; kind: VesselKind; /** karışım yüzeyi merkezi (yerel) */ surfaceY(): number; setContents(c: VesselContents): void; /** karıştırıcı izi: açı (rad), yarıçap, 0..1 hız */ stir(angle: number, r: number, speed: number): void; /** dökme noktasında topak/dalga */ splash(x: number, z: number, amount: number): void; update(ctx: Ctx): void }
export interface MixerModel { group: THREE.Group; vessel: Vessel; set(o: { on: boolean; speed: number; tool: ToolId; headUp: boolean }): void; /** ekipman kademesi 1..4: gövde rengi ve sarsıntı */ setTier(n: number): void; update(ctx: Ctx): void; /** tıklanabilirler: name 'mixer:knob' | 'mixer:head' | 'mixer:bowl' */ pick: THREE.Object3D[] }
// ── ingredients ──
export interface IngredientsModule extends RenderModule { /** tezgâha dizer; [] kaldırır */ setLineup(ids: string[]): void; hover(id: string | null): void; /** kabı kaldırır, target (dünya) üstüne eğip döker */ startPour(id: string, target: THREE.Vector3): void; stopPour(): void; pick(r: THREE.Raycaster): string | null; /** bu malzemenin kabının dünya konumu (etiket için) */ anchor(id: string): THREE.Vector3 | null }
// ── equipment ──
export interface OvenModel { group: THREE.Group; slots: THREE.Object3D[]; setDoor(open: number): void; set(o: { on: boolean; tempC: number; setC: number; light: boolean; fan: boolean; timer: number }): void; update(ctx: Ctx): void; pick: THREE.Object3D[] }
export interface FridgeModel { group: THREE.Group; slots: THREE.Object3D[]; setDoor(open: number): void; update(ctx: Ctx): void; pick: THREE.Object3D[] }
export interface StoveModel { group: THREE.Group; setPower(p: number): void; update(ctx: Ctx): void; pick: THREE.Object3D[] }
export interface ScaleModel { group: THREE.Group; setReading(g: number, tone?: 'ok' | 'low' | 'over'): void }
export interface RackModel { group: THREE.Group; slots: THREE.Object3D[] }
/** Kalıp/tepsi: ürünlerin yeri slots (yerel). */
export interface PanModel { group: THREE.Group; slots: THREE.Object3D[] }
export interface TurntableModel { group: THREE.Group; plate: THREE.Object3D; setAngle(a: number): void }
// ── packaging ──
export interface PackModel { group: THREE.Group; /** ürün konacak yerel noktalar */ slots: THREE.Object3D[]; /** 0 açık, 1 kapalı+kurdeleli; ara değerler animasyon */ setClose(t: number): void; dispose(): void }
// ── characters ──
export type CustomerAct = 'enter' | 'queue' | 'talk' | 'wait' | 'impatient' | 'happy' | 'sad' | 'leave' | 'sit' | 'eat';
export interface CustomersModule extends RenderModule { spawn(id: number, spec: CustomerSpec, service: Service): void; act(id: number, act: CustomerAct, slot?: number): void; /** eline paket ver */ give(id: number, obj: THREE.Object3D | null): void; head(id: number): THREE.Vector3 | null; pick(r: THREE.Raycaster): number | null; remove(id: number): void; /** kapı açılışı için: yakındaki müşteri 0..1 */ doorOpen(): number }
// ── fx ──
export interface FxHandle { set(strength: number): void; move(p: THREE.Vector3): void; stop(): void }
export interface FxModule extends RenderModule { steam(p: THREE.Vector3, strength?: number, size?: number): FxHandle; smoke(p: THREE.Vector3, strength?: number): FxHandle; flour(p: THREE.Vector3, amount?: number, color?: THREE.ColorRepresentation): void; sparkle(p: THREE.Vector3, n?: number, color?: THREE.ColorRepresentation): void; hearts(p: THREE.Vector3, n?: number): void; coins(p: THREE.Vector3, n?: number): void; confetti(p: THREE.Vector3): void; splash(p: THREE.Vector3, color: THREE.ColorRepresentation): void }
// ── shop / street / kitchen ──
export interface ShopModule extends RenderModule { /** 12 göz: 3 raf × 4; her göz ~0.55×0.42 m, y taban */ slots: THREE.Object3D[]; setMenuBoard(title: string, lines: { name: string; price: string }[]): void; setDoor(open: number): void; pick: THREE.Object3D[] }
export interface StreetModule extends RenderModule { setSign(name: string): void; setWeather(w: Weather): void }
// ── look ──
export interface Look { /** ışık, ortam haritası, gökyüzü rengi: saat (0..24) ve hava */ setTime(hour: number, weather: Weather): void; /** alan derinliği: dünya noktası ve güç 0..1 (0 kapalı) */ setFocus(p: THREE.Vector3 | null, strength: number): void; setQuality(q: Quality): void; resize(w: number, h: number): void; render(ctx: Ctx): void; /** iç mekân ışığı hangi bölgede yoğunlaşsın */ setZone(z: 'kitchen' | 'shop' | 'street'): void }
