// Catálogo que vai dentro do site. Enquanto a Engenharia não conferir o catálogo real
// (site/catalogo/relatorio-pendencias.md), o site usa só o catálogo de demonstração, com dados fictícios.
import demo from '../../catalogo/demo.json'
import { validarCatalogo } from './catalogo.ts'
import type { Catalogo } from './tipos.ts'

export const catalogoEmbutido: Catalogo = validarCatalogo(demo)
