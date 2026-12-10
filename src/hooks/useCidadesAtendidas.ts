import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';

export interface CidadeAtendida {
  id: string;
  nome: string;
  uf: string;
}

const CIDADES_PADRAO: CidadeAtendida[] = [
  { id: 'redencao-pa', nome: 'Redenção', uf: 'PA' },
  { id: 'balsas-ma', nome: 'Balsas', uf: 'MA' },
  { id: 'riachao-ma', nome: 'Riachão', uf: 'MA' },
];

export function useCidadesAtendidas(): CidadeAtendida[] {
  const [cidadesAtivas, setCidadesAtivas] = useState<CidadeAtendida[]>(CIDADES_PADRAO);

  useEffect(() => {
    const cidadesQuery = query(
      collection(db, 'cidades_atendidas'),
      where('ativa', '==', true)
    );

    const unsubscribe = onSnapshot(
      cidadesQuery,
      (snapshot) => {
        const lista = snapshot.docs
          .map((documento) => {
            const data = documento.data();
            return {
              id: documento.id,
              nome: typeof data.nome === 'string' ? data.nome.trim() : '',
              uf: typeof data.uf === 'string' ? data.uf.trim().toUpperCase() : '',
            };
          })
          .filter((cidade) => cidade.nome.length > 0 && /^[A-Z]{2}$/.test(cidade.uf))
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

        // Snapshot vazio também precisa limpar a lista: cidade removida não pode continuar aparecendo.
        setCidadesAtivas(lista);
      },
      (error) => {
        console.error('Erro ao carregar cidades atendidas:', error);
      }
    );

    return unsubscribe;
  }, []);

  return cidadesAtivas;
}
