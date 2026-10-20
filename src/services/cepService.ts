type ViaCepResponse = {
  cep?: string;
  logradouro?: string;
  complemento?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  erro?: boolean;
};

export type CepAddress = {
  street: string;
  district: string;
  city: string;
  state: string;
  zipCode: string;
  complement: string;
};

function onlyNumbers(value: string) {
  return value.replace(/\D/g, '');
}

function normalizeCepResponse(data: ViaCepResponse, cep: string): CepAddress {
  return {
    street: data.logradouro ?? '',
    district: data.bairro ?? '',
    city: data.localidade ?? '',
    state: data.uf ?? '',
    zipCode: data.cep ?? cep,
    complement: data.complemento ?? '',
  };
}

export const cepService = {
  async findAddressByCep(cep: string) {
    const normalizedCep = onlyNumbers(cep);

    if (normalizedCep.length !== 8) {
      throw new Error('Informe um CEP válido com 8 dígitos.');
    }

    const response = await fetch(`https://viacep.com.br/ws/${normalizedCep}/json/`);

    if (!response.ok) {
      throw new Error('Não foi possível buscar o CEP.');
    }

    const data = (await response.json()) as ViaCepResponse;

    if (data.erro) {
      throw new Error('CEP não encontrado.');
    }

    return normalizeCepResponse(data, normalizedCep);
  },
};
