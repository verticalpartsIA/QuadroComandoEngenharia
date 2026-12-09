// Catálogo que vai dentro do site: o catálogo real do quadro 7,5 kW / 220 V (gerado por `npm run catalogo`).
// Os itens sem código de peça aparecem como PENDENTE e travam a folha final até a Engenharia conferir
// (site/catalogo/relatorio-pendencias.md). Depois que um pedido nasce, a revisão não muda: mudança nova vira revisão nova.
import real from '../../catalogo/mrl-220v-7.5kw.r1.json'
import { validarCatalogo } from './catalogo.ts'
import type { Catalogo } from './tipos.ts'

export const catalogoEmbutido: Catalogo = validarCatalogo(real)
