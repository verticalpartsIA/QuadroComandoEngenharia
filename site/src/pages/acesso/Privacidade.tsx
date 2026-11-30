import { Link } from 'react-router-dom';
import { ELO, Moldura } from './comum';

export default function Privacidade() {
  const secoes = [
    ['Dados que pedimos', 'Nome, e-mail, empresa, tipo de usuário e, se informado, o número do pedido ou do quadro.'],
    ['Para que usamos', 'Analisar o pedido de acesso, liberar o serviço de acordo com o perfil e proteger a conta.'],
    ['Onde ficam', 'No serviço Supabase, em servidores na região de São Paulo. O site é hospedado na Hostinger. A senha é tratada pelo serviço de autenticação e não fica visível para a VerticalParts.'],
    ['Seus direitos', 'Você pode pedir acesso, correção ou exclusão dos seus dados à VerticalParts.'],
  ];
  return (
    <Moldura titulo="Aviso de privacidade">
      <p className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-sm">Versão preliminar, pendente de revisão jurídica.</p>
      {secoes.map(([titulo, texto]) => (
        <section key={titulo}>
          <h2 className="font-semibold text-slate-800">{titulo}</h2>
          <p className="text-sm text-slate-600">{texto}</p>
        </section>
      ))}
      <Link to="/login" className={ELO}>Voltar</Link>
    </Moldura>
  );
}
