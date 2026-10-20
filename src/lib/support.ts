import type {
  SupportMunicipalCategory,
  SupportPlatformCategory,
  SupportTicketCategory,
  SupportTicketScope,
  SupportTicketStatus,
} from '@/src/types/support';

export const platformSupportCategories: {
  value: SupportPlatformCategory;
  label: string;
  description: string;
  icon: 'lock' | 'manage-accounts' | 'bug-report' | 'help-outline';
}[] = [
  {
    value: 'ACCOUNT_ACCESS',
    label: 'Acesso à conta',
    description: 'Problemas para entrar ou recuperar o acesso.',
    icon: 'lock',
  },
  {
    value: 'ACCOUNT_DATA',
    label: 'Dados da conta',
    description: 'Dificuldades com nome, e-mail ou outros dados.',
    icon: 'manage-accounts',
  },
  {
    value: 'TECHNICAL_ERROR',
    label: 'Erro no aplicativo',
    description: 'Falhas, travamentos ou algo que não funciona.',
    icon: 'bug-report',
  },
  {
    value: 'OTHER',
    label: 'Outro assunto',
    description: 'Uma dúvida sobre o Urbanize que não aparece acima.',
    icon: 'help-outline',
  },
];

export const municipalSupportCategories: {
  value: SupportMunicipalCategory;
  label: string;
  description: string;
  requiresServiceRequest: boolean;
  icon:
    | 'schedule'
    | 'engineering'
    | 'fact-check'
    | 'location-city'
    | 'help-outline';
}[] = [
  {
    value: 'SERVICE_REQUEST_DELAY',
    label: 'Demora no atendimento',
    description: 'A solicitação está sem avanço ou fora do prazo esperado.',
    requiresServiceRequest: true,
    icon: 'schedule',
  },
  {
    value: 'SERVICE_REQUEST_EXECUTION',
    label: 'Problema na execução',
    description: 'A equipe não chegou ou houve problema durante o serviço.',
    requiresServiceRequest: true,
    icon: 'engineering',
  },
  {
    value: 'SERVICE_REQUEST_RESULT',
    label: 'Resultado incompleto',
    description: 'O serviço foi concluído parcialmente ou ficou inadequado.',
    requiresServiceRequest: true,
    icon: 'fact-check',
  },
  {
    value: 'MUNICIPAL_GENERAL',
    label: 'Assunto urbano geral',
    description: 'Uma dúvida da cidade sem relação com uma solicitação.',
    requiresServiceRequest: false,
    icon: 'location-city',
  },
  {
    value: 'OTHER',
    label: 'Outro assunto',
    description: 'Outro tema relacionado aos relatos urbanos na plataforma.',
    requiresServiceRequest: false,
    icon: 'help-outline',
  },
];

const categoryLabels: Record<SupportTicketCategory, string> = {
  ACCOUNT_ACCESS: 'Acesso à conta',
  ACCOUNT_DATA: 'Dados da conta',
  TECHNICAL_ERROR: 'Erro no aplicativo',
  SERVICE_REQUEST_DELAY: 'Demora no atendimento',
  SERVICE_REQUEST_EXECUTION: 'Problema na execução',
  SERVICE_REQUEST_RESULT: 'Resultado incompleto',
  MUNICIPAL_GENERAL: 'Assunto urbano geral',
  OTHER: 'Outro assunto',
};

const statusLabels: Record<SupportTicketStatus, string> = {
  NEW: 'Novo',
  IN_PROGRESS: 'Em atendimento',
  WAITING_CITIZEN: 'Aguardando você',
  RESOLVED: 'Resolvido',
  CLOSED: 'Encerrado',
  CANCELED: 'Cancelado',
};

export function getSupportCategoryLabel(category: SupportTicketCategory) {
  return categoryLabels[category];
}

export function getSupportStatusLabel(status: SupportTicketStatus) {
  return statusLabels[status];
}

export function getSupportScopeLabel(scope: SupportTicketScope) {
  return scope === 'PLATFORM' ? 'Aplicativo Urbanize' : 'Solicitação urbana';
}

export function supportCategoryRequiresRequest(
  category: SupportTicketCategory | null,
) {
  return (
    category === 'SERVICE_REQUEST_DELAY' ||
    category === 'SERVICE_REQUEST_EXECUTION' ||
    category === 'SERVICE_REQUEST_RESULT'
  );
}

export function isSupportTicketTerminal(status: SupportTicketStatus) {
  return status === 'CLOSED' || status === 'CANCELED';
}

export function formatSupportDate(value?: string) {
  if (!value) {
    return 'Data não informada';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Data não informada';
  }

  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function createSupportClientMessageId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (token) => {
    const random = Math.floor(Math.random() * 16);
    const value = token === 'x' ? random : (random & 0x3) | 0x8;

    return value.toString(16);
  });
}
