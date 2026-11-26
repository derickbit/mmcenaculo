import Image from "next/image";
import Link from "next/link";
import { listarGruposPublicos } from "@/lib/grupos-publico";
import GruposPosCenaculo from "./GruposPosCenaculo";

// Os grupos pós-cenáculo vêm do banco (tela Grupos do painel): a página é montada a cada visita, e não no build.
export const dynamic = "force-dynamic";

export default async function SobrePage() {
  const grupos = await listarGruposPublicos();

  return (
    <main className="flex-1 w-full bg-gray-50 flex flex-col">
      
      {/* HEADER DA PÁGINA */}
      <header className="bg-cenaculo-blue text-white py-20 px-6 text-center shadow-inner w-full">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-4xl md:text-5xl font-extrabold mb-4">
            Nossa <span className="text-cenaculo-gold">Identidade</span>
          </h1>
          <p className="text-lg text-gray-200 max-w-2xl mx-auto">
            Conheça a história, a missão e as formas de perseverar no Movimento Mariano Cenáculo.
          </p>
        </div>
      </header>

      {/* SEÇÃO: NOSSA HISTÓRIA & O RETIRO (Textos restaurados com persuasão) */}
      <section className="max-w-7xl mx-auto px-6 mt-16 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <h2 className="text-3xl font-extrabold text-cenaculo-blue mb-6">Quem Somos e O Retiro</h2>
            <div className="space-y-4 text-gray-600 leading-relaxed text-lg text-left md:text-justify">
              <p>
                O Movimento Mariano Cenáculo nasceu do desejo profundo de criar um espaço onde as pessoas pudessem se desligar das correrias do mundo e se reconectar com o essencial: o amor de Deus e a presença terna de Maria Santíssima. Iniciado há anos na Arquidiocese de Pelotas, hoje somos uma grande família paroquial espalhada por diversas cidades da região.
              </p>
              <p>
                O nosso retiro acontece de sexta-feira à noite a domingo no final da tarde. É um período de isolamento saudável, onde os participantes vivenciam momentos intensos de palestras, dinâmicas de grupo, forte espiritualidade, confissões e adoração ao Santíssimo Sacramento.
              </p>
              <p className="font-semibold text-gray-800">
                O grande diferencial do Cenáculo é a sua capacidade de tocar o coração através da simplicidade e do acolhimento marianos. É um divisor de águas na vida de quem participa, reacendendo casamentos, curando traumas e devolvendo o sentido da vida em comunidade.
              </p>
            </div>
          </div>
          
          <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden shadow-xl border-4 border-white">
            <Image 
              src="/images/hero_bg.png" 
              alt="Comunidade Cenáculo" 
              fill 
              className="object-cover" 
            />
          </div>
        </div>
      </section>

      {/* SEÇÃO: PÓS-CENÁCULO (COM IMAGENS NOS CARDS) */}
      <section className="max-w-5xl mx-auto px-6 mt-24 mb-24 w-full">
        <div className="text-center mb-10">
          <h2 className="text-3xl md:text-4xl font-extrabold text-cenaculo-blue mb-4">
            Pós-<span className="text-cenaculo-gold">Cenáculo</span>
          </h2>
          <p className="text-gray-600 text-lg max-w-3xl mx-auto">
            O retiro não termina no domingo. Para manter a chama acesa, temos diversos grupos de oração, serviço e partilha que se reúnem semanalmente. Escolha o seu e persevere conosco!
          </p>
        </div>

        <GruposPosCenaculo grupos={grupos} />
      </section>

      {/* CTA FINAL */}
      <section className="mt-auto bg-cenaculo-blue text-white py-16 px-6 text-center">
        <h2 className="text-3xl font-extrabold mb-6">Ainda não viveu o Cenáculo?</h2>
        <p className="text-lg text-gray-200 mb-8 max-w-2xl mx-auto">
          Fique atento às nossas próximas datas e venha ter uma experiência inesquecível de fé e comunidade.
        </p>
        <Link href="/calendario" className="inline-block bg-cenaculo-gold text-cenaculo-blue font-extrabold py-4 px-10 rounded-full hover:bg-yellow-400 transition transform hover:scale-105 shadow-xl text-lg">
          Ver Calendário de Retiros
        </Link>
      </section>

    </main>
  );
}