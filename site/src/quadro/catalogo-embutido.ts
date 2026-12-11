// Catálogo que vai dentro do site: o catálogo real do quadro 7,5 kW / 220 V (gerado por `npm run catalogo`).
// Os itens sem código de peça aparecem como PENDENTE e travam a folha final até a Engenharia conferir
// (site/catalogo/relatorio-pendencias.md). Depois que um pedido nasce, a revisão não muda: mudança nova vira revisão nova.
// r1: catálogo de 09/12 (fios e componentes). r2: botoeira de inspeção com 17 blocos WEG, 34 bandeiras de terminal e 34 de destino. r3: códigos de peça de 16 componentes. r4: os 4 fusíveis/proteção da KCB-B4A vêm com a placa. r5: cabos PP (30 × 50) e conectores da caixa de inspeção do poço (15 × 25). r6: cabos do topo da cabina e os que saem da caixa do poço. r7: cabos da máquina e os que faltavam, agrupados em quatro endereços. r8: freio com uma etiqueta por ponta (cabos) e de/para por via. r9: o mesmo para o cabo e as vias do motor. r10: uma etiqueta por ponta no cabo do encoder. r11: cabos e vias do limitador de velocidade. r12: micros de desaceleração. r13: fins de curso e caixa do poço. r14: portas e displays de andar em andar. r15: cabo de manobra. r16: porta da cabina. r17: segurança e sensores da cabina. r18: cabina e teto. r19: última altura. r20: poço. r21: nomes curtos, vias e comprimento nos cabos 30 × 50, prumadas de portas e botoeiras (PPP e PPB) com derivação por pavimento, e sem os cabos integrados às caixas.
import r1 from '../../catalogo/mrl-220v-7.5kw.r1.json'
import r2 from '../../catalogo/mrl-220v-7.5kw.r2.json'
import r3 from '../../catalogo/mrl-220v-7.5kw.r3.json'
import r4 from '../../catalogo/mrl-220v-7.5kw.r4.json'
import r5 from '../../catalogo/mrl-220v-7.5kw.r5.json'
import r6 from '../../catalogo/mrl-220v-7.5kw.r6.json'
import r7 from '../../catalogo/mrl-220v-7.5kw.r7.json'
import r8 from '../../catalogo/mrl-220v-7.5kw.r8.json'
import r9 from '../../catalogo/mrl-220v-7.5kw.r9.json'
import r10 from '../../catalogo/mrl-220v-7.5kw.r10.json'
import r11 from '../../catalogo/mrl-220v-7.5kw.r11.json'
import r12 from '../../catalogo/mrl-220v-7.5kw.r12.json'
import r13 from '../../catalogo/mrl-220v-7.5kw.r13.json'
import r14 from '../../catalogo/mrl-220v-7.5kw.r14.json'
import r15 from '../../catalogo/mrl-220v-7.5kw.r15.json'
import r16 from '../../catalogo/mrl-220v-7.5kw.r16.json'
import r17 from '../../catalogo/mrl-220v-7.5kw.r17.json'
import r18 from '../../catalogo/mrl-220v-7.5kw.r18.json'
import r19 from '../../catalogo/mrl-220v-7.5kw.r19.json'
import r20 from '../../catalogo/mrl-220v-7.5kw.r20.json'
import r21 from '../../catalogo/mrl-220v-7.5kw.r21.json'
import { validarCatalogo } from './catalogo.ts'
import type { Catalogo } from './tipos.ts'

export const catalogoEmbutido: Catalogo = validarCatalogo({ revisoes: [...r1.revisoes, ...r2.revisoes, ...r3.revisoes, ...r4.revisoes, ...r5.revisoes, ...r6.revisoes, ...r7.revisoes, ...r8.revisoes, ...r9.revisoes, ...r10.revisoes, ...r11.revisoes, ...r12.revisoes, ...r13.revisoes, ...r14.revisoes, ...r15.revisoes, ...r16.revisoes, ...r17.revisoes, ...r18.revisoes, ...r19.revisoes, ...r20.revisoes, ...r21.revisoes] })
