import Link from "next/link";

// Página "não encontrada" no estilo do site (a padrão do Next vinha em inglês, sem nada da marca).
// Também é o que aparece para quem digita um endereço do painel sem estar logado: o painel finge que não existe.
export default function NaoEncontrada() {
  return (
    <main className="flex-1 w-full bg-gray-50 flex items-center justify-center px-4 py-20">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-lg border-t-4 border-cenaculo-blue p-10 text-center">
        <p className="text-6xl font-extrabold text-cenaculo-gold mb-2">404</p>
        <h1 className="text-2xl font-extrabold text-cenaculo-blue mb-3">Página não encontrada</h1>
        <p className="text-gray-600 mb-8">O endereço que você tentou abrir não existe ou mudou de lugar.</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link href="/" className="bg-cenaculo-blue text-white font-bold px-6 py-3 rounded-lg hover:bg-[#1a1d7a] transition">
            Voltar ao início
          </Link>
          <Link href="/calendario" className="border border-cenaculo-blue text-cenaculo-blue font-bold px-6 py-3 rounded-lg hover:bg-cenaculo-blue hover:text-white transition">
            Ver o calendário
          </Link>
        </div>
      </div>
    </main>
  );
}
