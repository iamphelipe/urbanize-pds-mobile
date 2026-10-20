import type { LegalSection } from "@/src/components/LegalDocumentScreen";

export type LegalDocument = {
  intro: readonly string[];
  sections: readonly LegalSection[];
  title: string;
  updatedAt: string;
  version: string;
};

export const termsOfUseDocument: LegalDocument = {
  title: "Uso do ambiente acadêmico Urbanize PDS",
  version: "1.0-pds",
  updatedAt: "20 de outubro de 2026",
  intro: ["Este ambiente integra um projeto acadêmico de PDS e Testes de Software."],
  sections: [{ title: "Avaliação acadêmica", paragraphs: [
    "Os registros são simulações e não representam solicitações de serviço público.",
    "Utilize somente contas e dados fictícios. Não envie documentos, imagens ou informações de terceiros.",
    "Relate problemas à equipe Phelipe, Alexandry, Letícia e Iury pelos canais da disciplina."
  ] }]
};

export const privacyPolicyDocument: LegalDocument = {
  title: "Dados no ambiente acadêmico Urbanize PDS",
  version: "1.0-pds",
  updatedAt: "20 de outubro de 2026",
  intro: ["Este ambiente destina-se exclusivamente a testes com dados sintéticos."],
  sections: [{ title: "Dados de demonstração", paragraphs: [
    "Dados de teste podem ser consultados pela equipe para reproduzir e corrigir erros e podem ser apagados entre avaliações.",
    "Não insira dados pessoais reais. Solicite a remoção de registros de teste à equipe pelos canais da disciplina.",
    "Mapas e consultas de CEP podem usar serviços externos. Teste com endereços fictícios ou locais públicos e não autorize localização pessoal se não for necessária ao cenário."
  ] }]
};
